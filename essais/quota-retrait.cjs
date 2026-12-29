'use strict';
// Agence et identités fictives. Aucun service distant.
// node quota-retrait.cjs [--pocketic] [--avant] [--wasm=chemin]
const path=require('node:path'), assert=require('node:assert/strict');
const fs=require('node:fs'), crypto=require('node:crypto');
const {Principal}=require('@icp-sdk/core/principal'), {IDL}=require('@icp-sdk/core/candid');
const picMode=process.argv.includes('--pocketic');
const before=process.argv.includes('--avant');
const {PocketIc,PocketIcServer}=picMode?require('@dfinity/pic'):require('./wasm-local.cjs');
const folder=path.resolve(__dirname,'../backend/Entreprise/build');
const wasm=process.argv.find(x=>x.startsWith('--wasm='))?.slice(7)||path.join(folder,before?'../../ref/Entreprise-v3.1.wasm':'Entreprise.wasm');
const {idlFactory}=require(path.join(folder,'Entreprise.idl.cjs'));
const P=n=>Principal.selfAuthenticating(new Uint8Array(32).fill(n));
const admin=P(2), owner=P(1), t0=Date.parse('2027-01-01T00:00:00Z'),day=86400000;
const ok=r=>{assert.ok(r&&'ok' in r, 'Échec de la préparation '+Object.keys(r?.err||{}));return r.ok};
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];
let checks=0;
const test=(label,value,expected)=>{assert.equal(value,expected,label);console.log('OK',++checks,label,'→',String(value))};
(async()=>{
 console.log(picMode?'PocketIC local':'Node + Wasm, API IC simulées',before?'v3.1 initiale, écart attendu':'v3.1 R1');
 console.log('Entreprise.wasm SHA-256',crypto.createHash('sha256').update(fs.readFileSync(wasm)).digest('hex'));
 const server=await PocketIcServer.start(); let pic;
 try{
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  const id=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});
  await pic.installCode({sender:owner,canisterId:id,wasm,arg:IDL.encode([IDL.Principal],[admin])});
  function actor(p){const a=pic.createActor({canisterId:id,idlFactory});a.setPrincipal(p);return a}
  const e=actor(admin);
  async function person(n){const key=P(n),a=actor(key),account=ok(await a.register());ok(await a.setRecovery(P(n+1)));return {key,account,a}}
  const x=await person(10),s=await person(12),f=await person(14),y=await person(16);
  const ag=ok(await e.registerAgency({name:'Alpha',country:'CM',city:'Douala',reference:'R-A',key:'A',validUntil:BigInt(t0+200*day)*1000000n}));
  const version=async()=>ok(await e.agency(ag)).version;
  const permitted=async person=>ok(await e.decide(ag,person.key,{readOffers:null})).allowed;
  ok(await e.activate(ag,await version()));
  ok(await x.a.acceptChief(ok(await e.proposeChief(ag,x.account,'n-a'))));
  for(const u of [s,f,y])ok(await x.a.setMember(ag,u.account,{sales:null},0n));
  ok(await e.setWriteLimit(1n));await pic.advanceTime(day);await pic.tick();
  test('Première écriture de la journée',code(await x.a.updateProfile(ag,await version(),'essai','a')),'ok');
  test('Quota atteint pour les écritures ordinaires',code(await x.a.updateProfile(ag,await version(),'essai','b')),'limit');
  test('Droit de lecture avant retrait',await permitted(s),true);
  const r=await x.a.revokeMember(ag,s.account,1n);
  test('revokeMember en agence active, quota atteint',code(r),before?'limit':'ok');
  test('Droit de lecture après la tentative',await permitted(s),before);
  test('restrictMember, quota atteint',code(await x.a.restrictMember(ag,f.account,1n)),'ok');
  test('Droit de lecture après restrictMember',await permitted(f),false);
  test('Aucun rétablissement hors quota',code(await x.a.restoreMember(ag,f.account,2n)),'limit');
  if(before){
   console.log('Écart reproduit. Le retrait ordinaire échoue et le membre garde son droit.');
   return
  }
  test('Retrait réservé à la direction',code(await y.a.revokeMember(ag,s.account,2n)),'forbidden');
  test('Un ancien numéro de version reste refusé',code(await x.a.revokeMember(ag,y.account,0n)),'stale');
  ok(await e.setHold(ag,true,await version()));
  test('revokeMember reste fermé sous suspension',code(await x.a.revokeMember(ag,y.account,1n)),'suspended');
  test('restrictMember reste permis sous suspension',code(await x.a.restrictMember(ag,y.account,1n)),'ok');
  ok(await e.setHold(ag,false,await version()));
  test('Aucun retour automatique après suspension',await permitted(y),false);
  await pic.advanceTime(day);await pic.tick();
  test('Rétablissement explicite le lendemain',code(await x.a.restoreMember(ag,s.account,2n)),'ok');
  test('Le rétablissement consomme bien le quota',code(await x.a.restoreMember(ag,f.account,2n)),'limit');
  await pic.advanceTime(day);await pic.tick();
  test('Retrait avant consommation du quota',code(await x.a.revokeMember(ag,s.account,3n)),'ok');
  test('Le retrait ne consomme aucune place',code(await x.a.updateProfile(ag,await version(),'essai','c')),'ok');
  console.log(checks,'contrôles réussis, données fictives.')
 }finally{if(pic)await pic.tearDown();await server.stop()}
})().catch(e=>{console.error(e);process.exitCode=1});
