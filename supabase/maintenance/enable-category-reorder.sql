-- Manual additive install before the category-reorder application release.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';
create function public.divvy_swap_category_order(p_group uuid, p_a uuid, p_b uuid, p_expected_a integer, p_expected_b integer)
returns void language plpgsql security invoker set search_path = '' as $swap$
declare
  n integer;
  actual_a integer;
  actual_b integer;
begin
  if p_group is null or p_a is null or p_b is null or p_a = p_b or p_expected_a is null or p_expected_b is null then
    raise exception using errcode='22023', message='Selecione duas categorias diferentes com posições válidas.';
  end if;
  if p_expected_a = p_expected_b then
    raise exception using errcode='40001', message='As categorias estão empatadas. Defina ordens diferentes ou recarregue.';
  end if;

  perform c.id from public.expense_categories c
    where c.divvyid=p_group and c.isarchived is not true and c.id in (p_a,p_b)
    order by c.id for update;
  get diagnostics n = row_count;
  if n <> 2 then
    raise exception using errcode='42501', message='Categorias indisponíveis para reordenar.';
  end if;

  select c.sortorder into actual_a from public.expense_categories c where c.divvyid=p_group and c.id=p_a;
  select c.sortorder into actual_b from public.expense_categories c where c.divvyid=p_group and c.id=p_b;
  if actual_a is distinct from p_expected_a or actual_b is distinct from p_expected_b or exists (
    select 1 from public.expense_categories c where c.divvyid=p_group and c.isarchived is not true
      and c.id not in (p_a,p_b)
      and coalesce(c.sortorder,0) between least(p_expected_a,p_expected_b) and greatest(p_expected_a,p_expected_b)
  ) then
    raise exception using errcode='40001', message='A ordem mudou ou há um empate. Recarregue as categorias.';
  end if;

  update public.expense_categories c
    set sortorder=case c.id when p_a then p_expected_b else p_expected_a end,
        updatedat=pg_catalog.timezone('UTC', pg_catalog.statement_timestamp())
    where c.divvyid=p_group and c.isarchived is not true and c.id in (p_a,p_b);
  get diagnostics n = row_count;
  if n <> 2 then
    raise exception using errcode='42501', message='A troca não pôde ser aplicada às duas categorias.';
  end if;
end
$swap$;
revoke all on function public.divvy_swap_category_order(uuid,uuid,uuid,integer,integer) from public, anon, service_role;
grant execute on function public.divvy_swap_category_order(uuid,uuid,uuid,integer,integer) to authenticated;
commit;
