-- 0051_selection_draws.sql
-- A lottery on a competition stage. The rules live on the stage (customFields.gms.stages).
-- When the stage opens, this table holds the SHA-256 commit, the encrypted secret, the drand
-- round, and, once the draw has run, the order. The secret never leaves except through the API,
-- and only after the result is public.
--
-- What this changes on a live database:
--   * adds `selection_draws` (one row per competition stage that is a lottery: the rules snapshot,
--     the public commit, the encrypted secret, the beacon round and randomness, the pool, the
--     ordered result, and any correction). Service role only: RLS on, no policy, nothing for anon
--     or signed-in users.
--   * sets `selection.method` to `review` on every existing stage that does not already name one.
--     A review stage is decided as it was.
--   * adds `selection_draws.competition_id` to the same-workspace rules of 0039
--     (`gms.same_workspace_rules()` is replaced with that list plus this one row) and the trigger
--     on the new table.
--   * inserts one gallery starter, a short lottery application, for databases that already applied
--     0036. `on conflict do nothing` keeps a second insert from failing.
-- No award, decision, or letter already on file is changed.
--   * adds `draw.locked`, `draw.ran` and `draw.corrected` to `gms.webhook_events()`, so a subscription
--     can name them. The previous list is unchanged apart from those three names.

create table public.selection_draws (
  id                 uuid primary key default gms.uuid_v7(),
  workspace_id       uuid not null references public.workspaces (id) on delete cascade,
  competition_id     uuid not null references public.competitions (id) on delete cascade,
  stage_key          text not null check (stage_key ~ '^[a-z][a-z0-9_]{0,40}$'),
  rules              jsonb not null,
  -- SHA-256 hex of the secret. Public from the moment the rules lock.
  commit             text not null check (commit ~ '^[0-9a-f]{64}$'),
  -- AES-GCM ciphertext (`v1.<iv>.<ciphertext>`), the same format as other tenant secrets.
  secret_enc         text not null,
  beacon_round       bigint not null check (beacon_round > 0),
  beacon_randomness  text check (beacon_randomness is null or beacon_randomness ~ '^[0-9a-fA-F]+$'),
  pool_ids           uuid[] not null default '{}',
  pool_hash          text check (pool_hash is null or pool_hash ~ '^[0-9a-f]{64}$'),
  result             jsonb,
  corrections        jsonb not null default '[]'::jsonb,
  announce_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (competition_id, stage_key)
);
comment on table public.selection_draws is 'One lottery draw per competition stage. The secret is encrypted. Service role only.';
create index selection_draws_workspace_idx on public.selection_draws (workspace_id);

alter table public.selection_draws enable row level security;
revoke all on public.selection_draws from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.selection_draws to service_role;
create trigger selection_draws_touch_updated_at before update on public.selection_draws
  for each row execute function gms.touch_updated_at();

-- Existing stages stay review. A stage that already carries a selection is left as it is.
update public.competitions
   set stages = (
     select jsonb_agg(
              case
                when jsonb_typeof(elem) = 'object' and elem ? 'selection' then elem
                else elem || jsonb_build_object('selection', jsonb_build_object('method', 'review'))
              end
              order by ord
            )
       from jsonb_array_elements(stages) with ordinality as t(elem, ord)
   )
 where stages is not null and jsonb_typeof(stages) = 'array';

