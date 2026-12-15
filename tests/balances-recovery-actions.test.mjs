import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const ui = readFileSync(new URL('../components/groups/BalancesPanel.tsx', import.meta.url), 'utf8');

test('manual refresh bypasses caches and shares the error retry request path without changing scope', () => {
  assert.match(ui, /if \(from\) q\.set\('from', from\)/);
  assert.match(ui, /if \(to\) q\.set\('to', to\)/);
  assert.match(ui, /cache: 'no-store', signal: controller\.signal/);
  assert.match(ui, /onClick=\{reloadBalances\}>Atualizar saldos/);
  assert.match(ui, /onClick=\{reloadBalances\}>Tentar novamente/);
});
test('the same group payment history is offered only for confirmed-payment balance scope', () => {
  assert.match(ui, /settlement\.basis === 'confirmed_payments' && \(\s*<Link href=\{settlement\.pendingCount\?"\?tab=payments&paymentView=pending":"\?tab=payments"\}/);
});
test('search and balance filter reset is actionable even with results and preserves sorting', () => {
  assert.match(ui, /hasMemberFilters = Boolean\(memberQuery\.trim\(\)\) \|\| balanceFilter !== 'all'/);
  assert.match(ui, /setMemberQuery\(''\); setBalanceFilter\('all'\); \}\}>Limpar busca e filtro de saldo/);
});
