-- Aggregate-only comparison. Never merge users by email or elevate a role.
with current_members as (
  select distinct divvy_id as g,user_id as u,role as r from public.divvy_members
), previous_members as (
  select distinct divvyid as g,userid as u,role as r from public.divvymembers
), compared as (
  select a.g as current_group,b.g as old_group,a.r as current_role,b.r as old_role
  from current_members a full join previous_members b using(g,u)
)
select count(*) filter (where current_group is null) as legacy_only,
  count(*) filter (where old_group is null) as current_only,
  count(*) filter (where current_group is not null and old_group is not null
     and current_role is distinct from old_role) as different_roles,
  (select count(*) from public.user_profiles a full join public.userprofiles b using(id)
     where a.id is null or b.id is null) as unmatched_profiles,
  (select count(*) from public.expenses e where e.amount is distinct from
    (select sum(s.amountowed) from public.expensesplits s where s.expenseid=e.id)) as totals_to_review
from compared;
