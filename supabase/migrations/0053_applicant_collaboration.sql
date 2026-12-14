-- 0053_applicant_collaboration.sql
-- An applicant workspace can invite another organization to write on one application, name the
-- partners on it, ask a fiscal sponsor to approve it, and send one report to more than one funder.
-- The invitation is a share the applicant owns. It is not membership, and it is not a funder share:
-- the applicant's own share is the grant, so no funder_share consent is required.
--
-- What this changes on a live database:
--   * adds `application_partners` (a partner workspace, or a typed name and email, a role, an
--     optional budget share in minor units, and confirmed or declined). Staff of the lead and of
--     the partner workspace can read their rows. Writes are service-only.
--   * adds `sponsored_projects` (the project, the sponsor workspace, and when the sponsor
--     approved). Staff of the lead and of the sponsor can read. Writes are service-only.
--   * adds `application_edits` (one row per field a collaborator changed: the form, the path, and
--     who wrote it). Staff of the lead and of the editor's workspace can read. A funder cannot.
--     Writes are service-only. The table is append-only.
--   * widens `shares.object_type` with 'answer' and 'document', so an answer or a document can be
--     shared as a viewer or copied into the receiving workspace. Every existing row already
--     satisfies the wider check.
--   * replaces `gms.webhook_events()` with the same names plus the collaboration events.
-- No existing row changes. No payment, destination, or identity column is added. A partner's
-- budget share is a number on the application. It does not create an award, a schedule, or a tranche.

create table public.application_partners (
  id                     uuid primary key default gms.uuid_v7(),
  application_id         uuid not null,
  lead_workspace_id      uuid not null references public.workspaces (id) on delete cascade,
  partner_workspace_id   uuid references public.workspaces (id) on delete cascade,
  partner_name           text,
  partner_email          text,
  role                   text not null check (role in ('co_lead', 'partner', 'subrecipient')),
  budget_share_minor     bigint,
  status                 text not null default 'pending' check (status in ('pending', 'confirmed', 'declined')),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (
    (partner_workspace_id is not null and partner_email is null)
    or (partner_workspace_id is null and partner_name is not null and partner_email is not null)
  )
);
comment on table public.application_partners is
  'A partner named on an application. The award still goes to the lead. Service writes; the lead and the partner workspace can read.';
create index application_partners_application_idx on public.application_partners (application_id);
alter table public.application_partners enable row level security;
revoke all on public.application_partners from public, anon, authenticated, service_role;
grant select on public.application_partners to authenticated;
grant select, insert, update, delete on public.application_partners to service_role;
create policy application_partners_select on public.application_partners for select to authenticated
  using (
    gms.is_staff(lead_workspace_id)
    or (partner_workspace_id is not null and gms.is_staff(partner_workspace_id))
  );
create trigger application_partners_touch_updated_at before update on public.application_partners
  for each row execute function gms.touch_updated_at();

create table public.sponsored_projects (
  id                    uuid primary key default gms.uuid_v7(),
  application_id        uuid not null unique,
  lead_workspace_id     uuid not null references public.workspaces (id) on delete cascade,
  sponsor_workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  name                  text not null,
  description           text not null default '',
  contact_email         text not null,
  approved_at           timestamptz,
  approved_by           uuid,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on table public.sponsored_projects is
  'A project applying with a fiscal sponsor. The sponsor approves before submit, and the award recipient is the sponsor.';
create index sponsored_projects_sponsor_idx on public.sponsored_projects (sponsor_workspace_id);
alter table public.sponsored_projects enable row level security;
revoke all on public.sponsored_projects from public, anon, authenticated, service_role;
grant select on public.sponsored_projects to authenticated;
grant select, insert, update, delete on public.sponsored_projects to service_role;
create policy sponsored_projects_select on public.sponsored_projects for select to authenticated
  using (gms.is_staff(lead_workspace_id) or gms.is_staff(sponsor_workspace_id));
create trigger sponsored_projects_touch_updated_at before update on public.sponsored_projects
  for each row execute function gms.touch_updated_at();

create table public.application_edits (
  id                   uuid primary key default gms.uuid_v7(),
  application_id       uuid not null,
  lead_workspace_id    uuid not null references public.workspaces (id) on delete cascade,
  form_id              uuid not null,
  path                 text not null,
  editor_user_id       uuid not null,
  editor_workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  -- created_at/updated_at are kept for uniformity; updated_at never changes because rows never do.
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
comment on table public.application_edits is
  'One field a collaborator changed. The funder does not see these rows. Append-only.';
create index application_edits_application_idx on public.application_edits (application_id, created_at);
create trigger application_edits_no_update_delete before update or delete on public.application_edits
  for each row execute function gms.append_only();
create trigger application_edits_no_truncate before truncate on public.application_edits
  for each statement execute function gms.append_only();
alter table public.application_edits enable row level security;
revoke all on public.application_edits from public, anon, authenticated, service_role;
grant select on public.application_edits to authenticated;
grant select, insert on public.application_edits to service_role;
create policy application_edits_select on public.application_edits for select to authenticated
  using (gms.is_staff(lead_workspace_id) or gms.is_staff(editor_workspace_id));

alter table public.shares drop constraint if exists shares_object_type_check;
alter table public.shares add constraint shares_object_type_check
  check (object_type in ('program', 'competition', 'application', 'award', 'submission', 'docket', 'answer', 'document'));

-- The same names as before, plus the collaboration events a subscription may name.
create or replace function gms.webhook_events() returns text[] language sql immutable parallel safe set search_path = '' as $$
  select array[
    'opportunity.published','application.submitted','application.status.changed','review.submitted',
    'decision.committed','award.created','award.status.changed','agreement.executed','tranche.due',
    'tranche.status.changed','disbursement.status.changed','requirement.due','submission.received',
    'submission.accepted','org.change.pending','approval.requested','approval.resolved',
    'share.created','share.revoked','share.consent_requested','share.consent_granted','application.referred',
    'application.collaborator_invited','application.sponsor_approved','submission.shared_report'
  ];
$$;
