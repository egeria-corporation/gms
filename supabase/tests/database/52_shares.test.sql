-- Shares: staff of the two workspaces can read their row, a third workspace cannot, and a
-- signed-in user cannot write. A funders thread is invisible to the applicant.
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

insert into auth.users (id, email, aud, role) values
  ('a5200000-0000-4000-8000-0000000000a1', 'admin@share-owner.example', 'authenticated', 'authenticated'),
  ('b5200000-0000-4000-8000-0000000000b1', 'admin@share-other.example', 'authenticated', 'authenticated'),
  ('c5200000-0000-4000-8000-0000000000c1', 'admin@share-applicant.example', 'authenticated', 'authenticated');

insert into public.workspaces (id, kind, handle, display_name) values
  ('0a520000-0000-7000-8000-000000000001', 'funder', 'share-owner', 'Share Owner'),
  ('0b520000-0000-7000-8000-000000000001', 'funder', 'share-other', 'Share Other'),
  ('0c520000-0000-7000-8000-000000000001', 'applicant', 'share-applicant', 'Share Applicant');

insert into public.workspace_members (workspace_id, user_id, role) values
  ('0a520000-0000-7000-8000-000000000001', 'a5200000-0000-4000-8000-0000000000a1', 'admin'),
  ('0b520000-0000-7000-8000-000000000001', 'b5200000-0000-4000-8000-0000000000b1', 'admin'),
  ('0c520000-0000-7000-8000-000000000001', 'c5200000-0000-4000-8000-0000000000c1', 'admin');

insert into public.shares (id, owner_workspace_id, object_type, object_id, grantee_workspace_id, role) values
  ('05200000-0000-7000-8000-000000000001', '0a520000-0000-7000-8000-000000000001', 'competition',
   '05200000-0000-7000-8000-0000000000c1', '0c520000-0000-7000-8000-000000000001', 'viewer');

insert into public.threads (id, workspace_id, funder_workspace_id, applicant_workspace_id, subject_type, subject_id, visibility) values
  ('05200000-0000-7000-8000-000000000071', '0a520000-0000-7000-8000-000000000001', '0a520000-0000-7000-8000-000000000001',
   null, 'competition', '05200000-0000-7000-8000-0000000000c1', 'funders');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a5200000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from public.shares), 1, 'the owning funder reads their share');
select is((select count(*)::int from public.threads where visibility = 'funders'), 1, 'the owning funder reads a funders thread');

select set_config('request.jwt.claims', '{"sub":"c5200000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
select is((select count(*)::int from public.shares), 1, 'the grantee workspace reads the share');
select is((select count(*)::int from public.threads where visibility = 'funders'), 0, 'an applicant cannot read a funders thread');

select set_config('request.jwt.claims', '{"sub":"b5200000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
select is((select count(*)::int from public.shares), 0, 'a third workspace reads nothing');

select throws_ok(
  $$ insert into public.shares (owner_workspace_id, object_type, object_id, grantee_workspace_id, role)
     values ('0a520000-0000-7000-8000-000000000001', 'docket', '05200000-0000-7000-8000-0000000000c1', '0b520000-0000-7000-8000-000000000001', 'viewer') $$,
  '42501', null, 'a signed-in user cannot write a share'
);

reset role;
set local role anon;
select throws_ok($$ select 1 from public.shares $$, '42501', null, 'anon cannot read shares');

select * from finish();
rollback;
