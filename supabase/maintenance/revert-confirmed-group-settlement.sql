-- Manual rollback of this rule only (no financial rows or old validations removed).
begin;
set local lock_timeout = '5s';
drop trigger if exists divvy_lock_open_group_for_settlement on public.divvy_settlement_payments;
drop trigger if exists divvy_validate_settlement_before_closure on public.divvies;
drop function if exists public.divvy_lock_open_group_for_settlement();
drop function if exists public.divvy_validate_settlement_before_closure();
commit;
