import assert from 'node:assert/strict';
import test from 'node:test';
import {eligibleSelectedParticipants,participantLimit} from '../lib/recurringParticipants.ts';
test('mantém somente participantes atuais, únicos e até o limite já adotado',()=>{
 assert.deepEqual(eligibleSelectedParticipants(['b','a','a'],new Set(['former','a'])),['a']);
 const many = Array.from({length:participantLimit+3},(_,i)=>String(i));
 assert.equal(eligibleSelectedParticipants(many,new Set(many)).length,participantLimit);
 assert.deepEqual(eligibleSelectedParticipants(many,new Set()),[]);
});
