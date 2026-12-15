import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

const moduleUrl = (text) => 'data:text/javascript,' + encodeURIComponent(text);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'next/server') return next('next/server.js', context);
    if (specifier === '@/app/api/_utils/supabase') {
      return next(moduleUrl('export const requireUser = async () => ({supabase: globalThis.categoryFixture, user: {id: "synthetic"}})'), context);
    }
    if (specifier === '@/app/api/_utils/divvy') {
      return next(moduleUrl('export const requireMemberOrCreator = async () => ({ok:true}); export const tryQuery = async query => ({ok: !(await query()).error}); export const slugify = x => x'), context);
    }
    return next(specifier, context);
  },
});
const { DELETE } = await import('../app/api/groups/[divvyId]/categories/[categoryId]/route.ts');
hooks.deregister();

for (const [name, result, status] of [
  ['confirmada', {data:{id:'category'},error:null}, 200],
  ['inexistente ou não excluída pelo banco', {data:null,error:null}, 404],
  ['erro do banco', {data:null,error:{message:'erro simulado'}}, 500],
]) {
  test('exclusão de categoria: ' + name, async () => {
    const calls = [];
    globalThis.categoryFixture = {
      from(table) {
        const query = {};
        for (const method of ['select', 'limit', 'delete', 'eq']) {
          query[method] = (...args) => { calls.push([method,...args]); return query; };
        }
        assert.equal(table,'expense_categories');
        query.then = resolve => resolve({data:[], error:null});
        query.maybeSingle = async () => result;
        return query;
      },
    };
    try {
      const response = await DELETE(new Request('https://example.test', {method:'DELETE'}),
        {params:Promise.resolve({divvyId:'group',categoryId:'category'})});
      assert.equal(response.status,status);
      assert.equal((await response.json()).ok, status === 200);
      assert.deepEqual(calls.slice(2), [
        ['delete'], ['eq','divvy_id','group'], ['eq','id','category'], ['select','id'],
      ]);
    } finally {
      delete globalThis.categoryFixture;
    }
  });
}
