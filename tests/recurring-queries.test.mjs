import assert from 'node:assert/strict';
import test from 'node:test';
import { recurringTextQuery, recurringSplitPreview } from '../lib/recurringQueries.ts';

test('finds accent-insensitive labels and preserves the source order and selection data', () => {
  const rows=[{name:'João',selected:true},{name:'Maria',selected:false},{name:'José',selected:true}];
  assert.deepEqual(recurringTextQuery(rows,' jO ',r=>r.name),[rows[0],rows[2]]);
  assert.deepEqual(recurringTextQuery(rows,'maria',r=>r.name),[rows[1]]);
  assert.equal(recurringTextQuery(rows,' ',r=>r.name),rows);
  assert.equal(rows[0].selected,true);
});
test('combines text and category search terms within one loaded recurring item',()=>{
  const rows=[['Almoço','Alimentação'],['Almoço','Atividade'],['Café','Alimentação']];
  assert.deepEqual(recurringTextQuery(rows,'almoco alimentacao',r=>r.join(' ')),[rows[0]]);
  assert.deepEqual(recurringTextQuery(rows,'algo não carregado',r=>r.join(' ')),[]);
});
test('preview represents exactly all cents with or without a remainder',()=>{
  assert.deepEqual(recurringSplitPreview(1000,2),{base:500,extra:0,baseCount:2});
  assert.deepEqual(recurringSplitPreview(1001,2),{base:500,extra:1,baseCount:1});
  assert.deepEqual(recurringSplitPreview(1,3),{base:0,extra:1,baseCount:2});
  for(const value of [null,0,-1,1.2,1e12])assert.equal(recurringSplitPreview(value,2),null);
  for(const people of [0,-1,1.5,101])assert.equal(recurringSplitPreview(100,people),null);
});
