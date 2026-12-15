import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { groupsIndexLocation, groupDetailLocation } from '../lib/groupsIndexRoute.ts';

test('old group list routes all use the canonical internal destination and keep query values', () => {
  assert.equal(groupsIndexLocation({}), '/groups');
  assert.equal(groupsIndexLocation({q:'São Paulo', tab:'balances', marker:['a+b','c'], ignore:undefined}),
    '/groups?q=S%C3%A3o+Paulo&tab=balances&marker=a%2Bb&marker=c');
  for (const file of ['group/page.tsx', 'dashboard/page.tsx', 'dashboard/divvies/page.tsx']) {
    assert.match(fs.readFileSync(new URL('../app/'+file, import.meta.url),'utf8'), /app\/group-index-redirect/);
  }
});

test('old individual group links keep the group tab and period without making extra path segments', () => {
  const search={tab:'balances',from:'2026-12-01',to:'2026-12-31'};
  assert.equal(groupDetailLocation('group-id',search),'/groups/group-id?tab=balances&from=2026-12-01&to=2026-12-31');
  assert.equal(groupDetailLocation('unexpected/slash',{}),'/groups/unexpected%2Fslash');
  assert.equal(groupDetailLocation('..',{}),'/groups');
  for (const file of ['divvy/[id]/page.tsx','dashboard/divvies/[id]/page.tsx']) {
    assert.match(fs.readFileSync(new URL('../app/'+file,import.meta.url),'utf8'),/app\/group-detail-redirect/);
  }
});
