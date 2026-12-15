import type { ObligationGroup } from './dashboardMonthlyObligations';

const groupNames = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
const amount = (row: ObligationGroup) => row.bookedDebtCents + row.projectedRecurrenceCents;

export function presentObligationsRows(
  groups: readonly ObligationGroup[],
  names: ReadonlyMap<string, string>,
  owingOnly: boolean,
): ObligationGroup[] {
  return groups.filter(row => !owingOnly || amount(row) > 0)
    .sort((a, b) => amount(b) - amount(a)
      || groupNames.compare(names.get(a.id) ?? '', names.get(b.id) ?? '')
      || a.id.localeCompare(b.id));
}
