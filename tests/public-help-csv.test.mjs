import assert from 'node:assert/strict';
import test from 'node:test';
import { matchingFaqs } from '../lib/faqSearch.ts';
import { expenseCsvPeriodLabel, exportPeriod } from '../lib/expenseCsv.ts';
const faq=[
  {name:'Conta & Segurança',faqs:[{q:'Sessão',a:'Como voltar a entrar'},{q:'E-mail',a:'Não editável'}]},
  {name:'Acertos',faqs:[{q:'Pix',a:'O Divvy não transfere valores'}]},
];
test('FAQ folds accents, searches answer/category, and preserves the original accordion IDs',()=>{
  assert.deepEqual(matchingFaqs(faq,'seguranca entrar').flatMap(x=>x.faqs.map(f=>f.id)),['0-0']);
  assert.deepEqual(matchingFaqs(faq,'NAO TRANSFERE').flatMap(x=>x.faqs.map(f=>f.id)),['1-0']);
  assert.equal(matchingFaqs(faq,'duvida inexistente').length,0);
  assert.equal(matchingFaqs(faq,' ').reduce((n,x)=>n+x.faqs.length,0),3);
});
test('export labels match sent bounds, including all dates, open bounds and invalid input',()=>{
  const text=q=>expenseCsvPeriodLabel(exportPeriod(new URLSearchParams(q)));
  assert.equal(text('from=2024-02-29&to=2024-03-01'),'29/02/2024 a 01/03/2024');
  assert.equal(text('from=2024-02-29'),'Desde 29/02/2024');
  assert.equal(text('to=2024-02-29'),'Até 29/02/2024');
  assert.equal(text(''),'Todas as datas');
  assert.equal(text('from=2026-02-29'),'Período inválido');
  assert.equal(text('from=2026-02-28&from=2026-02-28'),'Período inválido');
});
