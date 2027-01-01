'use strict';
// Service Commerce, LOT 2 : journal plein (decision du proprietaire du 31 decembre 2026, 23 h 57). Une action qui exige une trace est REFUSEE
// si la trace ne peut pas etre ecrite. Depuis la reprise du lot 1 (S2), le journal a trois budgets separes : les lectures du proprietaire prennent
// leur trace sur le budget de l'administration. Le service est compile ici avec 150 evenements ordinaires (au lieu de 20 000) et 6 de l'administration (au lieu de 5 000).
// DEUX canisters reels sous PocketIC : le registre R4 et Commerce. Identites, agences, hotels et offres fictifs.
// node essais/commerce-lot2-journal.cjs
const path=require('node:path');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const fsJ=require('node:fs'),osJ=require('node:os'),cpJ=require('node:child_process');
// --src=chemin : rejouer sur une autre source du service (copie fautive de commerce-lot2-fautif.cjs).
const srcJ=fsJ.readFileSync(process.argv.find(x=>x.startsWith('--src='))?.slice(6)||path.join(B,'Commerce/src/Commerce.mo'),'utf8');const SUBJ=[['transient let MAX_EVENTS : Nat = 20_000;','transient let MAX_EVENTS : Nat = 150;'],['transient let MAX_SENSITIVE : Nat = 5_000;','transient let MAX_SENSITIVE : Nat = 6;']];
for(const [x] of SUBJ)if(srcJ.split(x).length!==2)throw new Error('constante du journal introuvable : '+x);
const tmpJ=fsJ.mkdtempSync(path.join(osJ.tmpdir(),'commerce-journal-'));fsJ.writeFileSync(path.join(tmpJ,'Commerce.mo'),SUBJ.reduce((v,[x,y])=>v.replace(x,y),srcJ));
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
  // Un message refuse par le filtre d'entree du service (avant toute acceptation, sans cout pour lui) est note « filtre ».
  const filtre=a=>new Proxy(a,{get:(t,m)=>typeof t[m]!=='function'||m==='setPrincipal'?t[m]:async(...x)=>{try{return await t[m](...x)}catch(e){if(String(e&&e.message).includes('canister_inspect_message'))return {err:{filtre:null}};throw e}}});
  const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return filtre(a)};
  const anonyme=filtre(pic.createActor({canisterId:com,idlFactory:comIdl}));
  // Le temps n'avance que sur ordre. settle : avance, puis laisse la minuterie de Commerce relire le registre.
  const settle=async(ms=0)=>{if(ms)await pic.advanceTime(ms);for(let i=0;i<10;i++)await pic.tick()};
  const e=R(admin);
  const person=async n=>{const a=R(P(n));const account=ok(await a.register());ok(await a.setRecovery(P(n+1)));return {key:P(n),account}};
  const chiefA=await person(10),chiefB=await person(20),salesA=await person(30),filesA=await person(40),prov=await person(50),stranger=await person(60);
  const mk=async(name,key,c)=>{const ag=ok(await e.registerAgency({name,country:'CF',city:'Bangui',reference:'R-'+key,key,validUntil:BigInt(t0+200*day)*1000000n}));
   ok(await e.activate(ag,ok(await e.agency(ag)).version));ok(await R(c.key).acceptChief(ok(await e.proposeChief(ag,c.account,'n-'+key))));return ag};
  const A=await mk('Agence Alpha','A',chiefA),Bg=await mk('Agence Beta','B',chiefB);
  ok(await R(chiefA.key).setMember(A,salesA.account,{sales:null},0n));ok(await R(chiefA.key).setMember(A,filesA.account,{files:null},0n));
  const charte=ok(await e.publishPolicy('Charte fictive','empreinte-fictive-1'));ok(await R(chiefA.key).acceptPolicy(A,charte));ok(await R(chiefB.key).acceptPolicy(Bg,charte));
  ok(await e.setService(com,true));await settle(21_000);
  const sA={agency:A},sB={agency:Bg},sP={provider:prov.account};
  const hot=(name,city,lat,lon)=>({name,city:{[city]:null},gps:[{latE6:lat,lonE6:lon}],declaredDistanceM:[],about:'fictif'});
  const hM=ok(await C(salesA.key).createHotel(sA,'hM',hot('Hotel Essai La Mecque','makkah',21_419_000n,39_826_206n)));
  const hD=ok(await C(salesA.key).createHotel(sA,'hD',hot('Hotel Essai Medine','madinah',24_470_000n,39_611_100n)));
  const hLibre=ok(await C(salesA.key).createHotel(sA,'hL',hot('Hotel Essai Non Cite','makkah',21_420_000n,39_826_206n)));
  const hB=ok(await C(chiefB.key).createHotel(sB,'hB',hot('Hotel Beta','makkah',21_421_000n,39_826_206n)));
  const hB2=ok(await C(chiefB.key).createHotel(sB,'hB2',hot('Hotel Beta Medine','madinah',24_469_000n,39_611_100n)));
  const hv=async(s,k,id)=>ok(await C(k).sellerHotels(s,0n,50n)).items.find(x=>x.id===id).version;
  ok(await C(chiefA.key).addHotelPhoto(hM,await hv(sA,chiefA.key,hM),'image/jpeg',(b=>{b.set([0xFF,0xD8,0xFF]);return b})(new Uint8Array(1500).fill(9))));
  ok(await C(chiefA.key).setPaymentInfo(sA,0n,'PAIEMENT-FICTIF-70000001'));
  const prix=(beds,p,br=[])=>({beds:beds==null?[]:[beds],priceXaf:p,breakdown:br});
  const det=p=>[{rubric:{ticket:null},amountXaf:600_000n},{rubric:{lodging:null},amountXaf:p-700_000n},{rubric:{visa:null},amountXaf:100_000n}];
  const opt=(label,hotels,prices,id)=>({id:id==null?[]:[id],optionLabel:label,hotels,prices,bedsMax:[]});
  const omra={kind:{omra:null},rubric:{package:null},tier:[],title:'Omra Essai Ramadan',about:'offre fictive',departure:[20270301],return:[20270315],depositXaf:[300_000n],
   options:[opt('La Mecque et Medine',[hM,hD],[prix(2,1_500_000n,det(1_500_000n)),prix(4,1_200_000n,det(1_200_000n))]),opt('La Mecque seule',[hM],[prix(null,900_000n,det(900_000n))])]};
  const mine=async(k,s,id)=>ok(await C(k).sellerOffers(s,0n,50n)).items.find(x=>x.id===id);
  const places=o=>o.places.map(l=>l.hotel+':'+l.places+':v'+l.version).join(' ');


  // ----- Preparation : une offre d'hebergement Omra a deux options, une offre de visa sans hotel, trois pelerins -----
  const sej={kind:{omra:null},rubric:{lodging:null},tier:[],title:'Sejour Essai',about:'offre fictive',departure:[20270301],return:[20270315],depositXaf:[100_000n],
   options:[opt('La Mecque et Medine',[hM,hD],[prix(2,500_000n),prix(4,300_000n)]),opt('La Mecque seule',[hM],[prix(null,200_000n)])]};
  const o1=ok(await C(salesA.key).createOffer(sA,'sej',sej));ok(await C(salesA.key).setPlaces(o1,hM,1n,10n));ok(await C(salesA.key).setPlaces(o1,hD,1n,3n));ok(await C(salesA.key).publishOffer(o1,1n));
  const visa=ok(await C(salesA.key).createOffer(sA,'visa',{kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa Essai',about:'fictif',departure:[],return:[],depositXaf:[],options:[opt('Visa',[],[prix(null,100_000n)])]}));ok(await C(salesA.key).publishOffer(visa,1n));
  await settle(21_000);
  const p1=await person(70),p2=await person(80),p3=await person(90);
  const pl=async()=>places(await mine(chiefA.key,sA,o1)).replace(/:v\d+/g,'');
  const lv=async h=>(await mine(chiefA.key,sA,o1)).places.find(l=>l.hotel===h).version;
  const trav=n=>Array.from({length:n},(_,i)=>({name:'Voyageur Fictif '+(i+1),gender:i%2?{woman:null}:{man:null}}));
  const ov=async(o=o1)=>(await mine(chiefA.key,sA,o)).version;let OV=await ov();   // version de l'offre vue par le pelerin
  const dem=(n,option=1n,beds=[2],extra={})=>({offer:o1,option,offerVersion:OV,beds,travelers:trav(n),couples:0,contact:'+236 70 00 00 0'+n,note:'',...extra});
  const res=async(k,id)=>ok(await C(k).myReservation(id));const st=r=>Object.keys(r.status)[0];
  const jpg=(b=>{b.set([0xFF,0xD8,0xFF]);return b})(new Uint8Array(1200).fill(5));


  const r1=ok(await C(p1.key).reserve('k1',dem(1)));ok(await C(p1.key).setProof(r1,1n,'image/jpeg',jpg));ok(await C(p1.key).openClaim(r1,2n,'Reclamation fictive'));
  test('J-1','Journal non plein : le proprietaire lit le dossier et la preuve, chaque lecture laisse une trace',[code(await C(admin).claimReservation(r1)),code(await C(admin).proof(r1))].join(','),'ok,ok');
  {const e0=ok(await C(admin).status()).events;const L=await C(admin).claims(0n,10n);
   test('J-1b','Journal non plein : la liste des reclamations est servie au proprietaire, avec une trace',[code(L),L.ok&&L.ok.total,ok(await C(admin).status()).events-e0].join(','),'ok,1,1')}
  let v=(await mine(chiefA.key,sA,o1)).places.find(l=>l.hotel===hM).version,n=0;
  while(ok(await C(admin).status()).unlogged===0n&&n<400){ok(await C(salesA.key).setPlaces(o1,hM,v,10n));v++;n++}
  const sOrd=ok(await C(admin).status());
  test('J-2','Le quota ordinaire est plein : des evenements ordinaires ne sont plus consignes, et le proprietaire le voit',[n<400,sOrd.unlogged>0n].join(','),'true,true');
  {const L=await C(admin).claims(0n,10n);
   test('J-2b','Budgets separes : quota ordinaire plein, la lecture du proprietaire est encore servie ET tracee (budget de l administration)',[code(L),ok(await C(admin).status()).events-sOrd.events].join(','),'ok,1')}
  // Le budget de l'administration (6 dans cette copie) : 3 lectures en J-1 et J-1b, 1 en J-2b, encore 2 pour le remplir.
  test('J-2c','Les deux dernieres places du budget de l administration sont prises par deux lectures tracees',[code(await C(admin).claims(0n,10n)),code(await C(admin).claimReservation(r1))].join(','),'ok,ok');
  const s1=ok(await C(admin).status());
  test('J-3','Journal plein : la lecture d un dossier de reclamation par le proprietaire est REFUSEE, pas servie sans trace',code(await C(admin).claimReservation(r1)),'unavailable');
  test('J-4','Journal plein : la lecture de la preuve par le proprietaire est refusee aussi',code(await C(admin).proof(r1)),'unavailable');
  test('J-4b','Journal plein : la LISTE des reclamations est refusee aussi au proprietaire, elle n est pas servie sans trace',code(await C(admin).claims(0n,10n)),'unavailable');
  test('J-5','Le pelerin et le vendeur, qui n ont pas besoin de trace pour leur propre dossier, lisent toujours',[code(await C(p1.key).proof(r1)),code(await C(salesA.key).proof(r1)),code(await C(p1.key).myReservation(r1))].join(','),'ok,ok,ok');
  test('J-6','Aucune trace de lecture n a ete ajoutee apres le refus : le journal n a pas grandi',ok(await C(admin).status()).events,s1.events);
  test('J-7','Alerte du proprietaire sans place libre au journal : chacun des trois refus est compte dans « unlogged » de status',ok(await C(admin).status()).unlogged-s1.unlogged,3);
  {const e1=ok(await C(admin).status()).events;const r=await C(chiefA.key).setPaymentInfo(sA,1n,'PAIEMENT-FICTIF-70000002');
   test('J-8','Budget des paiements independant : quota ordinaire et budget de l administration pleins, l agence change encore ses moyens de paiement, avec sa trace',[code(r),ok(await C(admin).status()).events-e1].join(','),'ok,1')}
 }finally{if(pic)await pic.tearDown();await server.stop();fsJ.rmSync(tmpJ,{recursive:true,force:true})}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
