import assert from 'node:assert/strict';
import test from 'node:test';
import { addMatchingRecurringParticipants,eligibleSelectedParticipants,participantLimit} from '../lib/recurringParticipants.ts';
test('mantém somente participantes atuais, únicos e até o limite já adotado',()=>{
 assert.deepEqual(eligibleSelectedParticipants(['b','a','a'],new Set(['former','a'])),['a']);
 const many = Array.from({length:participantLimit+3},(_,i)=>String(i));
 assert.equal(eligibleSelectedParticipants(many,new Set(many)).length,participantLimit);
 assert.deepEqual(eligibleSelectedParticipants(many,new Set()),[]);
});

test('adiciona resultados da busca preservando seleções ocultas e o limite de 100',()=>{
 const eligible=Array.from({length:103},(_,i)=>String(i));
 const previous=new Set([...eligible.slice(0,99),'unrelated']);
 const next=addMatchingRecurringParticipants(eligible,previous,new Set(['100','102','not-member']));
 assert.equal(next.size,100);
 assert.equal(next.has('0'),true);
 assert.equal(next.has('100'),true);
 assert.equal(next.has('102'),false);
 assert.equal(next.has('unrelated'),false);
 assert.equal(previous.has('100'),false);
});
