import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { orderBalanceRows, unfilteredBalanceQuery } from '../lib/balancePanelView.ts';

test('clear only the balance period and preserve the current navigation context', () => {
  assert.equal(unfilteredBalanceQuery('tab=balances&from=2026-12-01&to=2026-12-08&key=a&key=b'), '?tab=balances&key=a&key=b');
  assert.equal(unfilteredBalanceQuery('from=2026-12-01'), '?tab=balances');
});

test('sort by absolute balance or name without changing the suggestion input order or values', () => {
  const a = { full_name: 'Zeca', net_balance: 1 };
  const b = { full_name: 'Álvaro', net_balance: 10 };
  const c = { full_name: 'Bruna', net_balance: -20 };
  const d = { full_name: 'Bia', net_balance: -10 };
  const rows = Object.freeze([a,b,c,d]);
  assert.deepEqual(orderBalanceRows(rows,'amount'),[c,b,d,a]);
  assert.deepEqual(orderBalanceRows(rows,'name'),[b,d,c,a]);
  assert.equal(orderBalanceRows(rows,'original'),rows);
  assert.deepEqual(rows,[a,b,c,d]);
});

test('present expense funding and settlement adjustments as separate labelled amounts', () => {
  const ui = readFileSync(new URL('../components/groups/BalancesPanel.tsx', import.meta.url),'utf8');
  assert.match(ui,/aria-label="Saldos por participante"/);
  assert.match(ui,/<dt[^>]*>Pagou em despesas: <\/dt>/);
  assert.match(ui,/<dt[^>]*>Parte no rateio: <\/dt>/);
  assert.match(ui,/settlement\.basis === 'confirmed_payments' && !!member\.confirmed_adjustment/);
  assert.match(ui,/<dt[^>]*>Ajuste por acertos confirmados: <\/dt>/);
  assert.match(ui,/transfers=\{settlement\.transfers\} members=\{members\}/);
});