create or replace function gms.same_workspace_rules()
returns table (child text, col text, parent text)
language sql
immutable
set search_path = ''
as $$
  values
    ('opportunities', 'program_id', 'programs'),
    ('competitions', 'opportunity_id', 'opportunities'),
    ('applications', 'competition_id', 'competitions'),
    ('applications', 'opportunity_id', 'opportunities'),
    ('form_responses', 'application_id', 'applications'),
    ('form_responses', 'submission_id', 'submissions'),
    ('application_events', 'application_id', 'applications'),
    ('review_assignments', 'application_id', 'applications'),
    ('reviews', 'assignment_id', 'review_assignments'),
    ('decisions', 'application_id', 'applications'),
    ('decisions', 'competition_id', 'competitions'),
    ('awards', 'application_id', 'applications'),
    ('awards', 'opportunity_id', 'opportunities'),
    ('awards', 'program_id', 'programs'),
    ('awards', 'parent_award_id', 'awards'),
    ('agreements', 'award_id', 'awards'),
    ('payment_schedules', 'award_id', 'awards'),
    ('tranches', 'award_id', 'awards'),
    ('tranches', 'schedule_id', 'payment_schedules'),
    ('requirements', 'award_id', 'awards'),
    ('requirements', 'releases_tranche_id', 'tranches'),
    ('submissions', 'requirement_id', 'requirements'),
    ('submissions', 'award_id', 'awards'),
    ('budgets', 'award_id', 'awards'),
    ('budgets', 'application_id', 'applications'),
    ('amendments', 'award_id', 'awards'),
    ('amendments', 'child_award_id', 'awards'),
    ('bank_transactions', 'matched_tranche_id', 'tranches'),
    ('award_invitations', 'award_id', 'awards'),
    ('outside_applications', 'funder_record_id', 'funder_records'),
    ('outside_applications', 'receipt_document_id', 'documents'),
    ('outside_applications', 'snapshot_document_id', 'documents'),
    ('outside_questions', 'outside_application_id', 'outside_applications'),
    ('outside_questions', 'obligation_id', 'outside_obligations'),
    ('outside_answers', 'question_id', 'outside_questions'),
    ('outside_answers', 'library_answer_id', 'answers'),
    ('consulting_requests', 'outside_application_id', 'outside_applications'),
    ('outside_obligation_series', 'outside_application_id', 'outside_applications'),
    ('outside_obligations', 'outside_application_id', 'outside_applications'),
    ('outside_obligations', 'series_id', 'outside_obligation_series'),
    ('outside_obligations', 'document_id', 'documents'),
    ('programs', 'fund_id', 'funds'),
    ('selection_draws', 'competition_id', 'competitions')
$$;
revoke all on function gms.same_workspace_rules() from public, anon, authenticated;
grant execute on function gms.same_workspace_rules() to service_role;

create trigger selection_draws_same_workspace before insert or update of competition_id, workspace_id on public.selection_draws
  for each row execute function gms.same_workspace_as_parent();

-- A short application for a lottery. Databases that already ran 0036 do not re-read its starter
-- block, so the item is inserted here. New installs that also have it in 0036 no-op on the slug.
insert into public.gallery_items (id, slug, kind, title, summary, tags, author_workspace_id, version, snapshot, published_at)
values (
  '00510000-0000-7000-8000-000000000051',
  'lottery-application',
  'application_form',
  'Lottery application',
  'A short application for a draw: who is applying, the request, and where the work happens.',
  '{"fieldOfWork":["general"],"grantSize":["small"],"audience":["nonprofits"]}'::jsonb,
  null,
  1,
  $lottery${
    "forms": [
      {
        "title": "Lottery application",
        "description": "A short application for a funder that will draw awards.",
        "instructions": "Answer in a few sentences. The draw does not read how long an answer is.",
        "purpose": "application",
        "jsonSchema": {
          "type": "object",
          "required": ["projectTitle", "requestedAmount", "where"],
          "properties": {
            "projectTitle": { "type": "string", "title": "Project title", "maxLength": 200 },
            "requestedAmount": { "type": "object", "title": "Amount requested", "properties": { "amount": { "type": "string" }, "currency": { "type": "string" } }, "required": ["amount", "currency"] },
            "where": { "type": "string", "title": "Where the work happens", "maxLength": 200 },
            "firstTime": { "type": "boolean", "title": "This is our first application to this funder" }
          }
        },
        "uiSchema": {
          "type": "VerticalLayout",
          "elements": [
            { "type": "Control", "scope": "#/properties/projectTitle" },
            { "type": "Control", "scope": "#/properties/requestedAmount", "options": { "widget": "money", "widgetOptions": { "currency": "USD" } } },
            { "type": "Control", "scope": "#/properties/where", "options": { "help": "A county, a city, or a neighborhood. Geography is an example of a weight that is not a protected class." } },
            { "type": "Control", "scope": "#/properties/firstTime" }
          ]
        },
        "mappingFromCommonGrants": {},
        "mappingToCommonGrants": { "title": { "field": "projectTitle" }, "requestedAmount": { "field": "requestedAmount" } },
        "fieldMeta": {}
      }
    ],
    "rubrics": [],
    "emails": []
  }$lottery$::jsonb,
  '2026-12-13T00:00:00Z'
)
on conflict (slug) do nothing;

create or replace function gms.webhook_events() returns text[] language sql immutable parallel safe set search_path = '' as $$
  select array[
    'opportunity.published','application.submitted','application.status.changed','review.submitted',
    'decision.committed','award.created','award.status.changed','agreement.executed','tranche.due',
    'tranche.status.changed','disbursement.status.changed','requirement.due','submission.received',
    'submission.accepted','org.change.pending','approval.requested','approval.resolved',
    'draw.locked','draw.ran','draw.corrected'
  ];
$$;
