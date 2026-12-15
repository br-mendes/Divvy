import assert from 'node:assert/strict';
import test from 'node:test';
import {paginateGroups} from '../lib/groupPagination.ts';
test('pagina apenas os grupos disponíveis e preserva a ordem após filtro',()=>{
 const rows=Array.from({length:25},(_,i)=>i+1);
 for(const [size,page,start,end] of [[0,1,0,0],[12,1,1,12],[13,2,13,13],[25,2,13,24],[25,99,25,25]]) {
  const got=paginateGroups(rows.slice(0,size),page);
  assert.deepEqual([got.start,got.end,got.total],[start,end,size]);
  assert.deepEqual(got.rows,rows.slice(start?start-1:0,end));
 }
 assert.equal(paginateGroups(rows,Infinity).page,1);
 assert.equal(paginateGroups(rows,2.5).page,2);
});
