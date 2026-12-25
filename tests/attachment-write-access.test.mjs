import test from 'node:test';
import assert from 'node:assert/strict';
import { attachmentReadAccess, attachmentWriteAccess } from '../app/api/_utils/attachmentWriteAccess.ts';

const group = 'group', expense = 'expense', actor = 'owner';
function fixture(overrides = {}) {
  const calls = [];
  const tables = {
    divvies:{data:{id:group,creatorid:actor,isarchived:false}},
    divvy_members:{data:{divvy_id:group,user_id:actor,role:'owner'}},
    expenses:{data:{id:expense,divvyid:group,date:'2026-12-15',locked:false}},
    divvy_periods:{data:[]},
    ...overrides,
  };
  const db = {from(name) {
    const predicates = [];
    calls.push({name,predicates});
    return {
      select(){return this},
      eq(...args){predicates.push(['eq',...args]);return this},
      lte(...args){predicates.push(['lte',...args]);return this},
      gte(...args){predicates.push(['gte',...args]);return this},
      maybeSingle(){return Promise.resolve(tables[name])},
      limit(){return Promise.resolve(tables[name])},
    };
  }};
  return {db,calls};
}

test('only the confirmed owner of an open group and editable expense can manage attachments',async()=>{
  const {db,calls}=fixture();
  assert.equal(await attachmentWriteAccess(db,actor,group,expense),200);
  assert.deepEqual(calls.map(({name})=>name),['divvies','divvy_members','expenses','divvy_periods']);
  assert.ok(calls[2].predicates.some(row=>row.join(':')==='eq:divvyid:group'));
  assert.ok(calls[3].predicates.some(row=>row.join(':')==='gte:period_to:2026-12-15'));
});

test('role mismatch, missing rows, archive, manual lock, period closure, and uncertain reads fail closed',async()=>{
  for (const [overrides, expected] of [
    [{divvies:{data:null}},404],
    [{divvy_members:{data:{divvy_id:group,user_id:actor,role:'member'}}},403],
    [{divvy_members:{data:null}},403],
    [{divvy_members:{data:{divvy_id:'other',user_id:actor,role:'owner'}}},503],
    [{expenses:{data:{id:'unrelated',divvyid:group,locked:false}}},503],
    [{divvies:{data:{id:group,creatorid:actor,isarchived:true}}},409],
    [{expenses:{data:{id:expense,divvyid:group,locked:true}}},409],
    [{divvy_periods:{data:[{id:'period'}]}},409],
    [{divvy_periods:{error:{code:'TEST'}}},503],
  ]) {
    assert.equal(await attachmentWriteAccess(fixture(overrides).db,actor,group,expense),expected);
  }
});

test('leitura exige vínculo canônico e despesa exata, mas preserva arquivos de grupos arquivados e despesas bloqueadas',async()=>{
  for(const [overrides,expected] of [
    [{expenses:{data:{id:expense,divvyid:group,locked:true}}},200],
    [{divvy_members:{data:null}},403],
    [{divvy_members:{data:{divvy_id:group,user_id:'other',role:'member'}}},503],
    [{divvy_members:{data:{divvy_id:group,user_id:actor,role:'unknown'}}},503],
    [{expenses:{data:null}},404],
    [{expenses:{data:{id:expense,divvyid:'other'}}},503],
    [{expenses:{error:{code:'42P01'}}},503],
  ]){
    assert.equal(await attachmentReadAccess(fixture(overrides).db,actor,group,expense),expected);
  }
});
