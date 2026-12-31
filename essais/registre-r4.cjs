'use strict';
// Registre R4 : lectures pour les services (accountOf, isAdmin, agenciesBrief) et reglage « Visite libre » (public.browse).
// Identites et agences fictives, PocketIC local. node essais/registre-r4.cjs [--avant] [--wasm=chemin]
//   --avant : reference R3 ; l'essai affiche les ecarts et sort en erreur s'il n'y en a aucun.
//   --wasm=chemin : joue les controles sur un autre module, sans la mise a jour (essais/registre-r4-fautif.cjs : codes fautifs).
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const before=process.argv.includes('--avant');const B=path.resolve(__dirname,'../backend');
const autre=process.argv.find(x=>x.startsWith('--wasm='))?.slice(7);
const wasm=autre||(before?path.join(B,'ref/Entreprise-R3.wasm'):path.join(B,'Entreprise/build/Entreprise.wasm'));
const {idlFactory}=require(path.join(B,'Entreprise/build/Entreprise.idl.cjs'));
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const P=n=>{const b=new Uint8Array(32);b[0]=n;b[3]=4;return Principal.selfAuthenticating(b)};
const admin=P(2),owner=P(1),svc=P(3),t0=Date.parse('2027-01-01T00:00:00Z'),day=86400000;
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?v+'n':v);
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];
const ok=r=>{if(!(r&&'ok' in r))throw new Error('preparation : '+J(r));return r.ok};
const attempt=async f=>{try{return await f()}catch(e){return {err:{absent:null}}}};
let pass=0,fail=0;const test=(id,label,value,expected)=>{const g=String(value)===String(expected);g?pass++:fail++;console.log((g?'PASS ':'FAIL ')+id+' '+label+' → '+String(value)+(g?'':' (attendu '+expected+')'))};
(async()=>{
 console.log(before?'Reference R3 : ecarts attendus':'Registre R4');console.log('Entreprise.wasm SHA-256',sha(wasm));
 const server=await PocketIcServer.start();let pic;
 try{
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  const id=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});
  await pic.installCode({sender:owner,canisterId:id,wasm,arg:IDL.encode([IDL.Principal],[admin])});
  const actor=p=>{const a=pic.createActor({canisterId:id,idlFactory});a.setPrincipal(p);return a};const e=actor(admin);
  const person=async n=>{const a=actor(P(n));const account=ok(await a.register());ok(await a.setRecovery(P(n+1)));return {a,account,key:P(n)}};
  const chief=await person(10),chief2=await person(20),plain=await person(30);
  const mk=async(name,key,c)=>{const ag=ok(await e.registerAgency({name,country:'CF',city:'Bangui',reference:'R-'+key,key,validUntil:BigInt(t0+200*day)*1000000n}));
   ok(await e.activate(ag,ok(await e.agency(ag)).version));ok(await c.a.acceptChief(ok(await e.proposeChief(ag,c.account,'n-'+key))));return ag};
  const A=await mk('Agence Alpha','A',chief),Bg=await mk('Agence Beta','B',chief2);
  ok(await e.setService(svc,true));const s=actor(svc),anon=pic.createActor({canisterId:id,idlFactory});

  // ----- accountOf -----
  let r=await attempt(()=>s.accountOf(chief.key));test('R4-1','Un service enregistre lit le compte d une cle d appareil',r.ok?J(r.ok):code(r),J([chief.account]));
  r=await attempt(()=>s.accountOf(P(99)));test('R4-2','Cle inconnue : aucun compte',r.ok?J(r.ok):code(r),'[]');
  r=await attempt(()=>s.accountOf(P(11)));test('R4-3','Une cle de recuperation n est pas une cle d appareil',r.ok?J(r.ok):code(r),'[]');
  test('R4-4','Un compte ordinaire ne peut pas interroger',code(await attempt(()=>chief.a.accountOf(plain.key))),'forbidden');
  test('R4-5','Un appelant anonyme est refuse',code(await attempt(()=>anon.accountOf(plain.key))),'unauthenticated');
  // ----- isAdmin -----
  r=await attempt(()=>s.isAdmin(admin));test('R4-6','Le service reconnait l administrateur',r.ok!==undefined?r.ok:code(r),true);
  r=await attempt(()=>s.isAdmin(chief.key));test('R4-7','Un chef d agence n est pas administrateur',r.ok!==undefined?r.ok:code(r),false);
  ok(await e.proposeAdmin(P(40)));r=await attempt(()=>s.isAdmin(P(40)));test('R4-8','Un administrateur propose mais non accepte ne l est pas',r.ok!==undefined?r.ok:code(r),false);ok(await e.cancelAdminProposal());
  test('R4-9','Un compte ordinaire ne peut pas demander qui est l administrateur',code(await attempt(()=>plain.a.isAdmin(admin))),'forbidden');
  // ----- agenciesBrief -----
  ok(await e.setHold(Bg,true,ok(await e.agency(Bg)).version));
  r=await attempt(()=>s.agenciesBrief([A,Bg,77n]));
  test('R4-10','Nom et etat de plusieurs agences ; une agence inconnue est omise',r.ok?r.ok.items.map(x=>x.name+':'+Object.keys(x.state)[0]).join(','):code(r),'Agence Alpha:active,Agence Beta:suspended');
  test('R4-11','Plus de 200 numeros : refuse',code(await attempt(()=>s.agenciesBrief(Array.from({length:201},(_,i)=>BigInt(i))))),'limit');
  test('R4-12','Un chef ne peut pas lire l etat d une autre agence par cette voie',code(await attempt(()=>chief.a.agenciesBrief([Bg]))),'forbidden');
  r=await attempt(()=>s.accountsExist([chief.account,9999n,plain.account,0n]));
  test('R4-18','Existence de plusieurs comptes, une reponse par numero et dans l ordre ; un numero futur n existe pas',r.ok?r.ok.join(','):code(r),'true,false,true,false');
  test('R4-19','Plus de 200 numeros : refuse ; un compte ordinaire et un anonyme ne peuvent pas interroger',[code(await attempt(()=>s.accountsExist(Array.from({length:201},(_,i)=>BigInt(i))))),code(await attempt(()=>chief.a.accountsExist([1n]))),code(await attempt(()=>anon.accountsExist([1n])))].join(','),'limit,forbidden,unauthenticated');
  ok(await e.setService(svc,false));
  test('R4-13','Un service retire perd aussitot ces lectures',code(await attempt(()=>s.accountOf(chief.key))),'forbidden');ok(await e.setService(svc,true));
  // ----- Cles et administrateur remplaces -----
  {const dc=ok(await plain.a.issueDeviceCode()).code;ok(await actor(P(32)).redeem(dc));ok(await actor(P(32)).removeKey(plain.key));
   const o=await attempt(()=>s.accountOf(plain.key)),n=await attempt(()=>s.accountOf(P(32)));
   test('R4-14','Une cle retiree n a plus de compte ; la nouvelle cle porte le compte',J([o.ok,n.ok]),J([[],[plain.account]]));plain.a=actor(P(32))}
  {ok(await e.proposeAdmin(P(41)));ok(await actor(P(41)).acceptAdmin());const s2=actor(svc);
   const o=await attempt(()=>s2.isAdmin(admin)),n=await attempt(()=>s2.isAdmin(P(41)));
   test('R4-15','Apres transfert, l ancien administrateur ne l est plus ; le nouveau l est',J([o.ok,n.ok]),J([false,true]));
   ok(await actor(P(41)).proposeAdmin(admin));ok(await e.acceptAdmin())}
  {const c=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:c,wasm,arg:IDL.encode([IDL.Principal],[admin])});
   const a=pic.createActor({canisterId:c,idlFactory});a.setPrincipal(admin);ok(await a.restoreBegin(1n));
   test('R4-16','Pendant une reprise, les lectures de service sont indisponibles',[code(await attempt(()=>a.accountOf(P(10)))),code(await attempt(()=>a.isAdmin(admin))),code(await attempt(()=>a.agenciesBrief([1n])))].join(','),'unavailable,unavailable,unavailable');
   const an=pic.createActor({canisterId:c,idlFactory});test('R4-17','Pendant une reprise, la vitrine ne montre ni agence ni sequence',(r=>[r.total,r.items.length,r.changeSeq].join(','))(await an.publicAgencies({country:[],text:[],offset:0n,limit:10n})),'0,0,0')}
  // ----- Visite libre -----
  const q={country:[],text:[],offset:0n,limit:10n};const st=async()=>Object.fromEntries((await e.settings()).map(x=>[x.key,x.value]));
  test('VL-1','Au depart la visite libre est ouverte : un anonyme voit les agences actives',(await anon.publicAgencies(q)).total,1n);
  test('VL-2','Le reglage public.browse existe, a 1',(await st())['public.browse'],1n);
  test('VL-3','Une agence ne peut pas changer ce reglage',code(await chief.a.setSetting('public.browse',0n)),'forbidden');
  const set=code(await e.setSetting('public.browse',0n));test('VL-4','Le proprietaire ferme la visite libre',set,'ok');
  test('VL-5','Fermee : un anonyme ne voit plus la liste',(await anon.publicAgencies(q)).total,0n);
  test('VL-5b','Fermee : la reponse refusee ne montre pas la sequence du registre',(await anon.publicAgencies(q)).changeSeq,0n);
  test('VL-6','Fermee : un anonyme ne voit plus une fiche',J(await anon.publicAgency(A)),'[]');
  test('VL-7','Fermee : une cle sans compte ne voit rien',(await actor(P(98)).publicAgencies(q)).total,0n);
  test('VL-7b','Fermee : un inscrit recoit la vraie sequence',(await plain.a.publicAgencies(q)).changeSeq>0n,true);
  test('VL-7c','Fermee : une cle de recuperation seule n est pas un compte connecte, elle ne voit rien',J([(await actor(P(31)).publicAgencies(q)).total,(await actor(P(31)).publicAgency(A)).length]),J([0n,0]));
  test('VL-8','Fermee : un inscrit sans agence voit tout',(await plain.a.publicAgencies(q)).total,1n);
  test('VL-9','Fermee : un inscrit voit une fiche',(await plain.a.publicAgency(A)).length,1);
  test('VL-10','Fermee : le service enregistre lit encore',(await s.publicAgencies(q)).total,1n);
  test('VL-11','Fermee : les reglages restent lisibles par tous, pour que l ecran explique',(await anon.settings()).some(x=>x.key==='public.browse'&&x.value===0n),true);
  code(await e.setSetting('public.browse',1n));test('VL-12','Rouverte : un anonyme revoit la liste',(await anon.publicAgencies(q)).total,1n);
  // ----- Mise a jour depuis le module EN LIGNE (R3 45B) vers R4 45B -----
  if(!before&&!autre){
   const oldW=path.join(B,'ref/Entreprise-R3-45B.wasm'),newW=path.join(B,'essai-1c/Entreprise/build/Entreprise.wasm');
   if(sha(oldW)!=='0bcd259a394d396432ddd6714b1858d777f68e24880f781bf108b64773b8aa36')throw new Error('le module de depart n est pas celui du reseau d essai');
   const c=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:c,wasm:oldW,arg:IDL.encode([IDL.Principal],[admin])});
   const ac=p=>{const a=pic.createActor({canisterId:c,idlFactory});a.setPrincipal(p);return a};const E=ac(admin);
   ok(await E.setSetting('signup.free',1n));const ch=ac(P(50));const cA=ok(await ch.register());ok(await ch.setRecovery(P(51)));ok(await E.setSetting('signup.free',0n));
   const ag=ok(await E.registerAgency({name:'Agence Essai 1C',country:'CF',city:'Bangui',reference:'R-1',key:'E',validUntil:BigInt(t0+200*day)*1000000n}));
   ok(await E.activate(ag,ok(await E.agency(ag)).version));ok(await ch.acceptChief(ok(await E.proposeChief(ag,cA,'n'))));
   for(const [n,role] of [[60,{sales:null}],[61,{files:null}],[62,{files:null}]])ok(await ac(P(n)).redeem(ok(await ch.inviteMember(ag,role)).code));
   const pending=ok(await ch.inviteMember(ag,{sales:null})).code;ok(await E.setSetting('assistant.visitor',0n));
   const dump=async()=>{const o={meta:ok(await E.exportMeta())};for(const k of ['Accounts','Agencies','Members','Nominations','Policies','Events','Sponsors','Phones']){let off=0n,items=[];for(;;){const pg=ok(await E['export'+k](off,100n));items=items.concat(pg.items);off+=100n;if(off>=pg.total)break}o[k]=items}o.set=ok(await E.exportSettings());return J(o)};
   const st2=async()=>Object.fromEntries((await E.settings()).map(x=>[x.key,x.value]));const d1=await dump(),s1=await st2();
   console.log('Mise a jour',sha(oldW).slice(0,8),'→',sha(newW).slice(0,8));
   await pic.upgradeCanister({canisterId:c,sender:owner,wasm:newW,arg:IDL.encode([IDL.Principal],[admin]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});
   const d2=await dump(),s2=await st2();
   test('M4-1','Mise a jour R3 → R4 : toutes les donnees exportees et les reglages enregistres sont identiques',d1===d2,true);
   test('M4-2','Les 12 reglages gardent leur valeur (dont celui change avant) ; public.browse apparait a 1',Object.keys(s1).every(k=>s1[k]===s2[k])&&Object.keys(s2).length===13&&s2['public.browse']===1n&&s2['assistant.visitor']===0n&&s2['signup.free']===0n&&s2['phone.agencyConfirm']===0n,true);
   test('M4-3','Apres la mise a jour, la vitrine reste ouverte aux visiteurs',(await pic.createActor({canisterId:c,idlFactory}).publicAgencies(q)).total,1n);
   test('M4-4','Un code emis avant reste utilisable ; le proprietaire reste administrateur',code(await ac(P(63)).redeem(pending))+','+(await E.myAdmin()),'ok,true');
   ok(await E.setService(svc,true));test('M4-5','Les nouvelles lectures repondent apres la mise a jour',J(ok(await ac(svc).accountOf(P(50)))),J([cA]))}
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');
 if(before){if(fail===0){console.log('ANOMALIE : la reference R3 ne montre aucun ecart');process.exitCode=1}else console.log('Ecarts attendus sur la reference : '+fail)}else process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
