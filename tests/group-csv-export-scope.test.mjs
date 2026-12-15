import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {groupCsvExportRange}=await import('../lib/groupCsvExportScope.ts');
const {readGroupCsvDownload}=await import('../lib/groupCsvDownload.ts');
hook.deregister();

test('export scope is independent of other filters and custom dates do not change the screen period',()=>{
  const screen=new URLSearchParams('tab=expenses&from=2026-12-01&to=2026-12-31&payer=private');
  const custom={from:'2026-12-06',to:'2026-12-07'};
  assert.equal(groupCsvExportRange('screen',screen,custom).params.toString(),'from=2026-12-01&to=2026-12-31');
  assert.equal(groupCsvExportRange('all',screen,custom).params.toString(),'');
  assert.equal(groupCsvExportRange('custom',screen,custom).params.toString(),'from=2026-12-06&to=2026-12-07');
  assert.equal(screen.get('from'),'2026-12-01');
});
test('missing, invalid, reversed, and ambiguous dates do not fall back to full export',()=>{
  const params=new URLSearchParams('from=2026-12-01&from=2026-12-03');
  for(const custom of [{from:'',to:'2026-12-07'},{from:'2026-02-30',to:'2026-12-07'},{from:'2026-12-08',to:'2026-12-07'}])
    assert.equal(groupCsvExportRange('custom',params,custom).period,null);
  assert.equal(groupCsvExportRange('screen',params,{from:'',to:''}).period,null);
});
test('over-limit and expired-session responses expose a specific recovery action',async t=>{
  const status=[413,401];
  t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:status.shift()}));
  for(const kind of ['limit','auth']) await assert.rejects(readGroupCsvDownload('/fixture',new AbortController().signal),{kind});
});
