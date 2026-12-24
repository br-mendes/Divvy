import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { supportDraft, supportTopics } from '../app/support/accountHelp.ts';

test('prepares topic-specific drafts for the official support address without collecting sensitive data', () => {
  assert.equal(supportTopics.length, 3);
  for (const topic of supportTopics) {
    const draft = new URL(supportDraft(topic.id));
    assert.equal(draft.protocol, 'mailto:');
    assert.equal(draft.pathname, 'suporte@divvyapp.online');
    assert.equal(draft.searchParams.get('subject'), topic.subject);
    assert.deepEqual([...draft.searchParams.keys()], ['subject', 'body']);
    const body = draft.searchParams.get('body');
    assert.match(body, /Etapa em que ocorreu o problema/);
    assert.match(body, /Não inclua senhas, códigos, links de recuperação/);
    assert.doesNotMatch(body, /https?:|@/);
  }
  assert.equal(supportDraft('unexpected'), 'mailto:suporte@divvyapp.online');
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


test('public support, terms and privacy use only the confirmed inbound addresses', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const support = read('app/support/page.tsx');
  const terms = read('app/terms/page.tsx');
  const privacy = read('app/privacy/page.tsx');
  const emailAddresses = text => [...new Set(text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [])];
  assert.deepEqual(emailAddresses(support), ['suporte@divvyapp.online']);
  assert.deepEqual(emailAddresses(terms), ['suporte@divvyapp.online']);
  assert.deepEqual(emailAddresses(privacy), ['contato@divvyapp.online']);
  assert.match(support, /href="mailto:suporte@divvyapp\.online">suporte@divvyapp\.online</);
  assert.match(terms, /uso não autorizado, notifique imediatamente suporte@divvyapp\.online/);
  assert.match(terms, /href="mailto:suporte@divvyapp\.online"/);
  assert.match(privacy, /Para exercer direitos, contate contato@divvyapp\.online/);
  assert.match(privacy, /Email: contato@divvyapp\.online/);
  assert.match(privacy, /Responsável pela Privacidade: contato@divvyapp\.online/);
});
