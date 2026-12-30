import test from 'node:test';
import assert from 'node:assert/strict';
import {checkAccess} from '../src/rattachement.js';

const fresh = {toText:() => 'nouvelle'};
const old = {toText:() => 'ancienne'};
const pending = {base:'ancien-coffre',expected:'2',receipt:'2'};
const account = {id:2n,version:2n,keys:[fresh],recoveryReady:false};
const member = {active:true, agency:9n, name:'Agence Essai', agencyState:{active:null}, role:{sales:null}};
function check({attempt=pending, changes={}, principal='nouvelle', access={sponsored:9n}, list=[member]}={}) {
  return checkAccess(attempt,{...account,...changes},principal,access,list);
}

test('Rattachement sur le compte attendu, la nouvelle clé est seule et le rôle est lisible',()=>{
  assert.deepEqual(check(), {status:'relink', id:'2', agency:9n, name:'Agence Essai', role:'sales'});
  assert.equal(check({attempt:{base:'coffre',expected:'2'}}).status,'relink', 'réponse perdue, relecture par la même clé');
  assert.equal(check({list:[{...member,agencyState:{suspended:null}}]}).status,'relink');
});
test('Une invitation ou un appareil ajouté ne justifie jamais le remplacement',()=>{
  assert.equal(check({changes:{version:1n}}).status,'invitation');
  assert.equal(check({changes:{keys:[fresh,old]}}).status,'device');
  assert.equal(check({attempt:{...pending,expected:'3'}}).status,'mismatch');
});
test('Le reçu, la clé, le compte et les droits doivent concorder',()=>{
  for (const input of [
    {attempt:{...pending,receipt:'3'}}, {principal:'ancienne'}, {changes:{keys:[]}},
    {changes:{version:0n}}, {changes:{recoveryReady:true}}, {list:[]},
    {list:[{...member,active:false}]}, {list:[{...member,role:{chief:null}}]},
    {list:[{...member,agencyState:{closed:null}}]}, {access:{sponsored:7n}}, {access:{independent:null}}
  ]) assert.equal(check(input).status,'inconsistent');
});
test('Sur un navigateur vierge, une invitation est possible après lecture avec la clé émise',()=>{
  const attempt = {base:null, expected:'', receipt:'2'};
  assert.deepEqual(check({attempt,changes:{version:1n},list:[]}), {status:'first',id:'2'});
  assert.equal(check({attempt,principal:'ancienne'}).status,'inconsistent');
  assert.equal(check({attempt:{...attempt,receipt:'5'}}).status,'inconsistent');
});
