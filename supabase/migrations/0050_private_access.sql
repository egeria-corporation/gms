-- 0050_private_access.sql
-- Private access (docs/access.md): a program and a call are public, unlisted, or private.
-- Applying is open or by invitation. An invitation is a hashed token, like a direct award.
--
-- What this changes on a live database:
--   * adds programs.visibility and opportunities.visibility (public | unlisted | private),
--     opportunities.apply_access (open | invited) and opportunities.application_limit
--     (none | per_competition | per_opportunity | per_program_per_fiscal_year).
--     Existing rows become public and open, except a call whose publish.publicPage is false,
--     which becomes unlisted. Nobody who can see a call today loses that, and nobody new gains a
--     private call: there are none until a funder sets one.
--   * keeps publish.publicPage for one release, derived from visibility (public is true; unlisted
--     and private are false). The backfill writes that derivation so the two cannot disagree.
--   * adds competition_invitations and competition_invitation_sends. Both are service role only
--     (RLS on, no signed-in policy), the same shape as award_invitations (0028). A token is stored
--     as its SHA-256 only. Send limits use gms_claim_competition_invitation_send.
--   * a call cannot be private and open to anyone (private needs invited). A call cannot be
--     stored more visible than its program; the API lowers the calls and writes the ledger when
--     a program becomes more private.
-- No existing call changes who can see it in a list or by its CommonGrants id. The public slug
-- page for an unlisted call opens for anyone with the link (docs/decisions.md, 2026-12-13).

alter table public.programs
  add column visibility text not null default 'public'
  check (visibility in ('public', 'unlisted', 'private'));
comment on column public.programs.visibility is
  'Who can see this program''s calls: public (lists), unlisted (link only), private (invited organizations and this workspace''s staff). docs/access.md.';

alter table public.opportunities
  add column visibility text not null default 'public'
    check (visibility in ('public', 'unlisted', 'private')),
  add column apply_access text not null default 'open'
    check (apply_access in ('open', 'invited')),
  add column application_limit text not null default 'per_competition'
    check (application_limit in ('none', 'per_competition', 'per_opportunity', 'per_program_per_fiscal_year')),
  add constraint opportunities_private_needs_invited
    check (visibility <> 'private' or apply_access = 'invited');
comment on column public.opportunities.visibility is
  'public: lists and the link. unlisted: the link and the CommonGrants id, not lists. private: 404 unless invited or staff of the owning workspace. docs/access.md.';
comment on column public.opportunities.apply_access is
  'open: anyone who can see the call may start. invited: only an accepted competition invitation. A private call is always invited.';
comment on column public.opportunities.application_limit is
  'How many live applications one organization may have: none, one per competition (the default), one per opportunity, or one per program in the program''s fiscal year.';

-- A call whose public page was off is unlisted. Everything else stays public. apply_access stays open.
update public.opportunities
   set visibility = 'unlisted'
 where coalesce(publish ->> 'publicPage', 'true') = 'false';

-- publish.publicPage follows visibility for this release.
update public.opportunities
   set publish = jsonb_set(coalesce(publish, '{}'::jsonb), '{publicPage}', to_jsonb(visibility = 'public'), true);

-- A private program turns on the confidential default for awards created after the change.
-- Existing awards are left as they are (the insert trigger in 0037 reads the flag at insert).
create or replace function gms.program_private_awards_confidential()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.visibility = 'private' then
    new.awards_confidential := true;
  end if;
  return new;
end;
$$;
comment on function gms.program_private_awards_confidential() is
  'A program set to private marks new awards confidential (0037). Existing awards are not rewritten.';
create trigger programs_private_awards_confidential
  before insert or update of visibility on public.programs
  for each row execute function gms.program_private_awards_confidential();

-- A call cannot be stored more visible than its program. Lowering is the API's, so each change is ledgered.
create or replace function gms.opportunity_within_program_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent text;
  rank_of text[] := array['private', 'unlisted', 'public'];
