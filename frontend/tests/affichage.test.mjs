import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {displayKey,readDisplay,saveDisplay,paintDisplay} from '../src/affichage.js';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const storage=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
}});
const initial={size:'normal',font:'original'};
const large={size:'xl',font:'serif'};
test('Séparer les comptes et retrouver le choix après reconnexion',async()=>{
  const user=id=>({principal:'fictif',account:{id}});
  const a=await displayKey(user(1n)), b=await displayKey(user(2n));
  assert.notEqual(a,b);
  assert.equal(await displayKey(null),null);
  assert.equal(saveDisplay(a,large),true);
  assert.deepEqual(readDisplay(await displayKey(user(1n))),large);
  assert.deepEqual(readDisplay(b),initial);
  assert.deepEqual(readDisplay(null),initial);
  assert.equal(saveDisplay(a,initial),true);
  assert.equal(storage.has(a),false);
});
test('Isoler les identités sans numéro de compte',async()=>{
  const k=await displayKey({principal:'exemple'});
  assert.ok(k&&!k.includes('exemple'));
  assert.notEqual(k,await displayKey({principal:'autre'}));
});
test('Ignorer les données invalides et les styles non autorisés',()=>{
  storage.set('invalid','{');
  assert.deepEqual(readDisplay('invalid'),initial);
  for(const font of ['constructor','url(test)',null,['serif']]){
    assert.equal(saveDisplay('invalid',{size:'large',font}),false);
  }
  const node={dataset:{}};
  paintDisplay(node,large);
  assert.deepEqual(node.dataset,{textSize:'xl',textFont:'serif'});
});
test('Ne pas annoncer un enregistrement si le stockage est bloqué',()=>{
  Object.defineProperty(globalThis,'localStorage',{get(){throw Error('bloqué')}});
  assert.equal(saveDisplay('a',large),false);
  assert.deepEqual(readDisplay('a'),initial);
});
