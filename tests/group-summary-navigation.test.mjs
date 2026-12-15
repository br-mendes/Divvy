import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { coversAllActiveGroups, dashboardMonthLabel, formatDebtCents, readMonthlyObligations } from '../lib/dashboardMonthlyObligations.ts';
import { filterGroupStatus, searchGroups } from '../lib/groupSearch.ts';
import { paginateGroups } from '../lib/groupPagination.ts';
import { groupTypesWithSelection } from '../lib/groupsListNavigation.ts';
import { presentObligationsRows } from '../lib/obligationsSummaryView.ts';

const h = (type, props) => ({ type, props });
const noEffect = () => {};
const useMemo = fn => fn();
const active = { id: 'a', name: 'Viagem', isarchived: false };
const archived = { id: 'b', name: 'Casa', isarchived: true };

function loadComponent(name, dependencies) {
  const input = readFileSync(new URL('../components/groups/' + name + '.tsx', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(input, { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: false,
  } });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require: path => ({
      'react/jsx-runtime': { jsx: h, jsxs: h, Fragment: Symbol('Fragment') },
      'next/link': { default: 'Link' },
      ...dependencies,
    })[path],
  });
  return exports;
}

function nodes(tree, predicate) {
  if (Array.isArray(tree)) return tree.flatMap(child => nodes(child, predicate));
  if (!tree?.props) return [];
  return [...(predicate(tree) ? [tree] : []), ...nodes(tree.props.children, predicate)];
}

function renderSummary(state, overrides = {}) {
  const updates = [];
  const { GroupObligationsSummary } = loadComponent('GroupObligationsSummary', {
    react: { useEffect: noEffect, useState: initial => [typeof initial === 'boolean' ? initial : state, next => updates.push(next)], useReducer: () => [0, () => updates.push('retry')] },
    '@/lib/dashboardMonthlyObligations': { coversAllActiveGroups, dashboardMonthLabel, formatDebtCents, readMonthlyObligations },
    '@/lib/obligationsSummaryView': { presentObligationsRows },
  });
  const tree = GroupObligationsSummary({
    groups: [active], loginRedirect: '/groups', onReload: () => updates.push('reload'), ...overrides,
  });
  return { tree, updates };
}

test('groups active-only shortcut clears the previous query, resets pagination and focuses the list', () => {
  const calls = [];
  const summary = Symbol('Summary');
  const initial = [false, null, [active, archived], 3, 'Casa', 'archived'];
  let index = 0;
  const { default: GroupsListClient } = loadComponent('GroupsListClient', {
    react: {
      useState: () => { const i = index++; return [initial[i], value => calls.push([i, value])]; },
      useReducer: () => [0, () => {}],
      useEffect: noEffect,
      useMemo,
      useRef: () => ({ current: { focus: () => calls.push('focus') } }),
    },
    './GroupObligationsSummary': { GroupObligationsSummary: summary },
    '@/lib/dashboardGroups': {},
    '@/lib/groupCardPresentation': { groupCardDate: () => null, groupCardMemberLabel: () => null },
    '@/lib/groupPagination': { paginateGroups },
    '@/lib/groupsListNavigation': { groupTypesWithSelection },
    '@/lib/groupSearch': { filterGroupStatus, searchGroups },
    '@/lib/dashboardBrowsing': { dashboardTypeOptions:()=>[],filterDashboardType:rows=>rows },
    '@/lib/dashboardActiveSort': { sortActiveDashboardGroups:rows=>rows },
    '@/lib/dashboardGroupPresentation': { dashboardGroupTypeLabel:()=>null },
  });
  const tree = GroupsListClient({ monthly: true });
  const card = nodes(tree, n => n.type === summary)[0];
  assert.deepEqual(card.props.groups, [active]);
  card.props.onShowActive();
  assert.deepEqual(calls, [[3, 1], [4, ''], [5, 'active'], 'focus']);
});

test('confirmed total opens per-group details; current-month projection is labeled separately', () => {
  const state = { kind: 'ready', month: '2026-12', total: 2125, booked: 1500, projected: 625,
    groups: [{ ...active, bookedDebtCents: 1500, projectedRecurrenceCents: 625 }] };
  const { tree } = renderSummary(state);
  const disclosure = nodes(tree, n => n.type === 'summary')[0];
  assert.match(disclosure.props.children[0].props.children, /21,25/);
  assert.equal(nodes(tree, n => n.type === 'Link')[0].props.href, '/groups/a');
  assert.ok(nodes(tree, n => n.type === 'p').some(({ props }) =>
    Array.isArray(props.children) && props.children.join('').includes('dezembro de 2026')));
});

test('an amount request failure retries only values, but a scope mismatch reloads both sources', () => {
  const unavailable = renderSummary({ kind: 'unavailable' });
  nodes(unavailable.tree, n => n.type === 'button')[0].props.onClick();
  assert.equal(unavailable.updates[0].kind, 'loading');
  assert.equal(unavailable.updates[1], 'retry');
  const mismatch = renderSummary({ kind: 'ready', groups: [archived] });
  nodes(mismatch.tree, n => n.type === 'button')[0].props.onClick();
  assert.deepEqual(mismatch.updates, ['reload']);
  assert.equal(nodes(mismatch.tree, n => n.type === 'details').length, 0);
});
