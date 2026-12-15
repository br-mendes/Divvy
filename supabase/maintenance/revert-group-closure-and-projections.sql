-- Optional manual rollback. Disable DIVVY_RECURRING_RULES_ENABLED and revert the
-- application first. Do not drop is_fixed: keep user settings and financial data.
begin;
set local lock_timeout='5s';
drop function if exists public.divvy_dashboard_obligations(date);
drop function if exists public.divvy_personal_monthly_recurrences(date);
drop function if exists public.divvy_project_recurrences(uuid,boolean,date);
drop function if exists public.divvy_close_group(uuid);
drop trigger if exists recurring_require_eligible_group on public.divvy_expense_schedules;
drop function if exists divvy_recurrence_private.require_eligible_group();
drop function if exists divvy_recurrence_private.group_is_fixed(text,boolean);
drop trigger if exists divvy_validate_group_closure on public.divvies;
drop function if exists public.divvy_validate_group_closure();
commit;
