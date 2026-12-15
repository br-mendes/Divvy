type ExpenseWriteResult = {kind: 'saved'} | {kind: 'rejected'; message: string} | {kind: 'uncertain'};

export function expenseWriteResult(status: number, body: unknown, group: string, expense?: string): ExpenseWriteResult {
  const data = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  if (status >= 400 && status < 500 && data.ok === false) {
    const message = [data.message, data.error].find(value => typeof value === 'string' && value.trim());
    return {kind:'rejected', message: typeof message === 'string' ? message : 'Não foi possível salvar a despesa. Confira os dados.'};
  }
  if (status >= 200 && status < 300 && data.ok === true && data.expense && typeof data.expense === 'object') {
    const {id, divvyid} = data.expense as Record<string, unknown>;
    if (typeof id === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) &&
        typeof divvyid === 'string' && divvyid.toLowerCase() === group.toLowerCase() &&
        (expense === undefined || id.toLowerCase() === expense.toLowerCase())) return {kind:'saved'};
  }
  return {kind:'uncertain'};
}
