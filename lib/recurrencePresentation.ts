type ProjectionRow = { month: string; memberId: string; cents: number };

// Input has already passed recurrenceProjection, including nonnegative, safe total in cents.
export function monthlyRecurrenceBreakdown(rows: ProjectionRow[], selectedMember: string) {
  const totals = new Map<string, number>();
  const months = new Map<string, { month: string; rows: ProjectionRow[]; cents: number }>();
  let visibleTotal = 0;
  for (const row of rows) {
    totals.set(row.memberId, (totals.get(row.memberId) ?? 0) + row.cents);
    if (selectedMember && selectedMember !== row.memberId) continue;
    const month = months.get(row.month) ?? { month: row.month, rows: [], cents: 0 };
    month.rows.push(row);
    month.cents += row.cents;
    months.set(row.month, month);
    visibleTotal += row.cents;
  }
  return { totals, months: [...months.values()], visibleTotal };
}

export function nextRecurrenceLabel(
  row: { active: boolean; next_on: string },
  today: string,
  { archived, groupEligible }: { archived: boolean; groupEligible: boolean }
) {
  if (!row.active) return 'Pausada';
  if (archived) return 'Lançamento indisponível: grupo arquivado';
  if (!groupEligible) return 'Lançamento indisponível: grupo não elegível';
  return row.next_on <= today ? 'Pronta para lançar' : 'Ativa, vencimento futuro';
}

export function recurringListingPresentation(count: number | undefined, loading: boolean, error: string) {
  const rows = typeof count === 'number' && count > 0;
  return { rows, stale: rows && (loading || Boolean(error)), empty: count === 0 && !loading && !error };
}
