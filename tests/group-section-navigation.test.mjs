import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {groupSections,resolveGroupSection,groupSectionHref} from '../lib/groupSectionNavigation.ts';

test('uses the same sections for display and parsing, including the flag for recurring',()=>{
  for(const tab of groupSections(true)) assert.equal(resolveGroupSection(new URLSearchParams({tab:tab.key}),true),tab.key);
  assert.equal(resolveGroupSection(new URLSearchParams('tab=recurring'),false),'expenses');
  assert.equal(resolveGroupSection(new URLSearchParams('tab=missing'),true),'expenses');
  assert.equal(groupSections(false).some(t=>t.key==='recurring'),false);
});

test('links stay in the same group and preserve period without replaying the add-expense action',()=>{
  const href=groupSectionHref('g/a','new=1&from=2026-12-01&to=2026-12-05&tab=expenses','balances');
  const url=new URL(href,'https://divvy.example.test');
  assert.equal(url.pathname,'/groups/g%2Fa');
  assert.deepEqual(Object.fromEntries(url.searchParams),{from:'2026-12-01',to:'2026-12-05',tab:'balances'});
});

test('desktop and mobile navigation keep browser history and expose an accessible content target',()=>{
  const tabs=readFileSync(new URL('../components/groups/GroupTabs.tsx',import.meta.url),'utf8');
  const page=readFileSync(new URL('../components/groups/GroupPageClient.tsx',import.meta.url),'utf8');
  assert.match(tabs,/<Link key=\{t.key\} href=\{hrefFor\(t.key\)\}/);
  assert.match(tabs,/href=\{'#'\+contentId\}/);
  assert.match(page,/router\.push\(hrefFor\(next\),\{scroll:false\}\)/);
  assert.match(page,/sectionHeading.current.focus\(\)/);
});