begin
  if new.program_id is null then
    return new;
  end if;
  select p.visibility into parent from public.programs p where p.id = new.program_id;
  if parent is not null and array_position(rank_of, new.visibility) > array_position(rank_of, parent) then
    raise exception 'opportunity visibility exceeds its program' using errcode = '23514';
  end if;
  -- publicPage stays derived: public is true, unlisted and private are false.
  new.publish := jsonb_set(coalesce(new.publish, '{}'::jsonb), '{publicPage}', to_jsonb(new.visibility = 'public'), true);
  return new;
end;
$$;
comment on function gms.opportunity_within_program_visibility() is
  'Refuses a call more visible than its program and keeps publish.publicPage derived from visibility.';
create trigger opportunities_within_program_visibility
  before insert or update of visibility, program_id, publish on public.opportunities
  for each row execute function gms.opportunity_within_program_visibility();

-- ---------------------------------------------------------------- invitations
create table public.competition_invitations (
  id                      uuid primary key default gms.uuid_v7(),
  workspace_id            uuid not null references public.workspaces (id) on delete cascade,
  competition_id          uuid not null references public.competitions (id) on delete cascade,
  -- Exactly one of an address or an applicant workspace. The address is stored trimmed and lower case.
  email                   text check (email is null or (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 320)),
  applicant_workspace_id  uuid references public.workspaces (id) on delete cascade,
  organization_name       text check (organization_name is null or length(organization_name) <= 200),
  message                 text check (message is null or length(message) <= 2000),
  -- base64url SHA-256 of the token. The token itself is emailed and then forgotten.
  token_hash              text not null check (token_hash ~ '^[A-Za-z0-9_-]{43}$'),
  status                  text not null default 'sent' check (status in ('sent', 'accepted', 'revoked', 'expired')),
  expires_at              timestamptz not null,
  sent_count              integer not null default 1 check (sent_count >= 1),
  last_sent_at            timestamptz not null default now(),
  accepted_at             timestamptz,
  accepted_by             uuid,
  accepted_workspace_id   uuid references public.workspaces (id) on delete set null,
  revoked_at              timestamptz,
  created_by              uuid not null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  check (num_nonnulls(email, applicant_workspace_id) = 1),
  check (num_nonnulls(accepted_at, revoked_at) <= 1),
  check ((accepted_at is null) = (accepted_by is null)),
  check (accepted_workspace_id is null or accepted_at is not null),
  check ((status = 'accepted') = (accepted_at is not null)),
  check ((status = 'revoked') = (revoked_at is not null))
);
comment on table public.competition_invitations is
  'Who may apply to an invited or private call. Token hash only. Service role only (apps/api/src/services/competition-invitations.ts).';
create unique index competition_invitations_token_idx on public.competition_invitations (token_hash);
create index competition_invitations_competition_idx on public.competition_invitations (competition_id, created_at desc);
create unique index competition_invitations_email_live_idx
  on public.competition_invitations (competition_id, email)
  where email is not null and revoked_at is null;
create unique index competition_invitations_workspace_live_idx
  on public.competition_invitations (competition_id, applicant_workspace_id)
  where applicant_workspace_id is not null and revoked_at is null;

alter table public.competition_invitations enable row level security;
revoke all on public.competition_invitations from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.competition_invitations to service_role;
create trigger competition_invitations_touch_updated_at before update on public.competition_invitations
  for each row execute function gms.touch_updated_at();

