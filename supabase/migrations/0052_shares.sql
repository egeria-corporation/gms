-- 0052_shares.sql
-- One funder shares one record with another funder, or with an email address that later binds to a
-- workspace. A share is not membership: the other funder stays in their own workspace and can open
-- only the record the share names, and only while the share is live.
--
-- What this changes on a live database:
--   * adds `shares` (the record, its owner workspace, exactly one of a grantee workspace or a
--     grantee email, the role, an optional expiry, revoked at, the consent that unlocked applicant
--     material, and the SHA-256 of an email link token). Staff of the owner and of the grantee
--     workspace can read their own rows. Writes are service-only. A third workspace reads nothing.
--   * widens `consents.basis` to allow 'funder_share' (an applicant letting one receiving funder
--     see material the owning funder shared). Every existing row already satisfies the wider check.
--   * widens `threads.visibility` with 'funders' and `threads.subject_type` with 'docket'.
--     'outside_application' stays allowed. A funders thread is for the funders on a share.
--     Applicants cannot read it.
--   * replaces `gms.can_see_thread` so 'funders' is the owning funder's staff, or the receiving
--     funder's staff when a live share covers that subject. The old three visibilities are unchanged.
--   * replaces `gms.webhook_events()` with the same names plus the share events, so a subscription
--     can name them.
-- No existing row changes. No payment, destination, or identity column is added.

create table public.shares (
  id                    uuid primary key default gms.uuid_v7(),
  owner_workspace_id    uuid not null references public.workspaces (id) on delete cascade,
  object_type           text not null check (object_type in ('program', 'competition', 'application', 'award', 'submission', 'docket')),
  object_id             uuid not null,
  -- Exactly one. An email share has no workspace until the invited address signs in and binds one,
  -- and the email is cleared at that moment (the ledger keeps it masked).
  grantee_workspace_id  uuid references public.workspaces (id) on delete cascade,
  grantee_email         text check (grantee_email is null or (grantee_email = lower(btrim(grantee_email)) and length(grantee_email) between 3 and 320 and grantee_email ~ '^[^@\s]+@[^@\s]+$')),
  role                  text not null check (role in ('viewer', 'commenter', 'reviewer', 'editor')),
  expires_at            timestamptz,
  revoked_at            timestamptz,
  consent_id            uuid references public.consents (id) on delete set null,
  -- base64url SHA-256 of the email link token. The token itself is never stored. Null on a workspace share.
  token_hash            text unique check (token_hash is null or token_hash ~ '^[A-Za-z0-9_-]{43}$'),
  created_by            uuid,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check ((grantee_workspace_id is not null) <> (grantee_email is not null))
);
comment on table public.shares is
  'A funder shares one record with another workspace or an email address. Not membership. Service writes; staff of the two workspaces can read their rows.';
create index shares_owner_idx on public.shares (owner_workspace_id, object_type, object_id);
create index shares_grantee_idx on public.shares (grantee_workspace_id) where grantee_workspace_id is not null;

alter table public.shares enable row level security;
revoke all on public.shares from public, anon, authenticated, service_role;
grant select on public.shares to authenticated;
grant select, insert, update, delete on public.shares to service_role;
create policy shares_select on public.shares for select to authenticated
  using (
    gms.is_staff(owner_workspace_id)
    or (grantee_workspace_id is not null and gms.is_staff(grantee_workspace_id))
  );
create trigger shares_touch_updated_at before update on public.shares
  for each row execute function gms.touch_updated_at();

-- An applicant letting one receiving funder see material another funder shared.
alter table public.consents drop constraint if exists consents_basis_check;
alter table public.consents add constraint consents_basis_check
  check (basis in ('application', 'passport_grant', 'shared_submission', 'award', 'funder_share'));

-- Funders talk to each other on a share. Applicants never see that thread.
do $$
declare c name;
begin
  for c in
    select con.conname from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'threads' and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%visibility in%'
  loop
    execute format('alter table public.threads drop constraint %I', c);
  end loop;
  for c in
    select con.conname from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'threads' and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%subject_type in%'
  loop
    execute format('alter table public.threads drop constraint %I', c);
  end loop;
end $$;

alter table public.threads add constraint threads_visibility_check
  check (visibility in ('shared', 'funder_internal', 'applicant_internal', 'funders'));
alter table public.threads add constraint threads_subject_type_check
  check (subject_type in ('application', 'award', 'requirement', 'competition', 'outside_application', 'docket'));
alter table public.threads add constraint threads_funders_party_check
  check (visibility <> 'funders' or funder_workspace_id is not null);

drop policy if exists threads_select on public.threads;
drop policy if exists messages_select on public.messages;
drop function if exists gms.can_see_thread(uuid, uuid, text);

-- Applicants never see 'funders'. The receiving funder's staff do only when a live share covers
-- the subject. Setup, a rubric, and a docket need no consent. An application or a submission does.
create function gms.can_see_thread(funder_ws uuid, applicant_ws uuid, visibility text, subject_type text default null, subject_id uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select case visibility
    when 'shared' then gms.is_staff(funder_ws) or gms.is_member(applicant_ws)
    when 'funder_internal' then gms.is_staff(funder_ws)
    when 'applicant_internal' then gms.is_member(applicant_ws)
    when 'funders' then
      gms.is_staff(funder_ws)
      or (
        subject_id is not null
        and exists (
          select 1 from public.shares s
          where s.owner_workspace_id = funder_ws
            and s.object_type = subject_type
            and s.object_id = subject_id
            and s.revoked_at is null
            and (s.expires_at is null or s.expires_at > pg_catalog.now())
            and s.grantee_workspace_id is not null
            and gms.is_staff(s.grantee_workspace_id)
            and (
              s.object_type not in ('application', 'submission')
              or exists (
                select 1 from public.consents c
                where c.id = s.consent_id and c.revoked_at is null and c.basis = 'funder_share'
              )
            )
        )
      )
    else false
  end;
$$;
revoke all on function gms.can_see_thread(uuid, uuid, text, text, uuid) from public, anon;
grant execute on function gms.can_see_thread(uuid, uuid, text, text, uuid) to authenticated, service_role;

create policy threads_select on public.threads for select to authenticated
  using (gms.can_see_thread(funder_workspace_id, applicant_workspace_id, visibility, subject_type, subject_id));
create policy messages_select on public.messages for select to authenticated
  using (exists (select 1 from public.threads t
                 where t.id = thread_id
                   and gms.can_see_thread(t.funder_workspace_id, t.applicant_workspace_id, t.visibility, t.subject_type, t.subject_id)));

-- The same names as before, plus the share events a subscription may name.
create or replace function gms.webhook_events() returns text[] language sql immutable parallel safe set search_path = '' as $$
  select array[
    'opportunity.published','application.submitted','application.status.changed','review.submitted',
    'decision.committed','award.created','award.status.changed','agreement.executed','tranche.due',
    'tranche.status.changed','disbursement.status.changed','requirement.due','submission.received',
    'submission.accepted','org.change.pending','approval.requested','approval.resolved',
    'share.created','share.revoked','share.consent_requested','share.consent_granted','application.referred'
  ];
$$;
