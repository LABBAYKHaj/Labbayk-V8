import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Principal} from '@icp-sdk/core/principal';
import {IDL} from '@icp-sdk/core/candid';
import {idlFactory} from '../src/registry.cjs';
import {idlFactory as reference} from '../reference/Entreprise.idl.cjs';
import {checkConfig} from '../configuration.mjs';
import {reads,writes,checkRequest,checkContract,paired,unpack,testNumber} from '../src/policy.js';
import {parseSettings} from '../src/settings.js';

const config=JSON.parse(readFileSync('cibles.json','utf8'));
const targets=['REGISTRE','TEMOIN','INTERFACE'].map(n=>'LBK8-ESSAI-'+n);
const arbitrary=Object.fromEntries(targets.map((x,i)=>[x,Principal.fromUint8Array(Uint8Array.from([254,0,0,0,1,0,0,i,1,1])).toText()]));
const sample={...arbitrary,autorisation1C:true};
const html=readFileSync('dist/index.html','utf8');
test('livraison verrouillée y compris si des identifiants seuls sont renseignés',()=>{
  assert.equal(checkConfig(config),null);assert.equal(checkConfig({...arbitrary,autorisation1C:false}),null);
  assert.ok(html.includes("connect-src 'none'"));assert.throws(()=>checkConfig({...config,autorisation1C:true}));
});
test('canisters différents et valides, autres portails exclus',()=>{
  for(const v of ['',sample[targets[1]],'aaaaa-aa','2vxsx-fae','incorrect','ieu7j-naaaa-aaaaj-qstdq-cai','rcwwx-fqaaa-aaaao-qqqyq-cai'])
    assert.throws(()=>checkConfig({...sample,[targets[0]]:v}));
  assert.throws(()=>checkConfig({...sample,extra:'test'}));
});
test('origine propre et unique en HTTPS',()=>{
  const d=checkConfig(sample);
  assert.ok(paired(d,new URL(d.origin)));assert.ok(!paired(null,new URL(d.origin)));
  assert.ok(!paired(d,new URL('http://'+new URL(d.origin).hostname)));
  assert.ok(!paired(d,new URL(d.origin+'.invalid')));
});
test('script et styles inclus, empreintes CSP intactes',()=>{
  for(const type of ['script','style']){
    const code=html.split('<'+type+'>')[1].split('</'+type+'>')[0];
    assert.ok(html.includes("'sha256-"+createHash('sha256').update(code).digest('base64')+"'"));
  }
  assert.ok(!html.includes("'unsafe-inline'"));assert.ok(!html.includes("'unsafe-eval'"));
});
test('aucune passerelle, aucun profil fictif ni ancien canister dans le fichier HTML',()=>{
  for(const s of ['/api/','localhost:','127.0.0.1:','LABBAYK2','Téléphone A','Agence Alpha','selectDevice','/rpc','restoreAccounts','setService','proposeAdmin','/lab/'])
    assert.equal(html.includes(s),false,s);
  for(const id of readFileSync('configuration.mjs','utf8').match(/[a-z0-9-]{23}-cai/g))assert.equal(html.includes(id),false);
});
test('seules les 27 signatures retenues figurent dans le client Candid',()=>{
  const a=new Map(idlFactory({IDL})._fields),b=new Map(reference({IDL})._fields);
  assert.deepEqual([...a.keys()].sort(),[...reads,...writes].sort());
  for(const [key,f] of a){
    assert.equal(f.display(),b.get(key).display());
    assert.equal(f.annotations.includes('query'),reads.includes(key));
  }
});
test('un contrat inattendu, une réponse de refus ou des réglages incomplets bloquent la suite',()=>{
  const ok={service:'entreprise',contract:3n,schema:1n};
  checkContract(ok);for(const x of [{contract:2n},{schema:2n},{service:'autre'}])assert.throws(()=>checkContract({...ok,...x}));
  assert.throws(()=>parseSettings([]));assert.throws(()=>unpack({err:{forbidden:null}}));assert.equal(unpack({ok:0n}),0n);
});
test('visiteur, clé appareil et appels hors périmètre',()=>{
  checkRequest('publicAgencies',[],false,'',false);
  for(const m of writes)assert.throws(()=>checkRequest(m,[],true,'',false));
  for(const m of ['register','inviteMember','issueRelink','confirmPhone','setSetting','acceptChief','declineChief','revokeMember','restrictMember','restoreMember','acceptAdmin'])assert.throws(()=>checkRequest(m,[],true,'test',false));
  for(const m of ['revokeMember','restrictMember','restoreMember','acceptAdmin']){
    assert.throws(()=>checkRequest(m,[],true,'2vxsx-fae',true));
    assert.throws(()=>checkRequest(m,[],true,'test','true'));
  }
  for(const m of ['install_code','restoreBegin','setService','update_settings','phoneSignIn','read_state'])assert.throws(()=>checkRequest(m,[],true,'test',true));
  assert.throws(()=>checkRequest('myAdmin',[],false,'',false));
  assert.throws(()=>checkRequest('setSetting',['phone.autoVerify',1n],true,'test',true));
});
test('numéros réservés aux exemples de cet essai',()=>{
  assert.ok(testNumber('+23600000123'));assert.ok(testNumber('+237000000123'));
  for(const x of ['','+236000123','123','+2370000001234','+99999999999']){
    assert.ok(!testNumber(x));assert.throws(()=>checkRequest('declarePhone',[x],true,'test',false));
    assert.throws(()=>checkRequest('confirmPhone',[1n,1n,x],true,'test',true));
  }
});
