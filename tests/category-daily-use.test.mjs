import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const hook = registerHooks({ resolve(s,c,n) { return s.startsWith('./') && !s.endsWith('.ts') ? n(s+'.ts',c) : n(s,c); } });
const { categoryPresetColors, categoryRevealFilters, createdCategoryId, hiddenCategoryResults } = await import('../lib/categoryDailyUse.ts');
hook.deregister();

test('indica a quantidade e a situação dos resultados ocultos sem alterar a busca', () => {
  assert.deepEqual(hiddenCategoryResults('active', 1, 2), { count: 2, visibility: 'archived' });
  assert.deepEqual(hiddenCategoryResults('archived', 1, 2), { count: 1, visibility: 'active' });
  assert.equal(hiddenCategoryResults('all', 1, 2), null);
  assert.equal(hiddenCategoryResults('archived', 0, 2), null);
});

test('revela a categoria criada e mantém filtros que já permitem vê-la', () => {
  assert.deepEqual(categoryRevealFilters('Alimentação', 'alimentacao', 'all'), { query: 'alimentacao', visibility: 'all' });
  assert.deepEqual(categoryRevealFilters('Alimentação', 'pedágio', 'archived'), { query: '', visibility: 'active' });
});

test('só usa o id retornado se a categoria criada for confirmada no grupo atual', () => {
  const category = { id: 'new-id', divvyid: 'g', name: 'Mercado', isarchived: false };
  assert.equal(createdCategoryId({ category }, 'G', 'Mercado'), 'new-id');
  const { divvyid, ...legacy } = category;
  assert.equal(createdCategoryId({ category: {...legacy, divvy_id: divvyid } }, 'g', 'Mercado'), 'new-id');
  assert.equal(createdCategoryId({ category }, 'other', 'Mercado'), null);
  assert.equal(createdCategoryId({ category }, 'g', 'Outra'), null);
  assert.equal(createdCategoryId({}, 'g', 'Mercado'), null);
});

test('as cores sugeridas são distintas, nomeadas e compatíveis com o seletor de cor', () => {
  assert.ok(categoryPresetColors.length >= 5);
  assert.equal(new Set(categoryPresetColors.map(x => x.hex)).size, categoryPresetColors.length);
  assert.ok(categoryPresetColors.every(x => /^#[0-9a-f]{6}$/.test(x.hex) && !!x.label));
});
