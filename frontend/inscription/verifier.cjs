'use strict';
// Vérification du registre d’essai. Tous les appelants et toutes les données sont fictifs.
// Les noms de méthodes du banc désignent des objets JavaScript temporaires en mémoire.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
globalThis.fetch = () => { throw Error('Test hors ligne'); };
const {IDL} = require('@icp-sdk/core/candid');
const {Principal} = require('@icp-sdk/core/principal');
function checked(file, hash) {
  const name = path.join(__dirname,file);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(name)).digest('hex'),hash);
  return name;
}
const {PocketIc: Local} = require(checked('wasm-local.cjs','5743ce61bf1ae41a56138b03a90f1eac422f9e5e1b50a9d98251e58c1cc99135'));
const {idlFactory} = require(checked('../reference/Entreprise.idl.cjs','543b06beac22e05a39e0e9fca8ee2886f4d8d50215c68f8fa50f6393db8899fb'));
const wasm = fs.readFileSync(checked('Entreprise-45B.wasm','0f924a146cd24167e4e08fb7162df06ac04a49d6645d52988aa8232027773ee3'));
const p = n => Principal.selfAuthenticating(new Uint8Array(32).fill(n));
const ok = x => {assert.ok(Object.hasOwn(x,'ok'), 'Succès attendu, réponse '+Object.keys(x.err ?? {}).join(',')); return x.ok};
const refused = (x,error) => assert.deepEqual(x,{err:{[error]:null}});
const key = 'signup.free';
const phone = '+23600000001';
let checks=0;
const pass = text => console.log('OK',String(++checks).padStart(2,'0'),text);
function fixture(){
  const lab = Local.create();
  const sender = p(1), admin = p(2);
  const canisterId = lab.createCanister({sender});
  lab.installCode({canisterId, sender, wasm, arg: IDL.encode([IDL.Principal],[admin])});
  const actor = n => {
    const a = lab.createActor({canisterId, idlFactory});
    a.setPrincipal(n ? p(n) : Principal.anonymous());
    return a;
  };
  const guest = actor(0), owner = actor(2);
  const row = async () => (await guest.settings()).find(s=>s.key===key);
  const check = async v => assert.equal((await row()).value,v);
  const count = async n => assert.equal(ok(await owner.exportAccounts(0n,1n)).total, n);
  return {lab, actor, guest, owner, row, check, count};
}
async function main(){
  console.log('Registre candidat 45B · Exécution directe du Wasm dans V8, API simulées en mémoire.');
  const {lab,actor,guest,owner,row,check,count} = fixture();
  const chief = actor(3), member = actor(5), other = actor(6);
  try {
    const settings = await guest.settings();
    assert.equal(settings.length,13);
    assert.equal(new Set(settings.map(s=>s.key)).size,13);
    assert.deepEqual(settings.find(s=>s.key==='signup.dailyMax'),
      {key:'signup.dailyMax',value:500n,default:500n,min:0n,max:20000n});
    assert.deepEqual(settings.find(s=>s.key==='phone.agencyConfirm'),
      {key:'phone.agencyConfirm',value:0n,default:0n,min:0n,max:1n});
    assert.deepEqual(await row(),{key,value:0n,default:0n,min:0n,max:1n});
    assert.equal(settings.find(s=>s.key==='signup.phone').value,1n);
    assert.equal(settings.find(s=>s.key==='phone.autoVerify').value,0n);
    await count(0n);
    pass('Avant tout changement, inscription libre fermée. Aucun compte.');
    refused(await chief.register(),'unavailable');
    refused(await other.declarePhone(phone),'unavailable');
    refused(await chief.myAccount(),'notFound');
    await count(0n);
    pass('Inscription directe et création par numéro refusées dès le départ.');
    refused(await guest.setSetting(key,1n),'unauthenticated');
    for(const n of [1,3,4,5,6]) refused(await actor(n).setSetting(key,1n),'forbidden');
    assert.equal(await owner.myAdmin(),true);
    await check(0n);
    pass('L’anonyme, le déployeur et les utilisateurs ne peuvent pas ouvrir les inscriptions.');
    const input = {name:'Agence fictive', city:'Ville essai',country:'CF',reference:'D45B',
      key:'ag45B',validUntil:BigInt(lab.getTime()+31536000000)*1000000n};
    refused(await other.registerAgency(input),'forbidden');
    const agency = ok(await owner.registerAgency(input));
    ok(await owner.activate(agency,1n));
    assert.deepEqual(await guest.publicAgency(agency),[]);
    await count(0n);
    pass('L’administrateur peut créer une fiche d’agence. Sans chef effectif, elle reste hors de la liste publique.');
    let id;
    try {
      assert.equal(ok(await owner.setSetting(key,1n)),1n);
      await check(1n);
      id = ok(await chief.register());
    } finally {
      assert.equal(ok(await owner.setSetting(key,0n)),0n);
      await check(0n);
    }
    await count(1n);
    const events = ok(await owner.exportEvents(0n,100n)).items;
    assert.deepEqual(events.slice(-3).map(e => [e.action,e.ref]),[['setting.signup.free',1n],['account.registered',id],['setting.signup.free',0n]]);
    pass('Ordre du journal vérifié. Ouverture, seul compte du chef, fermeture immédiate.');
    assert.deepEqual(await guest.settings(),settings);
    refused(await other.register(),'unavailable');
    refused(await other.declarePhone(phone),'unavailable');
    refused(await chief.setSetting(key,1n),'forbidden');
    await count(1n);
    pass('Après fermeture, les deux voies libres restent bloquées. Les autres réglages sont intacts.');
    assert.equal(ok(await chief.myAccount()).id,id);
    assert.equal(ok(await chief.register()),id);
    assert.equal(ok(await chief.declarePhone(phone)),id);
    await count(1n);
    pass('Le chef garde le même compte et peut déclarer un numéro fictif sans créer de doublon.');
    const nomination = ok(await owner.proposeChief(agency,id,'num45B'));
    refused(await chief.acceptChief(nomination),'recoveryRequired');
    ok(await chief.setRecovery(p(4)));
    assert.equal(ok(await chief.acceptChief(nomination)),true);
    assert.equal((await guest.publicAgency(agency))[0].id,agency);
    pass('Secours distinct requis. Après nomination, l’agence devient visible sans nouvelle ouverture.');
    const invitation = ok(await chief.inviteMember(agency,{sales:null}));
    refused(await member.register(),'unavailable');
    const invited = ok(await member.redeem(invitation.code));
    assert.notEqual(invited,id);
    assert.equal(ok(await member.myAccount()).id,invited);
    refused(await other.redeem(invitation.code),'notFound');
    await count(2n);
    await check(0n);
    pass('L’invitation donne accès une fois à un membre. L’inscription libre reste fermée.');
  } finally {lab.tearDown()}
  const alt = fixture();
  try {
    // Vérification isolée de la branche serveur. Aucun envoi ni service de messagerie.
    ok(await alt.owner.setVerifier(p(7),true));
    ok(await alt.owner.setSetting('phone.autoVerify',1n));
    refused(await alt.actor(7).phoneSignIn(phone,p(8)),'unavailable');
    await alt.count(0n);
    pass('Scénario fictif isolé. La création par numéro vérifié reste bloquée, même pour un vérificateur autorisé.');
  } finally {alt.lab.tearDown()}
  const interrupted = fixture();
  try {
    await interrupted.owner.setSetting(key,1n); // réponse supposée perdue
    await interrupted.check(1n);
    await interrupted.owner.setSetting(key,0n); // idem
    await interrupted.check(0n);
    refused(await interrupted.actor(3).register(),'unavailable');
    await interrupted.count(0n);
    pass('Réponses écartées. Relecture des réglages et fermeture explicite, sans renvoyer l’ouverture.');
  } finally {interrupted.lab.tearDown()}
  console.log(checks+' scénarios réussis. Aucun appel réseau, aucune installation sur ICP.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
