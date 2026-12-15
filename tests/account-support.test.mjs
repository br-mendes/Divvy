import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { supportDraft, supportTopics } from '../app/support/accountHelp.ts';

test('prepares topic-specific drafts for the existing support address without collecting sensitive data', () => {
  assert.equal(supportTopics.length, 3);
  for (const topic of supportTopics) {
    const draft = new URL(supportDraft(topic.id));
    assert.equal(draft.protocol, 'mailto:');
    assert.equal(draft.pathname, 'support@divvy.app');
    assert.equal(draft.searchParams.get('subject'), topic.subject);
    assert.deepEqual([...draft.searchParams.keys()], ['subject', 'body']);
    const body = draft.searchParams.get('body');
    assert.match(body, /Etapa em que ocorreu o problema/);
    assert.match(body, /Não inclua senhas, códigos, links de recuperação/);
    assert.doesNotMatch(body, /https?:|@/);
  }
  assert.equal(supportDraft('unexpected'), 'mailto:support@divvy.app');
});

test('recovery routes remain separate and Google guidance does not vouch for every Supabase hostname', () => {
  const page = readFileSync(new URL('../app/support/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /href="\/auth\/reset"/);
  assert.match(page, /href="\/auth\/login"/);
  assert.match(page, /accounts\.google\.com/);
  assert.match(page, /supabase\.co.*não basta para provar/);
  assert.match(page, /sem enviar uma mensagem automaticamente/);
  assert.doesNotMatch(page, /<form\b|\bfetch\(/);
});
