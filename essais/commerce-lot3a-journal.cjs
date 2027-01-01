'use strict';
// LOT 3a : journal plein (annexe A15). Le suivi a son journal a lui, avec deux budgets : les traces OBLIGATOIRES (versement, contre-ecriture) et
// les traces ordinaires. Copie du service aux plafonds reduits, compilee ici seulement : MEME code, deux constantes changent.
// Un versement ou une contre-ecriture sans trace possible est refuse, sans effet partiel, et compte pour l'alerte. Liberer un lit passe toujours.
// Le journal des lots 1 et 2 n'est pas touche : « Vendu » et les actes du proprietaire passent encore.
// node essais/commerce-lot3a-journal.cjs [--src=chemin d'une autre source du service]
const path=require('node:path');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const fsJ=require('node:fs'),osJ=require('node:os'),cpJ=require('node:child_process');
const srcJ=fsJ.readFileSync(process.argv.find(x=>x.startsWith('--src='))?.slice(6)||path.join(B,'Commerce/src/Commerce.mo'),'utf8');
const SUBJ=[['transient let MAX_TRACK_MUST : Nat = 20_000;','transient let MAX_TRACK_MUST : Nat = 3;'],['transient let MAX_TRACK_ORD : Nat = 20_000;','transient let MAX_TRACK_ORD : Nat = 4;']];
for(const [x] of SUBJ)if(srcJ.split(x).length!==2)throw new Error('constante du journal introuvable : '+x);
const tmpJ=fsJ.mkdtempSync(path.join(osJ.tmpdir(),'commerce-journal3a-'));fsJ.writeFileSync(path.join(tmpJ,'Commerce.mo'),SUBJ.reduce((v,[x,y])=>v.replace(x,y),srcJ));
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
  const p1=await person(70),p2=await person(80),p3=await person(90),p4=await person(100);
  const OV=async(o=o1)=>ok(await chef.sellerOffers(sA,0n,50n)).items.find(x=>x.id===o).version;
  // Voyageurs fictifs, avec un marqueur par reservation pour les controles de confidentialite.
  const T=(tag,genres)=>genres.split('').map((g,i)=>({name:'MARQUEUR-'+tag+'-'+(i+1),gender:g==='H'?{man:null}:{woman:null}}));
  const dem=async(tag,genres,option,beds,couples=0,offer=o1)=>({offer,option,offerVersion:await OV(offer),beds,travelers:T(tag,genres),couples,contact:'+236 70 00 00 01',note:''});
  const vendre=async(k,key,d,paye)=>{const id=ok(await C(k.key).reserve(key,d));ok(await vente.markSold(id,1n,paye));return id};
  const SF=async(who,id)=>ok(await who.sellerFile(id));const MF=async(k,id)=>ok(await C(k.key).myFile(id));
  const pay=(amount,note='')=>({amountXaf:amount,paidOn:20270105,method:{cash:null},note});
  const blk=x=>x.length?Object.keys(x[0])[0]:'permis';

  ok(await prop.setPlanModel(0n,{docs:[{id:[],title:'Passeport'}],steps:[{id:[],title:'Visa obtenu',required:true}]}));   // piece 1, case 2 ; trace prise sur le budget du proprietaire, pas sur celui du suivi
  const r1=await vendre(p1,'r1',await dem('UN','HH',1n,[2],0),0n),r2=ok(await C(p2.key).reserve('r2',await dem('DEUX','H',2n,[])));
  const ts=async()=>(s=>s.events+'/'+s.eventsMax+' omis '+s.unlogged)(ok(await prop.trackStatus()));
  test('J3-1','Depart : journal du suivi vide, 7 lignes au plus dans cette copie (3 obligatoires, 4 ordinaires)',await ts(),'0/7 omis 0');
  const ids=[];for(let i=0;i<3;i++)ids.push(ok(await vente.addPayment(r1,'v'+i,BigInt(i),pay(100_000n))));
  let F=await SF(vente,r1);const alerte=async()=>ok(await prop.status()).unlogged;
  test('J3-2','Trois versements : trois traces obligatoires',[await ts(),F.ledger.paidXaf,F.ledger.payments.length].join(' | '),'3/7 omis 0 | 300000 | 3');
  {const a=await vente.addPayment(r1,'v3',F.ledger.version,pay(100_000n));const G=await SF(vente,r1);
   test('J3-3','Budget obligatoire plein : le quatrieme versement est refuse (unavailable), SANS effet partiel — ni ligne, ni recu, ni version — et le refus compte pour l alerte du proprietaire',[code(a),G.ledger.payments.length,G.ledger.paidXaf,G.ledger.version===F.ledger.version,await ts(),await alerte(),ok(await C(p1.key).myBox(0n,50n)).items.filter(x=>'receipt' in x.kind).length].join(' | '),'unavailable | 3 | 300000 | true | 3/7 omis 1 | 1 | 3')}
  {const a=await chef.reversePayment(r1,ids[0],F.ledger.version,'correction fictive');const G=await SF(vente,r1);
   test('J3-4','Une contre-ecriture sans trace possible est refusee de meme, rien ne change',[code(a),G.ledger.paidXaf,G.ledger.payments[0].reversedAt.length,G.ledger.version===F.ledger.version,await ts()].join(' | '),'unavailable | 300000 | 0 | true | 3/7 omis 2')}
  const room=ok(await logi.createRoom(o1,'c1',{hotel:hM,name:'Chambre 201',beds:2}));ok(await logi.assignBed(room,1n,r1,0n,0n,1));ok(await logi.setStep(r1,0n,2n,true,''));ok(await dossiers.setDocState(r1,0n,0n,1n,{received:null},''));
  test('J3-5','Quatre actes ordinaires du suivi : quatre traces, le journal de cette copie est plein',await ts(),'7/7 omis 2');
  {const a=await logi.assignBed(room,2n,r1,1n,0n,2),b=await logi.unassignBed(r1,0n,hM,1n);const G=await SF(logi,r1);
   test('J3-6','Journal ordinaire plein : affecter et LIBERER un lit passent toujours ; les omissions sont comptees',[code(a),code(b),G.placements.filter(p=>p.spot.length).length,await ts(),await alerte()].join(' | '),'ok | ok | 1 | 7/7 omis 4 | 4')}
  {const a=await vente.markSold(r2,1n,0n);const v=(await anonyme.settings()).find(x=>x.key==='places.max').version;const b=await prop.setSetting('places.max',v,9_000n);
   const x=ok(await C(p1.key).myReservation(r1));const c=await C(p1.key).cancelReservation(r1,x.version,'Voyage reporte (fictif)');const G=await SF(logi,r1);
   test('J3-7','Le journal des lots 1 et 2 n est pas touche : « Vendu », un reglage du proprietaire et une annulation passent ; la vente annulee libere son dernier lit',[code(a),code(b),code(c),G.placements.filter(p=>p.spot.length).length].join(' | '),'ok | ok | ok | 0')}
 }finally{if(pic)await pic.tearDown();await server.stop();fsJ.rmSync(tmpJ,{recursive:true,force:true})}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
