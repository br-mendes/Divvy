import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const hooks = registerHooks({ resolve(specifier, ctx, next) {
  if (specifier === './recurrence' || specifier === './splits') {
    return next(fileURLToPath(new URL(specifier + '.ts', ctx.parentURL)), ctx);
  }
  return next(specifier, ctx);
} });
const { readRecurringListing } = await import('../lib/recurringListing.ts');
hooks.deregister();

const id = '00000000-0000-0000-0000-000000000001';
const today = '2026-12-14';
const row = {id, description:'Internet', category:'utilities', amount_cents:10050,
  participant_ids:[id], frequency:'monthly', every:1, next_on:today, active:true};
const payload = { today, truncated:false, schedules:[row] };

test('accepts an empty recurring history and complete rows, including a historical due date', () => {
  assert.deepEqual(readRecurringListing(payload),payload);
  assert.deepEqual(readRecurringListing({...payload,schedules:[]}), {...payload,schedules:[]});
  const historical = {...payload,schedules:[{...row,next_on:'2026-12-01'}]};
  assert.deepEqual(readRecurringListing(historical),historical);
});

test('invalid date or row fails atomically rather than rendering a partial list', () => {
  for (const invalid of [{...row,participant_ids:null},{...row,next_on:'2026-02-30'},
    {...row,active:'false'},{...row,frequency:'prototype'},{...row,amount_cents:0.5},null]) {
    assert.equal(readRecurringListing({...payload,schedules:[row,invalid]}),null);
  }
  assert.equal(readRecurringListing({...payload,today:'14/12/2026'}),null);
  assert.equal(readRecurringListing({...payload,truncated:'false'}),null);
  assert.equal(readRecurringListing(null),null);
});

test('recusa recorrência duplicada mesmo se o UUID estiver escrito em outra caixa', () => {
  const first = {...row,id:'aaaaaaaa-0000-0000-0000-000000000001'};
  assert.equal(readRecurringListing({...payload,schedules:[first,first]}),null);
  assert.equal(readRecurringListing({...payload,schedules:[first,{...first,id:first.id.toUpperCase()}]}),null);
  assert.ok(readRecurringListing({...payload,schedules:[first,{...first,id}]}));
});

test('recusa participante repetido para não estimar o rateio com a mesma pessoa duas vezes', () => {
  const participant = 'aaaaaaaa-0000-0000-0000-000000000001';
  assert.equal(readRecurringListing({...payload,schedules:[{...row,participant_ids:[participant,participant.toUpperCase()]}]}),null);
  assert.ok(readRecurringListing({...payload,schedules:[{...row,participant_ids:[participant,id]}]}));
});
