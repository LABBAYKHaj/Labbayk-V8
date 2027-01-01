import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {IDL} from '@icp-sdk/core/candid';
import {targets} from '../cibles.mjs';
import {compile} from '../compiler.mjs';
import {allowed,lifetime,methods,unpackCommerce,mutations,adminCalls} from '../droits.js';

const candidate=targets('4980','rrkah-fqaaa-aaaaa-aaaaq-cai','ryjl3-tyaaa-aaaaa-aaaba-cai');
test('Limiter les deux cibles à la boucle locale et interdire une confusion d’acteurs',()=>{
  const {registry:r,commerce:c}=candidate;
  for(const p of ['https://icp-api.io',443,65536,'4980/','4980?src=1','+4433','4888.0'])
    assert.throws(()=>targets(p,r,c));
  assert.throws(()=>targets(4000,r,c,4000));
  assert.throws(()=>targets(4980,r,r));
  for(const id of ['aaaaa-aa','2vxsx-fae','',null,'0'])assert.throws(()=>targets(4980,r,id));
});
test('Contrat du lot 2, noms et sens des 46 appels',()=>{
  const {idlFactory}=createRequire(import.meta.url)('../../../backend/Commerce/build/Commerce.idl.cjs');
  const service=new Map(idlFactory({IDL})._fields);
  assert.equal(service.size,46);
  assert.deepEqual(new Set(service.keys()),methods);
  for(const k of mutations)assert(!service.get(k).annotations.includes('query'));
  assert(adminCalls.has('claimReservation'));
  assert.equal(unpackCommerce('myReservation',{ok:0n}),0n);
  assert.throws(()=>unpackCommerce('markSold',{err:{full:null}}),{code:'full'});
  assert.throws(()=>unpackCommerce('proof',{}),{code:'unavailable'});
});
test('Les permissions effectives priment sur le rôle et le statut actif',()=>{
  const a={agency:1n};
  const chief={...a,active:true,role:{chief:null},agencyState:{active:null},permissions:[{sell:null},{safety:null}]};
  assert(allowed(a,'sell',[chief]));
  assert(!allowed(a,'sell',[{...chief,permissions:[]}]));
  assert(!allowed({agency:2n},'sell',[chief]));
  const disabled={...chief,agencyState:{suspended:null}};
  assert(!allowed(a,'sell',[disabled]));
  assert(allowed(a,'safety',[disabled]));
  assert(!allowed({provider:2n},'sell',[],{account:1n,active:true}));
});
test('Échéance de hello bornée à 60 secondes, identité concordante et réponses tardives écartées',()=>{
  const info={validUntil:90000000000n,account:[1n],admin:false};
  assert.equal(lifetime(info,1n,false,0,55000),60000);
  assert.throws(()=>lifetime(info,1n,false,0,60000),{code:'registry'});
  assert.throws(()=>lifetime(info,2n,false,0,55000),{code:'locked'});
  assert.throws(()=>lifetime(info,1n,true,0,55000),{code:'locked'});
  assert.equal(lifetime({...info,validUntil:55555000000n},1n,false,0,55000),55555);
});
test('Paquet de passerelle et banc V8 disjoints, scripts et styles scellés',async()=>{
  for(const offline of [true,false]){
    const html=await compile(candidate,{offline});
    const policy=html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
    assert.equal(policy.match(/connect-src ([^;]+)/)[1],offline?"'none'":candidate.gateway);
    assert.equal(html.includes('localCall19'),offline);
    for(const tag of ['style','script']){
      const contents=html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
      const hash=createHash('sha256').update(contents).digest('base64');
      assert(policy.includes(tag+"-src 'sha256-"+hash+"'"));
    }
    assert(!html.includes('Labbayk Travel'));
  }
  await assert.rejects(compile({...candidate,gateway:'http://exemple.invalid:4980'}));
});
