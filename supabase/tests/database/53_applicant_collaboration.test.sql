-- Applicant collaboration: the lead and the partner can read a partner row, a third workspace
-- cannot, a funder cannot read collaborator edits, and a signed-in user cannot write.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

insert into auth.users (id, email, aud, role) values
  ('a5300000-0000-4000-8000-0000000000a1', 'admin@coalition-lead.example', 'authenticated', 'authenticated'),
  ('b5300000-0000-4000-8000-0000000000b1', 'admin@coalition-partner.example', 'authenticated', 'authenticated'),
  ('c5300000-0000-4000-8000-0000000000c1', 'admin@coalition-funder.example', 'authenticated', 'authenticated');

insert into public.workspaces (id, kind, handle, display_name) values
  ('0a530000-0000-7000-8000-000000000001', 'applicant', 'coalition-lead', 'Coalition Lead'),
  ('0b530000-0000-7000-8000-000000000001', 'applicant', 'coalition-partner', 'Coalition Partner'),
  ('0c530000-0000-7000-8000-000000000001', 'funder', 'coalition-funder', 'Coalition Funder');

insert into public.workspace_members (workspace_id, user_id, role) values
  ('0a530000-0000-7000-8000-000000000001', 'a5300000-0000-4000-8000-0000000000a1', 'admin'),
  ('0b530000-0000-7000-8000-000000000001', 'b5300000-0000-4000-8000-0000000000b1', 'admin'),
  ('0c530000-0000-7000-8000-000000000001', 'c5300000-0000-4000-8000-0000000000c1', 'admin');

insert into public.application_partners (id, application_id, lead_workspace_id, partner_workspace_id, role) values
  ('05300000-0000-7000-8000-000000000001', '05300000-0000-7000-8000-0000000000aa',
   '0a530000-0000-7000-8000-000000000001', '0b530000-0000-7000-8000-000000000001', 'partner');

insert into public.application_edits (id, application_id, lead_workspace_id, form_id, path, editor_user_id, editor_workspace_id) values
  ('05300000-0000-7000-8000-0000000000e1', '05300000-0000-7000-8000-0000000000aa',
   '0a530000-0000-7000-8000-000000000001', '05300000-0000-7000-8000-0000000000f1', '/summary',
   'b5300000-0000-4000-8000-0000000000b1', '0b530000-0000-7000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a5300000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from public.application_partners), 1, 'the lead reads the partner row');

select set_config('request.jwt.claims', '{"sub":"b5300000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
select is((select count(*)::int from public.application_partners), 1, 'the partner workspace reads the row');
select is((select count(*)::int from public.application_edits), 1, 'the editor workspace reads the change');

select set_config('request.jwt.claims', '{"sub":"c5300000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
select is((select count(*)::int from public.application_partners), 0, 'a funder reads no partner row');
select is((select count(*)::int from public.application_edits), 0, 'a funder reads no collaborator edit');

select throws_ok(
  $$ insert into public.application_partners (application_id, lead_workspace_id, partner_name, partner_email, role)
     values ('05300000-0000-7000-8000-0000000000aa', '0a530000-0000-7000-8000-000000000001', 'Typed', 'typed@example.com', 'partner') $$,
  '42501', null, 'a signed-in user cannot write a partner'
);

select * from finish();
rollback;
