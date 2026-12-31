'use strict';
// Revue de securite R3 (ticket 23). Identites et agence fictives, PocketIC local, aucun service distant.
// node essais/securite-r3.cjs [--avant] [--wasm=chemin]
//   sans option : registre R3 compile ; chaque controle doit reussir.
//   --avant     : reference T1-R2 ; l'essai AFFICHE l'ecart de chaque controle et sort en erreur s'il n'y en a aucun.
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const before=process.argv.includes('--avant');
const folder=path.resolve(__dirname,'../backend/Entreprise/build');
const wasm=process.argv.find(x=>x.startsWith('--wasm='))?.slice(7)||path.join(folder,before?'../../ref/Entreprise-T1-R2.wasm':'Entreprise.wasm');
const {idlFactory}=require(path.join(folder,'Entreprise.idl.cjs'));
const P=n=>{const b=new Uint8Array(32);b[0]=n&255;b[1]=(n>>8)&255;b[2]=(n>>16)&255;b[3]=7;return Principal.selfAuthenticating(b)};
const admin=P(2),owner=P(1),t0=Date.parse('2027-01-01T00:00:00Z'),day=86400000;
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];
const ok=r=>{if(!(r&&'ok' in r))throw new Error('preparation : '+JSON.stringify(Object.keys(r?.err||{})));return r.ok};
let pass=0,fail=0;
const test=(id,label,value,expected)=>{const good=String(value)===String(expected);good?pass++:fail++;console.log((good?'PASS ':'FAIL ')+id+' '+label+' → '+String(value)+(good?'':' (attendu '+expected+')'))};
const attempt=async f=>{try{return await f()}catch(e){return {err:{rejet:String(e.message||e).slice(0,90)}}}};
(async()=>{
 console.log(before?'Reference T1-R2 : ecarts attendus':'Registre R3');
 console.log('Entreprise.wasm SHA-256',crypto.createHash('sha256').update(fs.readFileSync(wasm)).digest('hex'));
 const server=await PocketIcServer.start();let pic;
 try{
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  async function world(){const id=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});
   await pic.installCode({sender:owner,canisterId:id,wasm,arg:IDL.encode([IDL.Principal],[admin])});
   const actor=p=>{const a=pic.createActor({canisterId:id,idlFactory});a.setPrincipal(p);return a};const e=actor(admin);
   const person=async n=>{const key=P(n),a=actor(key),account=ok(await a.register());return {key,account,a}};
   const chief=await person(10);ok(await chief.a.setRecovery(P(11)));
   const ag=ok(await e.registerAgency({name:'Alpha',country:'CM',city:'Douala',reference:'R-A',key:'A',validUntil:BigInt(t0+200*day)*1000000n}));
   ok(await e.activate(ag,ok(await e.agency(ag)).version));ok(await chief.a.acceptChief(ok(await e.proposeChief(ag,chief.account,'n-a'))));
   return {id,actor,e,person,chief,ag}}

  // ---------- S1 : la table des quotas ne peut plus etre remplie par des cles jetables ----------
  {const w=await world();const quiet=await w.person(20);          // membre qui n'ecrira pas avant la saturation
   await pic.advanceTime(day);await pic.tick();                    // nouveau jour : table vide
   const invite=ok(await w.chief.a.inviteMember(w.ag,{files:null})).code; // emis avant l'attaque, valable 24 h
   const N=process.argv.includes("--court")?60:5000;for(let i=0;i<N;i++){const r=await w.actor(P(1000+i)).redeem('ZZZZZZZZ');if(code(r)!=='notFound'&&code(r)!=='limit')throw new Error('cle jetable '+i+' : '+code(r))}
   test('S1-a','Apres 5 000 cles jetables avec un code invente, une personne nouvelle peut s inscrire',code(await w.actor(P(30)).register()),'ok');
   test('S1-b','Apres 5 000 cles jetables, un code d invitation VALIDE aboutit pour une cle nouvelle',code(await w.actor(P(31)).redeem(invite)),'ok');
   test('S1-c','Apres 5 000 cles jetables, un titulaire qui n avait pas encore ecrit peut poser son secours',code(await quiet.a.setRecovery(P(21))),'ok');
   const js=await attempt(()=>w.e.journalStatus());
   test('S1-d','La table des quotas ne contient que des comptes : 2 lignes apres les cles inconnues',js.ok?js.ok.quotaLines:code(js),2n);
   test('S3-a','Les codes faux du jour sont comptes, sans etre consignes',js.ok?js.ok.badCodesToday:code(js),BigInt(N));
   test('S3-b','Cette lecture est reservee a la plateforme',code(await attempt(()=>w.chief.a.journalStatus())),'forbidden');
   const ev=ok(await w.e.exportEvents(0n,100n));
   test('S3-c','Aucun code faux n entre dans le journal',ev.items.some(x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?String(v):v).includes('ZZZZZZZZ')),false)}

  // ---------- S1 : un plafond par COMPTE, partage par tous ses appareils ----------
  {const w=await world();await pic.advanceTime(day);await pic.tick();ok(await w.e.setWriteLimit(4n));
   const u=await w.person(40);ok(await u.a.setRecovery(P(41)));            // 1 ecriture comptee
   const dc=ok(await u.a.issueDeviceCode()).code;const k2=w.actor(P(42));  // 2
   ok(await k2.redeem(dc));
   const r=[code(await u.a.register()),code(await k2.register()),code(await k2.register()),code(await u.a.register())]; // 3, 4, refus, refus
   test('S1-e','Deux appareils d un meme compte partagent le plafond du jour',r.join(','),'ok,ok,limit,limit');
   test('S1-f','Quota atteint : le titulaire peut encore RETIRER une de ses cles',code(await u.a.removeKey(P(42))),'ok');
   test('S1-g','Quota atteint : la recuperation du compte reste possible',code(await w.actor(P(41)).recover(P(43))),'ok');
   test('S1-h','Quota atteint : une ecriture ordinaire reste refusee',code(await w.actor(P(43)).setRecovery(P(44))),'limit');
   test('S1-i','Un autre compte n est pas touche',code(await w.chief.a.setRecovery(P(12))),'ok');
   await pic.advanceTime(day);await pic.tick();
   test('S1-j','Le lendemain, le compte ecrit de nouveau',code(await w.actor(P(43)).setRecovery(P(44))),'ok')}

  // ---------- S4 : plafond du jour pour les comptes crees par inscription libre ----------
  {const w=await world();await pic.advanceTime(day);await pic.tick();
   const set=await attempt(()=>w.e.setSetting('signup.dailyMax',2n));
   test('S4-a','Reglage signup.dailyMax modifiable par la plateforme',code(set),'ok');
   test('S4-b','Reglage refuse a une agence',code(await attempt(()=>w.chief.a.setSetting('signup.dailyMax',9n))),'forbidden');
   const invite=ok(await w.chief.a.inviteMember(w.ag,{sales:null})).code;
   const r=[];for(const n of [50,51,52])r.push(code(await w.actor(P(n)).register()));
   test('S4-c','Deux comptes libres par jour, le troisieme est refuse',r.join(','),'ok,ok,limit');
   test('S4-d','Une reconnexion d un compte existant n est pas comptee',code(await w.actor(P(50)).register()),'ok');
   test('S4-e','Un compte cree par INVITATION ne depend pas de ce plafond',code(await w.actor(P(53)).redeem(invite)),'ok');
   const js=await attempt(()=>w.e.journalStatus());
   test('S4-f','Le compteur du jour vaut 2',js.ok?js.ok.signupsToday:code(js),2n);
   await pic.advanceTime(day);await pic.tick();
   test('S4-g','Le lendemain, l inscription libre reprend',code(await w.actor(P(52)).register()),'ok')}

  // ---------- S4 : un SEUL plafond pour les trois voies de creation libre (demande de ChatGPT, demande 24) ----------
  // register, declarePhone et phoneSignIn partagent le meme compteur ; reconnexions et invitations n'y entrent pas ; le jour suivant le remet a zero.
  {const w=await world();await pic.advanceTime(day);await pic.tick();const verifier=P(60),v=w.actor(verifier);
   const prep=[code(await attempt(()=>w.e.setVerifier(verifier,true))),code(await attempt(()=>w.e.setSetting('phone.autoVerify',1n))),code(await attempt(()=>w.e.setSetting('signup.dailyMax',3n)))];
   test('S4-h','Preparation : service de verification, verification automatique et plafond a 3',prep.join(','),'ok,ok,ok');
   const invite=ok(await w.chief.a.inviteMember(w.ag,{sales:null})).code;
   const tel=n=>'+2376000000'+String(n).padStart(2,'0');const count=async()=>{const js=await attempt(()=>w.e.journalStatus());return js.ok?js.ok.signupsToday:code(js)};
   const made=[code(await attempt(()=>w.actor(P(61)).register())),code(await attempt(()=>w.actor(P(62)).declarePhone(tel(1)))),code(await attempt(()=>v.phoneSignIn(tel(2),P(63))))];
   test('S4-i','Trois creations par trois voies differentes : inscription, numero declare, numero verifie',made.join(','),'ok,ok,ok');
   test('S4-j','Le compteur commun vaut 3',await count(),3n);
   const refused=[code(await attempt(()=>w.actor(P(64)).register())),code(await attempt(()=>w.actor(P(65)).declarePhone(tel(3)))),code(await attempt(()=>v.phoneSignIn(tel(4),P(66))))];
   test('S4-k','Plafond atteint : chacune des trois voies refuse une creation de plus',refused.join(','),'limit,limit,limit');
   const back=[code(await attempt(()=>w.actor(P(61)).register())),code(await attempt(()=>w.actor(P(62)).declarePhone(tel(1)))),code(await attempt(()=>v.phoneSignIn(tel(2),P(63)))),code(await attempt(()=>v.phoneSignIn(tel(5),P(61))))];
   test('S4-l','Plafond atteint : les comptes existants reviennent par les trois voies, et un compte existant fait verifier un numero',back.join(','),'ok,ok,ok,ok');
   test('S4-m','Plafond atteint : une invitation aboutit encore pour une cle nouvelle',code(await attempt(()=>w.actor(P(67)).redeem(invite))),'ok');
   test('S4-n','Refus, reconnexions et invitation n ont pas bouge le compteur : toujours 3',await count(),3n);
   const acc=await attempt(()=>w.e.exportAccounts(0n,100n));
   test('S4-o','Aucun compte n a ete cree par les appels refuses : 5 comptes (chef, 3 libres, 1 invite)',acc.ok?acc.ok.total:code(acc),5n);
   await pic.advanceTime(day);await pic.tick();
   test('S4-p','Le lendemain, avant toute ecriture, le compteur lu vaut 0',await count(),0n);
   const next=[code(await attempt(()=>v.phoneSignIn(tel(4),P(66)))),code(await attempt(()=>w.actor(P(65)).declarePhone(tel(3)))),code(await attempt(()=>w.actor(P(64)).register())),code(await attempt(()=>w.actor(P(68)).register()))];
   test('S4-q','Le lendemain, les trois voies reprennent, puis le plafond de 3 s applique de nouveau',next.join(','),'ok,ok,ok,limit');
   test('S4-r','Baisser le plafond sous le compteur du jour ferme la creation sans rien effacer',[code(await attempt(()=>w.e.setSetting('signup.dailyMax',0n))),code(await attempt(()=>w.actor(P(68)).register())),code(await attempt(()=>w.actor(P(64)).register())),await count()].join(','),'ok,limit,ok,3')}

  // ---------- S2 : filtre a l'entree ----------
  {const w=await world();const big='A'.repeat(20000),small='A'.repeat(15000);
   const r=await attempt(()=>w.actor(P(70)).redeem(big));if(r.err?.rejet)console.log('     message du rejet : '+r.err.rejet);
   test('S2-a','Un argument de 20 000 octets venant d un inconnu est refuse AVANT execution',code(r),'rejet');
   test('S2-b','Un argument de 15 000 octets est traite normalement',code(await attempt(()=>w.actor(P(70)).redeem(small))),'notFound');
   test('S2-c','La plateforme n est pas limitee (pages de reprise)',code(await attempt(()=>w.e.redeem(big))),'forbidden');
   const js=await attempt(()=>w.e.journalStatus());
   test('S2-d','L appel refuse a l entree n a rien execute : un seul code faux compte',js.ok?js.ok.badCodesToday:code(js),1n)}
  // ---------- S2 : frontiere exacte, en octets ENCODES (demande de ChatGPT, demande 24) ----------
  {const w=await world();const size=t=>IDL.encode([IDL.Text],[t]).byteLength;
   const at=n=>{let t='A'.repeat(n-16);while(size(t)<n)t+='A';return t};const edge=at(16384),over=at(16385);
   test('S2-e','Preparation : arguments encodes de 16 384 et 16 385 octets exactement',size(edge)+','+size(over),'16384,16385');
   test('S2-f','16 384 octets encodes : traite',code(await attempt(()=>w.actor(P(71)).redeem(edge))),'notFound');
   test('S2-g','16 385 octets encodes : refuse avant execution',code(await attempt(()=>w.actor(P(71)).redeem(over))),'rejet');
   const accents='\u00e9'.repeat(8190);                                  // 8 190 signes, 16 380 octets de texte
   test('S2-h','La limite compte les octets, pas les signes : 8 190 lettres accentuees ('+size(accents)+' octets encodes) sont refusees',code(await attempt(()=>w.actor(P(71)).redeem(accents))),'rejet');
   test('S2-i','La plateforme passe a 16 385 octets',code(await attempt(()=>w.e.redeem(over))),'forbidden');
   const js=await attempt(()=>w.e.journalStatus());
   test('S2-j','Seul l appel traite a compte un code faux : les deux refus n ont rien execute',js.ok?js.ok.badCodesToday:code(js),1n)}
  // ---------- S5 : le journal plein se voit ----------
  {const w=await world();const js=await attempt(()=>w.e.journalStatus());
   test('S5-a','La plateforme lit le remplissage du journal et le nombre d evenements non consignes',js.ok?[js.ok.events>0n,js.ok.eventsMax,js.ok.unlogged].join(','):code(js),'true,20000,0')}
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');
 if(before){if(fail===0){console.log('ANOMALIE : la reference T1-R2 ne montre aucun ecart');process.exitCode=1}else console.log('Ecarts attendus sur la reference : '+fail)}
 else process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
