'use strict';
// Banc de compatibilité isolé. Les instances, droits et données expirent avec le processus.
// node tests/wasm-check.cjs — utilise les seules copies du dossier de relecture.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {createRequire} = require('node:module');
globalThis.fetch = () => { throw Error('Aucun appel réseau autorisé'); };
const ui = [path.join(__dirname,'..'),path.join(__dirname,'../livraison')]
  .find(d=>fs.existsSync(path.join(d,'src','registry.cjs')));
assert.ok(ui,'Client src/registry.cjs absent. Reconstruire le client localement avant ce contrôle.');
const reg = ui;
const sdk = createRequire(path.join(ui,'package.json'));
const src = file=>import(pathToFileURL(path.join(ui,'src',file)).href);
const {IDL} = sdk('@icp-sdk/core/candid');
const {Principal} = sdk('@icp-sdk/core/principal');
const checked = (name,hash)=>{
  const file=path.join(reg,name);
  assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash,name);
  return file;
};
const {PocketIc: Local} = require(checked('inscription/wasm-local.cjs','5743ce61bf1ae41a56138b03a90f1eac422f9e5e1b50a9d98251e58c1cc99135'));
const enterprise = checked('reference/Entreprise.idl.cjs','543b06beac22e05a39e0e9fca8ee2886f4d8d50215c68f8fa50f6393db8899fb');
checked('reference/Entreprise.did','c8918cb9b5e03a21101d98eab799c3f6f786a6bbb9283ef686cf1d2672cd15fe');
const {idlFactory: original} = require(enterprise);
const wasm = fs.readFileSync(checked('inscription/Entreprise-45B.wasm','0f924a146cd24167e4e08fb7162df06ac04a49d6645d52988aa8232027773ee3'));
const {idlFactory: witnessIDL} = require(checked('reference/Temoin.idl.cjs','ddbffa66bcd6569b7866790acb4deb3343a775da7bc267d7814e9d12ec443a60'));
const witnessWasm = fs.readFileSync(checked('reference/Temoin-43.wasm','c0090dab610e07c67607343b75b7536cbfdb87237793f43ac40da3bd4f81a1d3'));
const P = n => Principal.selfAuthenticating(new Uint8Array(32).fill(n));
const uiOnly = path.join(ui,'src','registry.cjs');
const originalFields = new Map(original({IDL})._fields);
const referenceFields = new Map(original({IDL})._fields);
const served = new Set();
const simulatedCalls = new Set();
let calls = 0;
const form = fields => {
  const f = new FormData();
  for (const [k,v] of Object.entries(fields)) f.set(k,String(v));
  return f;
};
const format = (...xs) => xs.join(' ');

