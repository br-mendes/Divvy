import assert from 'node:assert/strict';
import test from 'node:test';
import { copyInviteLink } from '../lib/inviteClipboard.ts';

test('não anuncia cópia antes da confirmação do navegador', async () => {
  let done = false;
  let release;
  const link = 'https://example.test/convite-ficticio';
  const result = copyInviteLink(link, {writeText(value) {
    assert.equal(value, link);
    return new Promise(resolve => { release = resolve; });
  }}).then(ok => { done = true; return ok; });
  await Promise.resolve();
  assert.equal(done,false);
  release();
  assert.equal(await result,true);
});

test('sem permissão, sem suporte ou sem link nunca retorna sucesso', async () => {
  const link = 'https://example.test/convite-ficticio';
  assert.equal(await copyInviteLink(link),false);
  assert.equal(await copyInviteLink(link,{writeText:async()=>{throw new Error('mock denial');}}),false);
  assert.equal(await copyInviteLink('',{writeText:()=>assert.fail('não deve copiar sem link')}),false);
});
