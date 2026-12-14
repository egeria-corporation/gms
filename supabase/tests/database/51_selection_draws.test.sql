-- The draw table holds the encrypted secret. Anonymous and signed-in callers cannot read it.
begin;
create extension if not exists pgtap with schema extensions;

select plan(2);

set local role anon;
select throws_ok($$ select * from public.selection_draws $$, '42501', null, 'a visitor cannot read a draw');

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
select throws_ok($$ select * from public.selection_draws $$, '42501', null, 'a signed-in person cannot read a draw');

select * from finish();
rollback;
