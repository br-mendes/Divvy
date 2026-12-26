import test from 'node:test';
import assert from 'node:assert/strict';
import {profileNameDraft,profileNameExitMode,PROFILE_NAME_LIMIT,profileNameReceipt,profileSignInMethods,profileVisibleName,validProfileVisibleRow} from '../lib/profileSettingsView.ts';

test('name guidance separates spaces-only changes from a saveable Unicode draft',()=>{
  assert.deepEqual(profileNameDraft('  João  ','João'),{value:'João',length:4,error:null,changed:false,hasDraft:true});
  assert.equal(profileNameDraft('𝔘'.repeat(PROFILE_NAME_LIMIT),'').error,null);
  assert.match(profileNameDraft('𝔘'.repeat(PROFILE_NAME_LIMIT+1),'').error,/120/);
  assert.match(profileNameDraft('a\u202Eb','').error,/formatação/);
  assert.match(profileNameDraft('\u200d','').error,/visíveis/);
  assert.match(profileNameDraft('   ','').error,/Informe um nome/);
  assert.equal(profileNameDraft('João do Carmo','').changed,true);
});
test('an uncertain profile write is confirmed only by the same account and attempted name',()=>{
  assert.equal(profileNameReceipt({id:'other',displayname:'Joana'},'self','Joana'),'invalid');
  assert.equal(profileNameReceipt({id:'self',displayname:'Outro'},'self','Joana'),'different');
  assert.equal(profileNameReceipt({id:'self',displayname:'Joana'},'self','Joana'),'confirmed');
  assert.equal(profileNameReceipt(null,'self','Joana'),'different');
  assert.equal(profileNameReceipt({id:'self'},'self','Joana'),'invalid');
});
test('sign-in hints only name known providers and prefer linked identity data',()=>{
  assert.deepEqual(profileSignInMethods({identities:[{provider:'google'},{provider:'google'},{provider:'email'},{provider:'internal-id'}]}),['Google','E-mail']);
  assert.deepEqual(profileSignInMethods({identities:[],app_metadata:{provider:'google'}}),[]);
  assert.deepEqual(profileSignInMethods({app_metadata:{provider:'google',providers:['email',42]}}),['Google','E-mail']);
  assert.deepEqual(profileSignInMethods({user_metadata:{provider:'google'}}),[]);
});

test('visible name reconciliation adopts the current profile fallback without keeping a stale baseline',()=>{
  assert.equal(profileVisibleName({displayname:'  Nome exibido ',fullname:'Nome completo'},'Google'),'Nome exibido');
  assert.equal(profileVisibleName({displayname:'   ',fullname:' Nome completo '},'Google'),'Nome completo');
  assert.equal(profileVisibleName({displayname:null,fullname:null},' Google '),'Google');
  assert.equal(profileVisibleName(null,undefined),'');
  assert.equal(profileVisibleName({displayname:40,fullname:null},{}),'');
});

test('profile navigation distinguishes drafts, active work and a write without confirmation',()=>{
  const changed=profileNameDraft('Ana Nova','Ana Atual');
  const unchanged=profileNameDraft('Ana Atual','Ana Atual');
  assert.equal(profileNameExitMode(unchanged,false,false,false),'clear');
  assert.equal(profileNameExitMode(profileNameDraft('  Ana Atual  ','Ana Atual'),false,false,false),'clear');
  assert.equal(profileNameExitMode(changed,false,false,false),'draft');
  assert.equal(profileNameExitMode(changed,true,false,true),'working');
  assert.equal(profileNameExitMode(changed,false,true,true),'working');
  assert.equal(profileNameExitMode(changed,false,false,true),'unconfirmed');
});

test('profile SDK rows must belong to the exact account and have the selected shape',()=>{
  const own={id:'self',displayname:null,fullname:'Joana'};
  assert.equal(validProfileVisibleRow(own,'self'),true);
  assert.equal(validProfileVisibleRow(null,'self'),true);
  assert.equal(validProfileVisibleRow({...own,avatarurl:null},'self',true),true);
  for (const row of [undefined,[],{}, {id:'other',displayname:'Joana',fullname:'Joana'}, {id:'self',displayname:'Joana'}, {...own,fullname:4}, {...own,displayname:{}}, {...own,id:null}]) {
    assert.equal(validProfileVisibleRow(row,'self'),false);
  }
  assert.equal(validProfileVisibleRow(own,'self',true),false);
  assert.equal(validProfileVisibleRow({...own,avatarurl:2},'self',true),false);
});