async function main() {
  const {publicMethods, reads, writes, checkRequest, checkContract, unpack} = await src('policy.js');
  const {parseSettings, settingsUI} = await src('settings.js');
  const {team} = await src('team.js');
  const all = [...reads, ...writes];
  const filtered = require(uiOnly).idlFactory;
  const methods = new Map(filtered({IDL})._fields);
  assert.equal(methods.size,27);
  assert.equal(reads.length,12);
  assert.deepEqual(originalFields.get('accountsExist')?.annotations,['query']);
  assert.equal(methods.has('accountsExist'),false);
  for (const writing of [false,true]) {
    assert.throws(()=>checkRequest('accountsExist',[[1n]],writing,P(2).toText(),true),{code:'forbidden'});
  }
  assert.ok(originalFields.has('journalStatus') && !methods.has('journalStatus'));
  assert.ok(!methods.has('proposeAdmin')&&!methods.has('setService'));
  for(const method of ['revokeMember','restrictMember','restoreMember','acceptAdmin']){
    assert.ok(writes.includes(method));
    const args=method==='acceptAdmin'?[]:[1n,2n,1n];
    assert.throws(()=>checkRequest(method,args,true,P(3).toText(),false),{code:'forbidden'});
    assert.throws(()=>checkRequest(method,args,true,'',false),{code:'unauthenticated'});
    assert.throws(()=>checkRequest(method,args,false,P(3).toText(),true),{code:'forbidden'});
  }
  assert.deepEqual([...methods.keys()].sort(), all.slice().sort());
  assert.equal(publicMethods.every(m => reads.includes(m)), true);
  const exports = WebAssembly.Module.exports(new WebAssembly.Module(wasm)).map(e => e.name);
  for (const method of all) {
    const f = methods.get(method);
    assert.equal(f.display(), originalFields.get(method).display(), method);
    assert.equal(f.display(), referenceFields.get(method).display(), method);
    const query = reads.includes(method);
    assert.deepEqual(f.annotations, query ? ['query'] : [], method);
    assert.ok(exports.includes('canister_' + (query ? 'query ' : 'update ') + method), method);
  }
  console.log(all.length + ' signatures conformes, ' + reads.length + ' lectures et ' + writes.length + ' écritures. Extrait généré contrôlé.');
  console.log('Registre 45B et témoin 43 vérifiés et exécutés dans une simulation en mémoire, sans mesure de latence réseau.');
  const lab = Local.create();
  try {
    const sender = P(1), owner = P(2);
    const id = lab.createCanister({sender});
    lab.installCode({canisterId:id, sender, wasm, arg:IDL.encode([IDL.Principal], [owner])});
    const setup = lab.createActor({canisterId:id, idlFactory:original});
    setup.setPrincipal(owner);
    const witnessId = lab.createCanister({sender});
    lab.installCode({canisterId:witnessId,sender,wasm:witnessWasm,arg:IDL.encode([IDL.Principal],[id])});
    const witness = lab.createActor({canisterId:witnessId,idlFactory:witnessIDL});
    assert.equal(unpack(await setup.setService(witnessId,true)),true);
    const account = (who, ii=false) => {
      const a = lab.createActor({canisterId:id, idlFactory:filtered});
      a.setPrincipal(who);
      const principal = who.isAnonymous() ? '' : who.toText();
      const call = writing => async (method,...args) => {
        checkRequest(method, args, writing, principal, ii);
        simulatedCalls.add(method);
        const response = unpack(await a[method](...args));
        calls++;
        served.add(method);
        return response;
      };
      return {principal, ii, read:call(false), write:call(true)};
    };
    const anon = account(Principal.anonymous()), admin = account(owner,true);
    const chief = account(P(3),true), staff = account(P(4)), other = account(P(5));
    const fresh = account(P(6)), second = account(P(7)), publicUser = account(P(8));
    const contact = '+23600000001';
    const q = {offset:0n,limit:100n,country:[],text:[]};
    const info = await anon.read('info');
    checkContract(info);
    const rows = await anon.read('settings');
    const parsed = parseSettings(rows);
    assert.equal(rows.length,13);
    assert.equal(Object.keys(parsed).length,12);
    assert.ok(!Object.hasOwn(parsed,'signup.dailyMax'));
    assert.equal(parsed['public.browse'],1);
    const r3=parseSettings(rows.filter(s=>s.key!=='public.browse'));
    assert.equal(Object.hasOwn(r3,'public.browse'),false);
    assert.deepEqual(parseSettings(rows.filter(s=>s.key!=='signup.dailyMax')),parsed);
    assert.equal((await anon.read('publicAgencies',q)).total,0n);
    assert.equal(await admin.read('myAdmin'),true);
    assert.equal(await account(sender,true).read('myAdmin'),false);
    assert.equal(await chief.read('myAdmin'),false);
    await assert.rejects(() => anon.read('myAccount'),{code:'unauthenticated'});
    await assert.rejects(() => admin.write('register'),{code:'forbidden'});
    await assert.rejects(() => chief.write('setSetting','signup.free',0n),{code:'forbidden'});
    await assert.rejects(() => admin.write('setSetting','phone.autoVerify',1n),{code:'forbidden'});
    await assert.rejects(() => publicUser.write('declarePhone','invalid'),{code:'invalid'});
    let modal, notice;
    const helpers = {
      dialog:(title,body,id)=>modal={title,body,id},close:()=>modal=null,say:x=>notice=x,refresh:async()=>{},
      esc:format,link:format,row:format,group:format,note:format,heading:format,tag:format,mainBtn:format,
      dict:xs=>Object.keys(xs).join(','),kind:v=>Object.keys(v)[0]
    };
    const uiAdmin = settingsUI({...helpers,...admin});
    const auth = {principal:admin.principal,ii:true,admin:true};
    async function toggle(open){
      assert.match(await uiAdmin.page(auth),/Fermer l’inscription libre bloque aussi/);
      await uiAdmin.action('cfg-edit','signup.free',auth);
      assert.match(modal.body,open ? /fermeture est manuelle/ : /Fermer l’inscription libre bloque aussi/);
      const request = modal.body.match(/name="request" value="(\d+)"/)[1];
      await uiAdmin.submit(modal.id,form({request}),auth);
      assert.match(notice,/vérifié/);
      assert.equal(parseSettings(await anon.read('settings'))['signup.free'],open?1:0);
    }
    assert.equal(parseSettings(await anon.read('settings'))['signup.free'],0);
    await assert.rejects(()=>publicUser.write('declarePhone',contact),{code:'unavailable'});
    await assert.rejects(()=>chief.write('register'),{code:'unavailable'});
    let h;
    try {await toggle(true); h=await chief.write('register');} finally {await toggle(false)}
    assert.equal(unpack(await setup.exportAccounts(0n,1n)).total,1n);
    // La lecture de service reste absente du client, même dans une session propriétaire.
    assert.deepEqual(unpack(await setup.accountsExist([h,9999n,h,0n])),[true,false,true,false]);
    const service = lab.createActor({canisterId:id,idlFactory:original});
    service.setPrincipal(witnessId);
    assert.deepEqual(unpack(await service.accountsExist(Array(200).fill(h))),Array(200).fill(true));
    assert.deepEqual(await service.accountsExist(Array(201).fill(h)),{err:{limit:null}});
    service.setPrincipal(P(3));
    assert.deepEqual(await service.accountsExist([h]),{err:{forbidden:null}});
    service.setPrincipal(Principal.anonymous());
    assert.deepEqual(await service.accountsExist([h]),{err:{unauthenticated:null}});
    console.log('R4 • accountsExist réservé aux services et à la plateforme, absent du client. Ordre, doublons et seuil de 200 vérifiés.');
    console.log('Réglages de l’interface • ouverture et fermeture confirmées et relues. Seul le chef a créé son compte.');
    const a = unpack(await setup.registerAgency({
      name:'Agence fictive',city:'Ville essai',country:'CF',reference:'R41',
      key:'ag41',validUntil:BigInt(lab.getTime()+31536000000)*1000000n
    }));
    unpack(await setup.activate(a,1n));
    const refuse = unpack(await setup.proposeChief(a,h,'n1'));
    assert.equal((await chief.read('myNominations'))[0].id,refuse);
    assert.equal(await chief.write('declineChief',refuse),true);
    const accept = unpack(await setup.proposeChief(a,h,'n2'));
    await assert.rejects(() => chief.write('acceptChief',accept),{code:'recoveryRequired'});
    await chief.write('setRecovery',P(9));
    assert.equal((await chief.read('myAccount')).recoveryReady,true);
    assert.deepEqual(await chief.read('myAccess'),{independent:null});
    assert.equal(await chief.write('acceptChief',accept),true);
    assert.equal((await anon.read('publicAgencies',q)).items[0].id,a);
    assert.deepEqual((await anon.read('publicAgency',a))[0].contact,[]);
    // R4 : réglage visible et modifiable uniquement depuis la session propriétaire.
    assert.match(await uiAdmin.page(auth),/Visite libre des agences/);
    await uiAdmin.action('cfg-edit','public.browse',auth);
    assert.match(modal.body,/Les visiteurs sans compte/);
    await uiAdmin.submit(modal.id,form({request:modal.body.match(/name="request" value="(\d+)"/)[1]}),auth);
    assert.equal(parseSettings(await anon.read('settings'))['public.browse'],0);
    for(const guest of [anon,fresh]){
      assert.deepEqual(await guest.read('publicAgencies',q),{total:0n,items:[],changeSeq:0n});
      assert.deepEqual(await guest.read('publicAgency',a),[]);
    }
    for(const registered of [chief,admin]){
      assert.equal((await registered.read('publicAgencies',q)).items[0].id,a);
      assert.equal((await registered.read('publicAgency',a))[0].id,a);
    }
    await assert.rejects(()=>chief.write('setSetting','public.browse',1n),{code:'forbidden'});
    await uiAdmin.page(auth);
    await uiAdmin.action('cfg-edit','public.browse',auth);
    await uiAdmin.submit(modal.id,form({request:modal.body.match(/name="request" value="(\d+)"/)[1]}),auth);
    assert.equal((await anon.read('publicAgencies',q)).items[0].id,a);
    console.log('R4 : visite fermée aux anonymes et identités sans compte ; accès maintenu aux inscrits et au propriétaire ; réouverture vérifiée.');

    console.log('Contrat, registre public, séparation des droits, secours et nomination validés.');
    const invitedPhone = await chief.write('inviteMember',a,{readOnly:null});
    const d = await publicUser.write('redeem',invitedPhone.code);
    assert.equal(await publicUser.write('declarePhone',contact),d);
    assert.deepEqual((await publicUser.read('myPhone'))[0].level,{declared:null});
    await assert.rejects(()=>other.write('declarePhone','+23600000002'),{code:'unavailable'});
    await assert.rejects(()=>account(P(12),true).write('register'),{code:'unavailable'});
    assert.equal((await publicUser.read('myAccount')).id,d);
    const snapshot = async actor => ({principal:actor.principal,ii:actor.ii,admin:false,
      account:await actor.read('myAccount'),memberships:await actor.read('myMemberships'),
      settings:parseSettings(await actor.read('settings'))});
    const uiChief = team({...helpers,...chief}), profile=await snapshot(chief);
    const menu = uiChief.menu(profile);
    for (const key of ['team-invite','team-relink']) assert.ok(menu.includes(key),key);
    assert.equal(profile.settings['phone.agencyConfirm'],0);
    assert.ok(!menu.includes('team-confirm'));
    await assert.rejects(()=>chief.write('confirmPhone',a,d,contact),{code:'unavailable'});
    assert.deepEqual((await publicUser.read('myPhone'))[0].level,{declared:null});
    const details = form({agency:a,account:d,phone:contact});
    // Ouverture temporaire dans le registre simulé uniquement.
    let enabledProfile;
    try {
      assert.equal(await admin.write('setSetting','phone.agencyConfirm',1n),1n);
      enabledProfile=await snapshot(chief);
      assert.ok(uiChief.menu(enabledProfile).includes('team-confirm'));
      await uiChief.action('team-confirm',String(a),enabledProfile);
      await uiChief.submit('team-confirm',details,enabledProfile);
      assert.equal(modal.id,'team-confirm-ok');
      await uiChief.submit(modal.id,details,enabledProfile);
    } finally {
      assert.equal(await admin.write('setSetting','phone.agencyConfirm',0n),0n);
    }
    // Une page ouverte avant la fermeture doit relire le réglage.
    await assert.rejects(()=>uiChief.action('team-confirm',String(a),enabledProfile),{code:'team'});
    assert.ok(!uiChief.menu(await snapshot(chief)).includes('team-confirm'));
    assert.deepEqual((await publicUser.read('myPhone'))[0].level,{confirmed:a});
    console.log('Confirmation par agence fermée par défaut, puis autorisée et refermée en mémoire. Ancienne page refusée.');
    const code = () => modal.body.match(/value="([A-HJ-NP-Z2-9]{8})"/)[1];
    await uiChief.action('team-invite',String(a),profile);
    await uiChief.submit(modal.id,form({agency:a,role:'sales'}),profile);
    const invitation = code();
    const m = await staff.write('redeem',invitation);
    await assert.rejects(()=>other.write('redeem',invitation),{code:'notFound'});
    assert.deepEqual(await staff.read('myAccess'),{sponsored:a});
    assert.deepEqual((await staff.read('myMemberships'))[0].role,{sales:null});
    const uiStaff = team({...helpers,...staff}), member = await snapshot(staff);
    await uiStaff.action('team-device','',member);
    await uiStaff.submit(modal.id,form({}),member);
    assert.equal(await second.write('redeem',code()),m);
    assert.equal((await staff.read('myAccount')).keys.length,2);
    const relink = form({agency:a,account:m});
    await uiChief.action('team-relink',String(a),profile);
    await uiChief.submit(modal.id,relink,profile);
    assert.equal(modal.id,'team-relink-ok');
    await uiChief.submit(modal.id,relink,profile);
    assert.equal(await fresh.write('redeem',code()),m);
    await assert.rejects(()=>staff.read('myAccount'),{code:'notFound'});
    await assert.rejects(()=>second.read('myAccount'),{code:'notFound'});
    assert.equal((await fresh.read('myAccount')).keys.length,1);
    console.log('Invitation à usage unique, deuxième appareil et rattachement avec retrait des anciens accès validés.');

    // L'appelant externe utilise la même clé d'essai pour accepter l'invitation et agir sur le témoin.
    // Le témoin interroge lui-même le registre, hors du client de l'interface.
    const actorX = P(11), memberX = account(actorX);
    const ticket = await chief.write('inviteMember',a,{sales:null});
    const x = await memberX.write('redeem',ticket.code);
    assert.notEqual(x,m);
    witness.setPrincipal(actorX);
    const roster=async()=>await chief.read('members',a,{offset:0n,limit:100n,role:[],activeOnly:false});
    const row=async()=> (await roster()).items.find(item=>item.account===x);
    const rights=async()=> (await memberX.read('myMemberships')).find(item=>item.agency===a);
    const forbidden={err:{refuse:{forbidden:null}}};
    const op={readOffers:null};
    const act=()=>witness.agir(a,op);
    const first=unpack(await act());
    assert.equal(first.total,1n);
    const prepared=unpack(await witness.preparer(a,op));
    const initial=await row();
    assert.ok(initial.active);
    await assert.rejects(()=>account(actorX,true).write('revokeMember',a,x,initial.version),{code:'forbidden'});
    await assert.rejects(()=>chief.write('revokeMember',a,h,1n),{code:'invalid'});
    await assert.rejects(()=>chief.write('revokeMember',a,x,initial.version+1n),{code:'stale'});
    assert.deepEqual(await row(),initial);
    lab.advanceTime(25);
    const revoked=await chief.write('revokeMember',a,x,initial.version);
    assert.equal(revoked,initial.version+1n);
    // L'horloge de ce banc est artificielle. On vérifie le point de départ, sans mesurer de latence.
    const log=unpack(await setup.agencyLog(a,0n,100n)).items;
    const records=log.filter(e=>e.action==='member.revoked' && e.ref===x);
    assert.equal(records.length,1);
    const serverTime=records[0].at;
    assert.equal(serverTime,BigInt(lab.getTime())*1_000_000n);
    assert.ok(first.stateSeq<(await rights()).agencySeq);
    assert.equal((await row()).version,revoked);
    assert.equal((await row()).active,false);
    assert.deepEqual((await rights()).permissions,[]);
    assert.deepEqual(await witness.terminer(prepared),forbidden);
    assert.deepEqual(await act(),forbidden);
    let observed=await witness.vue();
    assert.equal(observed.total,1n);
    assert.equal(observed.enAttente,0n);
    assert.equal(observed.derniere[0].allowed,false);
    assert.ok(observed.derniere[0].decidedAt>=serverTime);
    assert.ok(observed.derniere[0].stateSeq>first.stateSeq);
    await assert.rejects(()=>chief.write('restoreMember',a,x,initial.version),{code:'stale'});
    await assert.rejects(()=>chief.write('revokeMember',a,x,revoked),{code:'conflict'});
    console.log('Retrait vérifié dans le registre. Le témoin refuse le nouvel acte et la fin d’un acte préparé, sans nouvel effet.');

    lab.stopCanister({canisterId:id});
    try {
      await assert.rejects(row,{unavailable:true});
      assert.deepEqual(await act(),{err:{indisponible:null}});
      lab.advanceTime(60_001);
      assert.deepEqual(await act(),{err:{indisponible:null}});
      assert.equal((await witness.vue()).total,1n);
    } finally {lab.startCanister({canisterId:id});}
    assert.deepEqual(await act(),forbidden);
    assert.equal((await row()).active,false);
    const restored=await chief.write('restoreMember',a,x,revoked);
    assert.equal(restored,revoked+1n);
    assert.equal((await row()).active,true);
    assert.equal(unpack(await act()).total,2n);
    console.log('Panne simulée distinguée d’un refus de droit. Le redémarrage ne rétablit rien. Rétablissement explicite vérifié.');

    const version=async()=>unpack(await setup.agency(a)).version;
    unpack(await setup.setHold(a,true,await version()));
    assert.deepEqual(await act(),{err:{refuse:{suspended:null}}});
    await assert.rejects(()=>chief.write('revokeMember',a,x,restored),{code:'suspended'});
    await assert.rejects(()=>chief.write('restrictMember',a,x,revoked),{code:'stale'});
    // Simuler la perte de la réponse pour la direction. La reprise ne fait qu'une lecture.
    await chief.write('restrictMember',a,x,restored);
    const reread=await row();
    assert.equal(reread.active,false);
    assert.equal(reread.version,restored+1n);
    await assert.rejects(()=>chief.write('restoreMember',a,x,reread.version),{code:'suspended'});
    unpack(await setup.setHold(a,false,await version()));
    assert.deepEqual(await act(),forbidden);
    assert.equal((await witness.vue()).total,2n);
    assert.equal((await row()).active,false);
    const restrictionLog=unpack(await setup.agencyLog(a,0n,100n)).items;
    assert.equal(restrictionLog.filter(e=>e.action==='member.restricted'&&e.ref===x).length,1);
    assert.equal(await chief.write('restoreMember',a,x,reread.version),reread.version+1n);
    assert.equal(unpack(await act()).total,3n);
    console.log('Suspension vérifiée. Retrait restrictif possible, rétablissement bloqué. Relecture après réponse écartée, sans réémission.');

    // L'administration de la plateforme est indépendante des contrôleurs et de la direction.
    // Les opérations de configuration externes sont terminées avant le transfert.
    const recipient=P(15), candidate=account(recipient,true);
    assert.deepEqual(await setup.proposeAdmin(P(3)),{err:{forbidden:null}}); // chef
    assert.deepEqual(await setup.proposeAdmin(P(9)),{err:{forbidden:null}}); // secours
    assert.deepEqual(await setup.proposeAdmin(witnessId),{err:{forbidden:null}});
    await assert.rejects(()=>candidate.write('acceptAdmin'),{code:'notFound'});
    assert.equal(unpack(await setup.proposeAdmin(recipient)),true);
    assert.equal(await candidate.read('myAdmin'),false);
    assert.equal(await admin.read('myAdmin'),true);
    await assert.rejects(()=>account(P(16),true).write('acceptAdmin'),{code:'forbidden'});
    await assert.rejects(()=>candidate.write('register'),{code:'forbidden'});
    await assert.rejects(()=>candidate.write('setSetting','signup.free',1n),{code:'forbidden'});
    assert.equal(await candidate.write('acceptAdmin'),true);
    const newSession=account(recipient,true);
    assert.equal(await newSession.read('myAdmin'),true);
    assert.equal(await admin.read('myAdmin'),false);
    assert.equal(await account(owner,true).read('myAdmin'),false);
    await assert.rejects(()=>newSession.write('acceptAdmin'),{code:'notFound'});
    await assert.rejects(()=>admin.write('setSetting','signup.free',1n),{code:'forbidden'});
    assert.deepEqual(await setup.proposeAdmin(P(17)),{err:{forbidden:null}});
    await assert.rejects(()=>uiAdmin.page(auth),{code:'forbidden'});
    const ownerUI=settingsUI({...helpers,...newSession});
    assert.match(await ownerUI.page({...auth,principal:newSession.principal}),/Réglages du propriétaire/);
    assert.equal(await newSession.write('setSetting','signup.free',0n),0n);
    assert.equal(parseSettings(await anon.read('settings'))['signup.free'],0);
    console.log('Transfert final en deux étapes. Identités déjà liées refusées, ancien administrateur écarté, réglages vérifiés en nouvelle session.');
    console.log('A1 reste à mesurer depuis l’horodatage du registre. Une confirmation d’écran ne démontre ni le délai de 5 s ni la limite de 60 s.');
    assert.deepEqual([...simulatedCalls].sort(),all.slice().sort());
    assert.deepEqual([...served].sort(),all.slice().sort());
    console.log('OK ' + served.size + '/' + all.length + ' méthodes distinctes ont obtenu un résultat positif du Wasm. ' + calls + ' réponses positives. Aucun appel réseau.');
  } finally {
    lab.tearDown();
  }
}
main().then(async () => {
  const {verifier} = await import('../commerce-relation/tests/wasm.mjs');
  await verifier();
}).catch(e=>{console.error(e);process.exitCode=1;});
