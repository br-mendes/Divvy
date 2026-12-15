import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countBalanceKinds, searchBalanceParticipants } from '../lib/balanceParticipantView.ts';

const ana = { full_name: 'Ána Reis', email: 'ana@example.invalid', net_balance: 19 };
const joao = { full_name: 'João Azul', email: 'joao@example.invalid', net_balance: -19 };
const lia = { full_name: 'Lia Azul', email: '', net_balance: -0 };
const members = [ana, joao, lia];

test('participant search ignores accents and whitespace and accepts name or email', () => {
  assert.deepEqual(searchBalanceParticipants(members, '  JOAO Azul '), [joao]);
  assert.deepEqual(searchBalanceParticipants(members, 'ana@example'), [ana]);
  assert.deepEqual(searchBalanceParticipants(members, 'azul'), [joao,lia]);
  assert.equal(searchBalanceParticipants(members, '   '), members);
});

test('balance filter counts are from the matching participants without changing values', () => {
  assert.deepEqual(countBalanceKinds(searchBalanceParticipants(members, 'azul')), { credit: 0, debit: 1, zero: 1 });
  assert.deepEqual(countBalanceKinds(members), { credit: 1, debit: 1, zero: 1 });
});

test('zero participants has its own empty state distinct from search or balance filters', () => {
  const ui = readFileSync(new URL('../components/groups/BalancesPanel.tsx', import.meta.url), 'utf8');
  assert.match(ui, /members\.length === 0 && <p role="status"/);
  assert.match(ui, /Nenhum participante encontrado para esta busca/);
  assert.match(ui, /transfers=\{settlement\.transfers\} members=\{members\}/);
});
