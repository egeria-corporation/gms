-- Private access (0050): invitation rows are the service role's alone. Anonymous and signed-in
-- sessions cannot read them. Run as the database owner so a grant that leaks fails here.
begin;
create extension if not exists pgtap with schema extensions;

select plan(4);

set local role anon;
select throws_ok($$ select 1 from public.competition_invitations $$, '42501', null, 'anon cannot read competition invitations');
select throws_ok($$ select 1 from public.competition_invitation_sends $$, '42501', null, 'anon cannot read invitation send counts');

set local role authenticated;
select throws_ok($$ select 1 from public.competition_invitations $$, '42501', null, 'a signed-in user cannot read competition invitations');
select throws_ok($$ select 1 from public.competition_invitation_sends $$, '42501', null, 'a signed-in user cannot read invitation send counts');

select * from finish();
rollback;
