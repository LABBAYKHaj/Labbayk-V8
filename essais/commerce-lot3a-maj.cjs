'use strict';
// LOT 3a : MISE A JOUR depuis le module du lot 2 (backend/ref/Commerce-lot2.wasm, d3dde551…), donnees conservees.
// Des ventes faites AVANT la mise a jour : montant positif, montant nul, vente annulee, simple demande. Apres la mise a jour : rien n'est perdu,
// rien n'est invente ; le montant saisi a « Vendu » est repris exactement une fois, sans date ni moyen ; le plan est copie a la premiere lecture.
// node essais/commerce-lot3a-maj.cjs [--wasm=chemin du module d'arrivee]
const path=require('node:path');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const regW=path.join(B,'Entreprise/build/Entreprise.wasm'),newW=process.argv.find(x=>x.startsWith('--wasm='))?.slice(7)||path.join(B,'Commerce/build/Commerce.wasm'),comW=path.join(B,'ref/Commerce-lot2.wasm');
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

  // ===== Avant la mise a jour : module du lot 2 =====
  const lot2=code(await chef.trackStatus().catch(()=>({err:{absente:null}})));
  const avec=await vendre(p1,'avec',await dem('AVEC','HF',1n,[2],1),200_000n),zero=await vendre(p2,'zero',await dem('ZERO','H',2n,[]),0n);
  const annulee=await vendre(p3,'annulee',await dem('ANNULEE','H',2n,[]),100_000n);ok(await C(p3.key).cancelReservation(annulee,2n,'Voyage reporte (fictif)'));
  const simple=ok(await C(p4.key).reserve('simple',await dem('SIMPLE','H',2n,[])));
  const pv=(await anonyme.settings()).find(x=>x.key==='places.max').version;ok(await prop.setSetting('places.max',pv,777n));
  const photo=async()=>J([ok(await C(p1.key).myReservations(0n,50n)),ok(await C(p2.key).myReservations(0n,50n)).items,ok(await C(p3.key).myReservations(0n,50n)).items,ok(await C(p4.key).myReservations(0n,50n)).items,ok(await chef.sellerOffers(sA,0n,50n)).items,ok(await chef.sellerHotels(sA,0n,50n)).items,(await anonyme.settings()).filter(x=>!/^(payments|plan|rooms|dashboard|couples|review|reports|claim|sellerCases)\./.test(x.key))]);
  const avant=await photo();const soldAt=ok(await C(p1.key).myReservation(avec)).soldAt[0];
  test('M-0','Le module de depart est bien celui du lot 2 : il n a aucune methode de suivi (son filtre d entree refuse l appel)',lot2,'filtre');
  for(let i=0;i<6;i++)await pic.tick();
  await pic.upgradeCanister({canisterId:com,sender:owner,wasm:newW,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});await settle(21_000);
  // ===== Apres la mise a jour =====
  test('M-1','Reservations, offres, places, hotels et reglages des lots 1 et 2 conserves a l identique',await photo()===avant,true);
  test('M-2','La mise a jour n invente rien : aucun versement, aucun plan, aucune chambre tant que personne n a lu',(s=>[s.payments,s.plans,s.rooms,s.unlogged].join('/'))(ok(await prop.trackStatus())),'0/0/0/0');
  // Le proprietaire regle son modele apres la mise a jour, avant la premiere lecture d un dossier.
  ok(await prop.setPlanModel(0n,{docs:[{id:[],title:'Passeport'}],steps:[{id:[],title:'Visa obtenu',required:true}]}));
  test('M-3','Tableau de bord avant toute lecture de dossier : le montant saisi a « Vendu » compte deja, ventes actives seulement',(d=>[d.activeSales,d.cancelledSales,d.openRequests,d.receivedXaf,d.dueXaf].join(','))(ok(await compta.dashboard(sA))),'2,1,1,200000,1000000');
  {const f=await SF(vente,avec),g=await SF(vente,avec),l=f.ledger.payments;
   test('M-4','Vente anterieure avec 200 000 saisis : reprise exactement une fois, datee de la vente, sans date de paiement ni moyen inventes, avec un recu',[l.length,g.ledger.payments.length,l[0].amountXaf,l[0].atSale,l[0].at===soldAt,l[0].paidOn.length,l[0].method.length,/^LBR-[A-HJ-NP-Z2-9]{12}$/.test(l[0].receipt),g.ledger.paidXaf,g.ledger.dueXaf,J(g.ledger.payments)===J(l)].join(','),'1,1,200000,true,true,0,0,true,200000,800000,true');
   test('M-4b','Ce recu se verifie ; il est dans la boite du pelerin',[code(await anonyme.verifyReceipt(l[0].receipt)),ok(await C(p1.key).myBox(0n,50n)).items.filter(x=>'receipt' in x.kind).length].join(','),'ok,1')}
  test('M-5','Vente anterieure sans montant saisi : aucune ligne, aucun recu',(f=>f.ledger.payments.length+'/'+f.ledger.paidXaf+'/'+f.ledger.version)(await SF(vente,zero)),'0/0/0');
  {const m=await MF(p3,annulee),bx=ok(await C(p3.key).myBox(0n,50n)).items;const k=x=>Object.keys(x.kind)[0];
   test('M-6','Vente anterieure annulee : ses versements restent lisibles ; la confirmation est marquee sans valeur ; aucune ecriture',[Object.keys(m.status)[0],m.ledger.payments.length,m.ledger.payments[0]?.amountXaf,bx.find(x=>k(x)==='confirmation')?.void,bx.find(x=>k(x)==='receipt')?.void,code(await vente.addPayment(annulee,'a',m.ledger.version,pay(1000n)))].join(','),'cancelled,1,100000,true,false,notSold')}
  test('M-7','Simple demande anterieure : dossier lisible, rien a payer de note, aucune ecriture',(f=>[Object.keys(f.status)[0],f.ledger.payments.length,blk(f.allowed.addPayment)].join(','))(await SF(vente,simple)),'reserved,0,notSold');
  {const a=ok(await chef.offerPlan(o1));ok(await prop.setPlanModel(1n,{docs:[],steps:[]}));const b=ok(await chef.offerPlan(o1)),c=ok(await chef.offerPlan(o2));
   test('M-8','Offre deja vendue avant la mise a jour : le modele est copie a la premiere lecture, puis ne suit plus le modele ; une offre jamais vendue montre le modele en vigueur',[a.version,a.fromModel,a.docs.length,b.docs.length,c.version,c.docs.length].join(','),'1,true,1,1,0,0')}
  test('M-9','Nouveaux reglages du lot 3a presents avec leur valeur de depart ; un reglage change avant la mise a jour est garde',(s=>['payments.perReservation','payments.reversalsPerReservation','plan.docs','plan.steps','rooms.perOffer','dashboard.soonDays','couples.lockOnBed','places.max'].map(k=>s.find(x=>x.key===k).value).join(','))(await anonyme.settings()),'50,50,10,15,500,30,1,777');
  {const d=await dem('AVEC','HF',1n,[2],1);const f=await SF(vente,avec);
   test('M-10','Apres la mise a jour : le suivi fonctionne sur la vente anterieure (versement, piece, chambre), et « Vendu » sur la demande anterieure reprend son montant',[code(await vente.addPayment(avec,'suite',f.ledger.version,pay(300_000n))),code(await dossiers.setDocState(avec,0n,0n,1n,{received:null},'')),code(await logi.createRoom(o1,'c1',{hotel:hM,name:'Chambre 201',beds:2})),code(await vente.markSold(simple,1n,50_000n)),(await SF(vente,simple)).ledger.payments.length,(await SF(vente,avec)).ledger.paidXaf].join(','),'ok,ok,ok,ok,1,500000')}
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
