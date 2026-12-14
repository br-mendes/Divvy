import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { snapshot } from '../scripts/storage-snapshot.mjs';

test('Storage local verifica arquivos, pastas e a contagem esperada', async () => {
  const root = await mkdtemp(join(tmpdir(),'divvy-test-'));
  const api = {
    list: async (prefix,{offset}) => ({data:offset ? [] : prefix ?
      [{name:'vazio',id:'2'}] : [{name:'pasta',id:null},{name:'teste',id:'1'}]}),
    download: async name => ({data:new Blob([name==='teste'?'abc':''])}),
  };
  const storage = {listBuckets:async()=>({data:[{name:'teste'}]}),from:()=>api};
  try {
    process.env.DIVVY_KEY_FILE=join(root,'key');
    await writeFile(process.env.DIVVY_KEY_FILE,randomBytes(32),{mode:0o600});
    await snapshot(storage,join(root,'copy'),2);
    assert.deepEqual((await readdir(join(root,'copy'))).sort(),['0.dvy','1.dvy','manifest.dvy']);
    await assert.rejects(snapshot(storage,join(root,'incomplete'),3),/Incomplete inventory/);
    assert.ok(!(await readdir(join(root,'incomplete'))).includes('manifest.dvy'));
  } finally {
    await rm(root,{recursive:true,force:true});
  }
});
