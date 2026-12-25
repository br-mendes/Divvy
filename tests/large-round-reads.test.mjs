import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCollection } from '../lib/collectionRead.ts';
import { registerHooks } from 'node:module';
import { expenseCsvHeader } from '../lib/expenseCsv.ts';
const csvHook = registerHooks({resolve(s,c,n){return s==='./expenseCsv'?n(s+'.ts',c):n(s,c);}});
const { readGroupCsvDownload } = await import('../lib/groupCsvDownload.ts');
csvHook.deregister();
import { validExpenseSplits } from '../lib/expenseSplitDetails.ts';

test('scoped lists distinguish a missing request source, denial and a different group or expense', async t => {
  const signal = new AbortController().signal;
  const e = {divvyId:'group-1',expenseId:'expense-1'};
  const spoofed = t.mock.method(globalThis,'fetch',async () => Response.json({ok:true,...e,expenseId:'expense-2',splits:[]}));
  assert.deepEqual(await readCollection('/fixture','splits',signal,undefined,e),{kind:'error'});
  spoofed.mock.mockImplementation(async () => Response.json({ok:true,...e,splits:[]}));
  assert.deepEqual(await readCollection('/fixture','splits',signal,undefined,e),{kind:'ready',rows:[]});
  spoofed.mock.mockImplementation(async () => Response.json({ok:true,divvyId:e.divvyId,requests:[],note:'No requests table found.'}));
  assert.deepEqual(await readCollection('/fixture','requests',signal,'No requests table found.',{divvyId:e.divvyId}),{kind:'unavailable'});
  spoofed.mock.mockImplementation(async () => Response.json({}, {status:403}));
  assert.deepEqual(await readCollection('/fixture','requests',signal,undefined,{divvyId:e.divvyId}),{kind:'forbidden'});
});

test('split presentation rejects malformed rows without rounding or dropping anyone',()=>{
  const a={userid:'a',amount_cents:101}, b={userid:'b',amount_cents:100};
  assert.deepEqual(validExpenseSplits([a,b]),[a,b]);
  assert.deepEqual(validExpenseSplits([]),[]);
  for (const rows of [[a,a],[a,null],[a,{...b,amount_cents:0.51}],[a,{...b,amount_cents:Number.MAX_SAFE_INTEGER}]]) {
    assert.equal(validExpenseSplits(rows),null);
  }
});

test('CSV download does not accept HTML and suppresses a canceled body',async t=>{
  const controller=new AbortController();
  const mocked=t.mock.method(globalThis,'fetch',async()=>new Response('<html>login</html>', {headers:{'Content-Type':'text/html'}}));
  await assert.rejects(readGroupCsvDownload('/fixture',controller.signal), /não retornou o arquivo CSV/);
  mocked.mock.mockImplementation(async()=>({
    ok:true,status:200,headers:new Headers({'Content-Type':'text/csv; charset=utf-8'}),
    blob:async()=>{controller.abort();return new Blob(['fixture']);},
  }));
  assert.equal(await readGroupCsvDownload('/fixture',controller.signal),null);
  mocked.mock.mockImplementation(async()=>new Response(expenseCsvHeader, {headers:{'Content-Type':'text/csv; charset=utf-8'}}));
  const blob=await readGroupCsvDownload('/fixture',new AbortController().signal);
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()),Buffer.from(expenseCsvHeader));
});

test('CSV download rejects partial HTTP, empty, invalid BOM/header, UTF-8 and incomplete final line',async t=>{
  const controller=new AbortController();
  const headers={'Content-Type':'text/csv; charset=utf-8'};
  const mocked=t.mock.method(globalThis,'fetch',async()=>new Response(expenseCsvHeader,{status:206,headers}));
  await assert.rejects(readGroupCsvDownload('/fixture',controller.signal),/não retornou o arquivo CSV/);
  for(const body of ['',expenseCsvHeader.slice(1),expenseCsvHeader+'incompleta',new Uint8Array([0xc3,0x28])]){
    mocked.mock.mockImplementation(async()=>new Response(body,{headers}));
    await assert.rejects(readGroupCsvDownload('/fixture',controller.signal),/arquivo CSV/);
  }
});
