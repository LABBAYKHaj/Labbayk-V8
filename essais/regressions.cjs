'use strict';
// Parcours fonctionnels supplémentaires, uniquement sur des identités de test.
// node 3-essais/regressions.cjs [dossier de la copie locale 2-backend] [--pocketic]
const path=require('node:path');
const {IDL}=require('@icp-sdk/core/candid'), {Principal}=require('@icp-sdk/core/principal');
const localPic=process.argv.includes('--pocketic');
const {PocketIc,PocketIcServer}=localPic?require('@dfinity/pic'):require('./wasm-local.cjs');
const build=path.resolve(process.argv.slice(2).find(x=>x!=='--pocketic')||path.join(__dirname,'../backend'));
const stamp=Date.parse('2027-01-01T00:00:00Z'), DAY=86400000;
const byDay=n=>BigInt(stamp+n*DAY)*1000000n;
const P=x=>Principal.selfAuthenticating(new Uint8Array(32).fill(x));
const admin=P(2),owner=P(1);
const type=x=>typeof x==='object'&&x?Object.keys(x)[0]:String(x);
const err=r=>(r&&r.err)?type(r.err):'ok';
const ok=r=>{if(!r||!('ok'in r))throw Error('Préparation '+err(r));return r.ok};
const eq=(x,y)=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v)===JSON.stringify(y,(_,v)=>typeof v==='bigint'?String(v):v);
const filter={role:[],activeOnly:false,offset:0n,limit:100n};
const tables=['Accounts','Agencies','Members','Nominations','Policies','Events'];
const outcomes=[];
function check(title,passed){
  console.log((passed?'OK':'ÉCART')+' · '+title);
  outcomes.push(!!passed)
}
(async()=>{
 const server=await PocketIcServer.start();
 let pic;
 try{
 pic=await PocketIc.create(server.getUrl());await pic.setTime(stamp);await pic.tick();
 async function instance(n='Entreprise',arg=admin){
   const id=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});
   const dir=path.join(build,n,'build');
   const idlFactory=require(path.join(dir,n+'.idl.cjs')).idlFactory;
   await pic.installCode({canisterId:id,wasm:path.join(dir,n+'.wasm'),arg:IDL.encode([IDL.Principal],[arg]),sender:owner});
   const E=p=>{const a=pic.createActor({canisterId:id,idlFactory});a.setPrincipal(p);return a};
   return {id,E,admin:E(admin)}
 }
 const m=await instance(), e=m.admin, t=await instance('Temoin',m.id);
 const state=async()=>ok(await e.agency(1n));
 const version=async()=>(await state()).version;
 const hold=async on=>ok(await e.setHold(1n,on,await version()));
 const dec=async(p,op)=>ok(await e.decide(1n,p,{[op]:null}));
 const person=async n=>{const p=P(n),r=P(n+1),a=m.E(p),id=ok(await a.register());ok(await a.setRecovery(r));return {p,r,a,id}};
 const initially=await e.changes();
 const xP=P(20);ok(await m.E(xP).register());
 check('Création de compte signalée par changes', (await e.changes())>initially);
 const x=await person(20),s=await person(22),z=await person(24),r=await person(26),cp=await person(28);
 ok(await e.setService(t.id,true));
 const a={name:'Alpha',country:'CM',reference:'REF-A',city:'Douala',validUntil:byDay(2),key:'essai-a'};
 ok(await e.registerAgency(a));
 check('Même clé de création avec ville ou échéance différente refusée',
    err(await e.registerAgency({...a,city:'Yaoundé'}))==='conflict'&&err(await e.registerAgency({...a,validUntil:byDay(3)}))==='conflict');
 ok(await e.activate(1n,await version()));
 ok(await x.a.acceptChief(ok(await e.proposeChief(1n,x.id,'dir'))));
 for(const [p,k] of [[s,'sales'],[r,'readOnly'],[cp,'accounting']])ok(await x.a.setMember(1n,p.id,{[k]:null},0n));
 check('Liste et nomination limitées à la direction et à la plateforme',
   err(await r.a.members(1n,filter))==='forbidden'&&err(await cp.a.pendingNomination(1n))==='forbidden'&&err(await x.a.members(1n,filter))==='ok');
 const ticket=ok(await t.E(s.p).preparer(1n,{createDraft:null}));
 const flights=await Promise.all([t.E(s.p).terminer(ticket),t.E(s.p).terminer(ticket)]);
 check('Deux fins concurrentes du même acte ne produisent qu’un seul effet',
   flights.filter(d=>'ok'in d).length===1&&(await t.admin.vue()).total===1n);
 const nomination=ok(await e.proposeChief(1n,s.id,'direction-2'));
 ok(await x.a.revokeMember(1n,s.id,1n));
 check('Retrait de membre annule sa nomination ouverte',!(await s.a.myNominations()).length);
 check('Dernier secours requis aussi pour un membre temporairement retiré',err(await s.a.removeRecovery(s.r))==='recoveryRequired');
 check('Nomination d’un autre compte réussie après annulation',err(await e.proposeChief(1n,z.id,'direction-3'))==='ok');
 if(ok(await e.pendingNomination(1n)).length){const n=ok(await e.pendingNomination(1n))[0];if(n.candidate===z.id)ok(await e.cancelNomination(n.id))}
 const preliminary=await e.proposeChief(1n,s.id,'inactif');
 check('Ancienne nomination non réactivable par une personne retirée',err(preliminary)==='conflict'&&err(await s.a.acceptChief(nomination))==='conflict');
 if((await state()).chief[0]!==x.id){
   ok(await x.a.acceptChief(ok(await e.proposeChief(1n,x.id,'retour-X'))));
   ok(await x.a.setMember(1n,s.id,{sales:null},0n));
 }else{
   if(ok(await e.pendingNomination(1n)).length)ok(await e.cancelNomination(nomination));
   ok(await x.a.restoreMember(1n,s.id,2n));
 }
 await hold(true);
 check('Suspension simple ne conserve que les actions prévues et la lecture de fiche',
    eq((await s.a.myMemberships())[0].permissions.map(type).sort(),['readProfile','safety','safetyRead','supportReply'])&&err(await cp.a.agencyLog(1n,0n,10n))==='forbidden');
 ok(await e.suspendChief(1n,await version()));
 check('Suspension de direction cumulée avec suspension d’agence bloque les actes des employés',
   !(await dec(s.p,'supportReply')).allowed&&!(await dec(s.p,'suspendOffer')).allowed);
 check('Direction suspendue ne lit ni liste, ni fiche, ni journal, ni conditions internes',
   [await x.a.members(1n,filter),await x.a.agency(1n),await x.a.agencyLog(1n,0n,100n),await x.a.policyStatus(1n)].every(d=>err(d)==='forbidden')&&!(await x.a.myMemberships())[0].permissions.length);
 ok(await e.liftChiefSuspension(1n,await version()));
 await pic.setTime(stamp+2*DAY-50);await pic.tick();
 const near=await dec(s.p,'supportReply');
 check('Validité d’une décision bornée par la date d’échéance',near.allowed&&near.validUntil===a.validUntil);
 await pic.advanceTime(50);await pic.tick();
 check('Échéance exacte sous suspension bloque les exceptions de suspension simple',
    !(await dec(s.p,'suspendOffer')).allowed&&!(await dec(s.p,'supportReply')).allowed);
 await pic.setTime(stamp+2*DAY+1000);await pic.tick();
 await hold(false);ok(await e.updateRecord(1n,await version(),{name:'Alpha',reference:'REF-A',city:'Douala',validUntil:byDay(11)}));
 const sq=(await state()).seq;ok(await x.a.addKey(P(80)));ok(await x.a.removeKey(P(80)));
 check('Changement de clé répercuté dans le numéro d’état de l’agence', (await state()).seq>sq);
 const expected=ok(await e.proposeChief(1n,z.id,'sens-unique'));
 await e.closeAgency(1n,await version());
 check('Clôture annule les nominations et bloque les lectures internes',!(await z.a.myNominations()).length&&err(await x.a.agency(1n))==='forbidden'&&err(await x.a.members(1n,filter))==='forbidden');
 const snapshot=async()=>{
   const all={meta:ok(await e.exportMeta())};
   for(const k of tables)all[k]=ok(await e['export'+k](0n,100n)).items;
   return all
 };
 const stage=async s=>{
   const dest=await instance();ok(await dest.admin.restoreBegin(1n));
   for(const k of tables)ok(await dest.admin['restore'+k](s[k]));
   return dest
 };
 const d=await snapshot(),d0=await stage(d);
 check('Reprise incomplète ne publie aucune donnée intermédiaire',
   err(await d0.E(x.p).myAccount())==='unavailable'&&(await d0.E(s.p).myMemberships()).length===0&&err(await d0.admin.registry({text:[],sort:{id:null},state:[],country:[],descending:false,offset:0n,limit:100n}))==='unavailable'&&err(await d0.admin.exportAccounts(0n,10n))==='unavailable');
 check('État cohérent accepté à la fin de la reprise',ok(await d0.admin.restoreFinish(d.meta))===true);
 const corruptions=[
  ['durée excessive',v=>{v.meta.decisionTtl=61000000000n}],
  ['contrat différent',v=>{v.meta.contract=4n}],
  ['clé d’accès partagée',v=>{v.Accounts[1].keys=v.Accounts[0].keys}],
  ['compte en double',v=>{v.Accounts.push(v.Accounts[0])}],
  ['appartenance en double',v=>{v.Members.push(v.Members[0])}],
  ['appartenance sans secours',v=>{v.Accounts[0].recovery=[]}],
  ['nomination orpheline',v=>{v.Nominations[0].candidate=999n}],
  ['compteur du journal en retard',v=>{v.meta.nextEvent=1n}],
  ['évènement absent',v=>{v.Events.shift()}],
  ['récupération par la plateforme',v=>{v.Accounts[0].recovery=[admin]}],
  ['direction en double',v=>{v.Members[1].role={chief:null}}]
 ];
 for(const [title,edit] of corruptions){
   const v=await snapshot();edit(v);const dest=await stage(v);
   check('Reprise refusée · '+title,err(await dest.admin.restoreFinish(v.meta))==='invalid');
   if(!localPic)pic.services.delete(dest.id.toText())
 }
 const adminKey=await r.a.addKey(admin);
 if('ok' in adminKey)ok(await r.a.removeKey(admin));
 const srv=await cp.a.setRecovery(t.id);
 const take=await m.E(x.r).recover(admin);
 check('Ni plateforme ni service utilisables comme moyen personnel',
    [adminKey,srv,take].every(v=>err(v)==='forbidden'));
 if('ok' in take)ok(await m.E(x.r).recover(P(41)));
 const adminRecovery=await z.a.setRecovery(admin);
 check('Le titulaire ne peut pas rattacher l’identité d’administration comme secours',err(adminRecovery)==='forbidden');
 const participant=await e.proposeAdmin(s.r);
 check('Un secours personnel ne peut pas devenir administrateur',err(participant)==='forbidden');
 check('Un compte personnel ne devient pas service de consultation des droits',err(await e.setService(r.p,true))==='forbidden');
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(outcomes.filter(Boolean).length+' réussis sur '+outcomes.length);
 if(outcomes.includes(false))process.exitCode=1
})().catch(e=>{console.error(e);process.exitCode=1});