create table public.competition_invitation_sends (
  id                uuid primary key default gms.uuid_v7(),
  workspace_id      uuid not null references public.workspaces (id) on delete cascade,
  sender_user_id    uuid not null,
  address_key       text check (address_key is null or address_key ~ '^[0-9A-Za-z:./-]{1,80}$'),
  recipient_digest  text not null check (recipient_digest ~ '^[A-Za-z0-9_-]{43}$'),
  sent_at           timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
comment on table public.competition_invitation_sends is
  'Competition invitation emails, for the rolling send limits. The recipient is a digest. Service role only.';
create index competition_invitation_sends_sent_idx on public.competition_invitation_sends (sent_at);
create index competition_invitation_sends_workspace_idx on public.competition_invitation_sends (workspace_id, sent_at);
create index competition_invitation_sends_sender_idx on public.competition_invitation_sends (sender_user_id, sent_at);
create index competition_invitation_sends_address_idx on public.competition_invitation_sends (address_key, sent_at) where address_key is not null;
create index competition_invitation_sends_recipient_idx on public.competition_invitation_sends (recipient_digest, sent_at);

alter table public.competition_invitation_sends enable row level security;
revoke all on public.competition_invitation_sends from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.competition_invitation_sends to service_role;
create trigger competition_invitation_sends_touch_updated_at before update on public.competition_invitation_sends
  for each row execute function gms.touch_updated_at();

-- 0039's list, plus the invitation's competition.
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
    ('competition_invitations', 'competition_id', 'competitions')
$$;
revoke all on function gms.same_workspace_rules() from public, anon, authenticated;
grant execute on function gms.same_workspace_rules() to service_role;

create trigger competition_invitations_same_workspace
  before insert or update of competition_id, workspace_id on public.competition_invitations
  for each row execute function gms.same_workspace_as_parent();
create trigger competition_invitations_workspace_immutable
  before update of workspace_id on public.competition_invitations
  for each row execute function gms.workspace_id_immutable();

-- The same windows and lock shape as gms_claim_award_invitation_send (0028), on this table.
create or replace function public.gms_claim_competition_invitation_send(
  p_workspace uuid, p_sender uuid, p_address text, p_recipient text,
  p_workspace_limit integer, p_sender_limit integer, p_address_limit integer, p_recipient_limit integer, p_instance_limit integer
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  day_ago timestamptz := now() - interval '24 hours';
  sent uuid;
begin
  if p_workspace is null or p_sender is null or p_recipient is null
     or p_workspace_limit is null or p_sender_limit is null or p_address_limit is null or p_recipient_limit is null or p_instance_limit is null then
    raise exception 'every key and limit is required (the address may be null)';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gms.competition_invitation_sends', 0));
  delete from public.competition_invitation_sends s where s.sent_at < now() - interval '8 days';
  if (select count(*) from public.competition_invitation_sends s where s.workspace_id = p_workspace and s.sent_at > day_ago) >= p_workspace_limit then
    return jsonb_build_object('outcome', 'workspace');
  end if;
  if (select count(*) from public.competition_invitation_sends s where s.sender_user_id = p_sender and s.sent_at > day_ago) >= p_sender_limit then
    return jsonb_build_object('outcome', 'sender');
  end if;
  if p_address is not null and (select count(*) from public.competition_invitation_sends s where s.address_key = p_address and s.sent_at > day_ago) >= p_address_limit then
    return jsonb_build_object('outcome', 'address');
  end if;
  if (select count(*) from public.competition_invitation_sends s where s.recipient_digest = p_recipient and s.sent_at > now() - interval '7 days') >= p_recipient_limit then
    return jsonb_build_object('outcome', 'recipient');
  end if;
  if (select count(*) from public.competition_invitation_sends s where s.sent_at > day_ago) >= p_instance_limit then
    return jsonb_build_object('outcome', 'instance');
  end if;
  insert into public.competition_invitation_sends (workspace_id, sender_user_id, address_key, recipient_digest)
  values (p_workspace, p_sender, p_address, p_recipient)
  returning id into sent;
  return jsonb_build_object('outcome', 'ok', 'sendId', sent);
end;
$$;

create or replace function public.gms_release_competition_invitation_send(p_send uuid)
returns void
language sql security definer set search_path = ''
as $$
  delete from public.competition_invitation_sends s where s.id = p_send;
$$;

revoke all on function public.gms_claim_competition_invitation_send(uuid, uuid, text, text, integer, integer, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.gms_release_competition_invitation_send(uuid) from public, anon, authenticated;
grant execute on function public.gms_claim_competition_invitation_send(uuid, uuid, text, text, integer, integer, integer, integer, integer) to service_role;
grant execute on function public.gms_release_competition_invitation_send(uuid) to service_role;
