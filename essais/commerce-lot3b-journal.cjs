'use strict';
// LOT 3b : journal plein (annexe A15). Copie du service aux plafonds reduits, compilee ici seulement : MEME code, trois constantes changent.
// Actes du proprietaire (budget de l'administration) : retablir un avis, clore une reclamation, clore un dossier vendeur, enregistrer un agrement
// EXIGENT leur trace — refus sans effet partiel, compte pour l'alerte. Masquer un avis et retirer un agrement sont des retraits de surete : ils passent.
// Versements lus sous reclamation : budget des lectures, refus quand il est plein. Avis, reponses, signalements : journal du lot 3b, l'action passe
// et l'omission est comptee ; ce journal plein ne prive ni « Vendu » ni le proprietaire de leurs traces.
// node essais/commerce-lot3b-journal.cjs [--src=chemin d'une autre source du service]
const path=require('node:path');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const fsJ=require('node:fs'),osJ=require('node:os'),cpJ=require('node:child_process');
const srcJ=fsJ.readFileSync(process.argv.find(x=>x.startsWith('--src='))?.slice(6)||path.join(B,'Commerce/src/Commerce.mo'),'utf8');
const SUBJ=[['transient let MAX_CARE_ORD : Nat = 20_000;','transient let MAX_CARE_ORD : Nat = 3;'],['transient let MAX_EVENTS : Nat = 20_000; transient let MAX_SENSITIVE : Nat = 5_000;','transient let MAX_EVENTS : Nat = 20_000; transient let MAX_SENSITIVE : Nat = 3;'],['transient let MAX_READS : Nat = 20_000;','transient let MAX_READS : Nat = 2;']];
for(const [x] of SUBJ)if(srcJ.split(x).length!==2)throw new Error('constante du journal introuvable : '+x);
const tmpJ=fsJ.mkdtempSync(path.join(osJ.tmpdir(),'commerce-journal3b-'));fsJ.writeFileSync(path.join(tmpJ,'Commerce.mo'),SUBJ.reduce((v,[x,y])=>v.replace(x,y),srcJ));
cpJ.execFileSync(process.execPath,[path.join(B,'build.cjs'),'Commerce',path.join(tmpJ,'Commerce.mo'),tmpJ],{encoding:'utf8'});
const regW=path.join(B,'Entreprise/build/Entreprise.wasm'),comW=path.join(tmpJ,'Commerce.wasm');
const regIdl=require(path.join(B,'Entreprise/build/Entreprise.idl.cjs')).idlFactory,comIdl=require(path.join(B,'Commerce/build/Commerce.idl.cjs')).idlFactory;
const P=n=>{const b=new Uint8Array(32);b[0]=n;b[3]=6;return Principal.selfAuthenticating(b)};
const admin=P(2),owner=P(1),t0=Date.parse('2027-01-01T00:00:00Z'),day=86400000;
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?v+'n':v);
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];
const ok=r=>{if(!(r&&'ok' in r))throw new Error('preparation : '+J(r));return r.ok};
let pass=0,fail=0;const test=(id,label,value,expected)=>{const g=String(value)===String(expected);g?pass++:fail++;console.log((g?'PASS ':'FAIL ')+id+' '+label+' → '+String(value)+(g?'':' (attendu '+expected+')'))};
(async()=>{
 const server=await PocketIcServer.start();let pic;
 try{
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  const reg=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:reg,wasm:regW,arg:IDL.encode([IDL.Principal],[admin])});
  const com=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:com,wasm:comW,arg:IDL.encode([IDL.Principal],[reg])});
  const R=p=>{const a=pic.createActor({canisterId:reg,idlFactory:regIdl});a.setPrincipal(p);return a};
  const filtre=a=>new Proxy(a,{get:(t,m)=>typeof t[m]!=='function'||m==='setPrincipal'?t[m]:async(...x)=>{try{return await t[m](...x)}catch(e){if(String(e&&e.message).includes('canister_inspect_message'))return {err:{filtre:null}};throw e}}});
  const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return filtre(a)};
  const anonyme=filtre(pic.createActor({canisterId:com,idlFactory:comIdl}));
  const settle=async(ms=0)=>{if(ms)await pic.advanceTime(ms);for(let i=0;i<10;i++)await pic.tick()};
  const e=R(admin);
  const person=async n=>{const a=R(P(n));const account=ok(await a.register());ok(await a.setRecovery(P(n+1)));return {key:P(n),account}};
  const chiefA=await person(10),chiefB=await person(20),salesA=await person(30),filesA=await person(40),prov=await person(50),acctA=await person(60),logA=await person(64);
  const mk=async(name,key,c)=>{const ag=ok(await e.registerAgency({name,country:'CF',city:'Bangui',reference:'R-'+key,key,validUntil:BigInt(t0+200*day)*1000000n}));
   ok(await e.activate(ag,ok(await e.agency(ag)).version));ok(await R(c.key).acceptChief(ok(await e.proposeChief(ag,c.account,'n-'+key))));return ag};
  const A=await mk('Agence Alpha','A',chiefA),Bg=await mk('Agence Beta','B',chiefB);
  for(const [m,role] of [[salesA,'sales'],[filesA,'files'],[acctA,'accounting'],[logA,'logistics']])ok(await R(chiefA.key).setMember(A,m.account,{[role]:null},0n));
  const charte=ok(await e.publishPolicy('Charte fictive','empreinte-fictive-1'));ok(await R(chiefA.key).acceptPolicy(A,charte));ok(await R(chiefB.key).acceptPolicy(Bg,charte));
  ok(await e.setService(com,true));await settle(21_000);
  const sA={agency:A},sB={agency:Bg},sP={provider:prov.account};
  const chef=C(chiefA.key),vente=C(salesA.key),dossiers=C(filesA.key),compta=C(acctA.key),logi=C(logA.key),autre=C(chiefB.key),prop=C(admin);
  const hot=(name,city,lat,lon)=>({name,city:{[city]:null},gps:[{latE6:lat,lonE6:lon}],declaredDistanceM:[],about:'fictif'});
  const hM=ok(await vente.createHotel(sA,'hM',hot('Hotel Essai La Mecque','makkah',21_419_000n,39_826_206n)));
  const hD=ok(await vente.createHotel(sA,'hD',hot('Hotel Essai Medine','madinah',24_470_000n,39_611_100n)));
  const hLibre=ok(await vente.createHotel(sA,'hL',hot('Hotel Essai Non Cite','makkah',21_420_000n,39_826_206n)));
  ok(await chef.setPaymentInfo(sA,0n,'PAIEMENT-FICTIF-70000001'));
  const prix=(beds,p)=>({beds:beds==null?[]:[beds],priceXaf:p,breakdown:[]});
  const opt=(label,hotels,prices)=>({id:[],optionLabel:label,hotels,prices,bedsMax:[]});
  const sej={kind:{omra:null},rubric:{lodging:null},tier:[],title:'Sejour Essai',about:'offre fictive',departure:[20270301],return:[20270315],depositXaf:[100_000n],
   options:[opt('La Mecque et Medine',[hM,hD],[prix(2,500_000n),prix(4,300_000n)]),opt('La Mecque seule',[hM],[prix(null,200_000n)])]};
  const o1=ok(await vente.createOffer(sA,'sej',sej));ok(await vente.setPlaces(o1,hM,1n,40n));ok(await vente.setPlaces(o1,hD,1n,30n));ok(await vente.publishOffer(o1,1n));
  const o2=ok(await vente.createOffer(sA,'sej2',{...sej,title:'Sejour Essai Deux'}));ok(await vente.setPlaces(o2,hM,1n,5n));ok(await vente.setPlaces(o2,hD,1n,5n));ok(await vente.publishOffer(o2,1n));
  await settle(21_000);
  ok(await e.setSetting('public.browse',1n));await settle(21_000);
  const ps=[];for(let i=0;i<5;i++)ps.push(await person(70+10*i));const [p1,p2,p3,p4,p5]=ps;
  const OV=async(o=o1)=>ok(await chef.sellerOffers(sA,0n,50n)).items.find(x=>x.id===o).version;
  const dem=async tag=>({offer:o1,option:2n,offerVersion:await OV(),beds:[],travelers:[{name:'MARQUEUR-'+tag,gender:{man:null}}],couples:0,contact:'+236 70 00 00 01',note:''});
  const reserver=async(k,key)=>ok(await C(k.key).reserve(key,await dem(key)));
  const vendre=async(k,key,paye=0n)=>{const id=await reserver(k,key);ok(await vente.markSold(id,1n,paye));return id};
  const RV=async(k,id)=>ok(await C(k.key).myReservation(id));
  const avis=(rating,displayName)=>({rating,comment:'Avis fictif',displayName});
  const omis=async()=>ok(await prop.status()).unlogged;
  const droit=async(k,id)=>(r=>r.open.length?Object.keys(r.open[0])[0]:'permis')(ok(await C(k.key).claimRight(id)));
  const r1=await vendre(p1,'r1',10_000n),r2=await vendre(p2,'r2'),r3=await vendre(p3,'r3'),r4=await reserver(p4,'r4');
  const u0=await omis();

  // ===== Journal du lot 3b (trois lignes ordinaires) =====
  ok(await C(p1.key).postReview(r1,0n,avis(5,'Awa')));ok(await C(p2.key).postReview(r2,0n,avis(2,'Binta')));
  const l=ok(await vente.sellerReviews(sA,0n,50n)).items;const a1=l.find(x=>x.displayName==='Awa').id,a2=l.find(x=>x.displayName==='Binta').id;
  ok(await C(p3.key).reportReview(a1,'Motif fictif'));
  test('Y-1','Journal du lot 3b plein (3 lignes) : un avis, une reponse, un signalement et l ouverture d un dossier vendeur PASSENT ; chaque omission est comptee pour l alerte du proprietaire',
   [code(await C(p3.key).postReview(r3,0n,avis(4,'Cisse'))),code(await vente.replyReview(a1,1n,'Merci (fictif)')),code(await C(p4.key).reportReview(a2,'Motif fictif')),code(await chef.openSellerCase(r3,'k1','Dossier fictif')),await omis()-u0,ok(await vente.sellerReviews(sA,0n,50n)).total].join(','),'ok,ok,ok,ok,4,3');
  test('Y-2','Ce journal plein ne touche pas les autres : « Vendu » passe encore, sans omission de plus',[code(await vente.markSold(r4,1n,0n)),await omis()-u0].join(','),'ok,4');

  // ===== Actes du proprietaire (trois lignes au budget de l administration) =====
  ok(await C(p1.key).openClaim(r1,(await RV(p1,r1)).version,'Reclamation fictive 1'));ok(await C(p2.key).openClaim(r2,(await RV(p2,r2)).version,'Reclamation fictive 2'));
  test('Y-3','Tant qu il reste de la place : masquer, retablir et clore une reclamation passent (trois lignes, budget plein ensuite)',
   [J(await prop.setReviewHidden(a1,2n,true,'Masquage fictif')),J(await prop.setReviewHidden(a1,3n,false,'Retablissement fictif')),code(await prop.closeClaim(r1,(await RV(p1,r1)).version,'Conclusion fictive')),await omis()-u0].join(' | '),J({ok:3n})+' | '+J({ok:4n})+' | ok | 4');
  test('Y-4','Budget plein : MASQUER passe toujours, meme sans version lue (retrait de surete), l omission est comptee ; l avis sort bien de la liste publique',
   [J(await prop.setReviewHidden(a2,0n,true,'Masquage fictif')),await omis()-u0,ok(await anonyme.publicReviews({seller:[],offer:[]},0n,50n)).items.some(x=>x.id===a2)].join(' | '),J({ok:2n})+' | 5 | false');
  test('Y-5','Budget plein : RETABLIR est refuse (unavailable) ; l avis reste masque, sa version ne bouge pas ; le refus est compte',
   [code(await prop.setReviewHidden(a2,2n,false,'Retablissement fictif')),(x=>x.hidden+'/'+x.version)(ok(await vente.sellerReviews(sA,0n,50n)).items.find(x=>x.id===a2)),await omis()-u0].join(' | '),'unavailable | true/2 | 6');
  {const v=(await RV(p2,r2)).version;
   test('Y-6','Budget plein : CLORE une reclamation est refuse ; elle reste ouverte, la version de la reservation ne bouge pas, aucun dossier clos de plus ; le refus est compte',
    [code(await prop.closeClaim(r2,v,'Conclusion fictive')),await droit(p2,r2),(await RV(p2,r2)).version===v,ok(await prop.closedClaims(0n,50n)).total,await omis()-u0].join(' | '),'unavailable | alreadyOpen | true | 1 | 7')}
  {const k=ok(await prop.sellerCases(true,0n,50n)).items[0];
   const etatK=async()=>{for(const ouvert of [true,false]){const x=ok(await prop.sellerCases(ouvert,0n,50n)).items.find(y=>y.id===k.id);if(x)return (ouvert?'ouvert':'clos')+'/'+x.version}return 'absent'};
   test('Y-7','Budget plein : CLORE un dossier vendeur est refuse ; il reste ouvert, version inchangee',
    [code(await prop.closeSellerCase(k.id,k.version,'Conclusion fictive')),await etatK(),await omis()-u0].join(' | '),'unavailable | ouvert/1 | 8')}
  const AGR={country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231};
  test('Y-8','Budget plein : ENREGISTRER un agrement Hajj est refuse, rien n est ecrit (version 0, aucun agrement) ; le RETRAIT, lui, passe toujours',
   [code(await prop.setHajjApproval(A,0n,AGR)),(s=>s.version+'/'+s.approval.length)(ok(await prop.sellerHajjApproval(A))),J(await prop.setHajjApproved(A,0n,false)),await omis()-u0].join(' | '),'unavailable | 0/0 | '+J({ok:1n})+' | 10');

  // ===== Lectures du proprietaire (deux lignes au budget des lectures) =====
  test('Y-9','Versements lus sous reclamation : deux lectures tracees passent, la troisieme est refusee (unavailable) et comptee',
   [code(await prop.claimLedger(r2)),code(await prop.claimLedger(r2)),code(await prop.claimLedger(r2)),await omis()-u0].join(','),'ok,ok,unavailable,11');
 }finally{if(pic)await pic.tearDown();await server.stop();fsJ.rmSync(tmpJ,{recursive:true,force:true})}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
