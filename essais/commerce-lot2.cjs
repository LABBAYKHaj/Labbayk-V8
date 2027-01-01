'use strict';
// Service Commerce, LOT 2 : reservation (annexe A12). Reserve, J'ai paye, preuve, Vendu, annulation, verification publique.
// DEUX canisters reels sous PocketIC : le registre R4 et Commerce. Identites, agences, hotels et offres fictifs.
// node essais/commerce-lot2.cjs [--wasm=chemin]
const path=require('node:path');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const regW=path.join(B,'Entreprise/build/Entreprise.wasm'),comW=process.argv.find(x=>x.startsWith('--wasm='))?.slice(7)||path.join(B,'Commerce/build/Commerce.wasm');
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

  // ----- Reserver -----
  const r1r=await C(p1.key).reserve('k1',dem(2));test('L-1','Un inscrit reserve pour 2 voyageurs',code(r1r),'ok');const r1=r1r.ok;let X=await res(p1.key,r1);
  test('L-2','Etat Reserve ; AUCUNE place retiree ; prix et moyens de paiement photographies pour le bon',[st(X),await pl(),X.snapshot.unitPriceXaf,X.snapshot.totalXaf,X.snapshot.depositXaf[0],X.snapshot.depositTotalXaf[0],X.hotels.join('+'),X.snapshot.paymentInfo,X.snapshot.hotelNames.join('+'),X.snapshot.sellerName].join(' | '),`reserved | ${hM}:10 ${hD}:3 | 500000 | 1000000 | 100000 | 200000 | ${hM}+${hD} | PAIEMENT-FICTIF-70000001 | Hotel Essai La Mecque+Hotel Essai Medine | Agence Alpha`);
  test('L-3','Numero de reservation : LBK- et 12 signes',/^LBK-[A-HJ-NP-Z2-9]{12}$/.test(X.code),true);
  test('L-4','Rejeu : meme cle et meme contenu, meme numero ; contenu different, conflit',[J(await C(p1.key).reserve('k1',dem(2)))===J(r1r),code(await C(p1.key).reserve('k1',dem(1)))].join(','),'true,conflict');
  test('L-5','Anonyme : filtre ; cle sans compte : refus',[code(await anonyme.reserve('k',dem(1))),code(await C(P(99)).reserve('k',dem(1)))].join(','),'filtre,forbidden');
  test('L-6','Demandes invalides : aucun voyageur, onze voyageurs, option inconnue, type de chambre inconnu, trop de couples, contact vide',[code(await C(p2.key).reserve('a',dem(0))),code(await C(p2.key).reserve('b',dem(11))),code(await C(p2.key).reserve('c',dem(1,9n))),code(await C(p2.key).reserve('d',dem(1,1n,[7]))),code(await C(p2.key).reserve('e',dem(2,1n,[2],{couples:2}))),code(await C(p2.key).reserve('f',dem(1,1n,[2],{contact:''})))].join(','),'invalid,invalid,invalid,invalid,invalid,invalid');
  test('L-7','Option complete pour ce nombre : 4 voyageurs alors que Medine n a que 3 places : Complet',code(await C(p2.key).reserve('g',dem(4))),'full');
  test('L-8','La meme demande sur l option « La Mecque seule » passe',code(await C(p2.key).reserve('h',dem(4,2n,[]))),'ok');
  // ----- Lire -----
  test('L-9','Le pelerin lit sa reservation ; un autre pelerin non ; sa liste ne contient que les siennes',[code(await C(p1.key).myReservation(r1)),code(await C(p2.key).myReservation(r1)),ok(await C(p1.key).myReservations(0n,10n)).total,ok(await C(p2.key).myReservations(0n,10n)).total].join(','),'ok,notFound,1,1');
  test('L-10','Le vendeur lit ses demandes (commercial, dossiers) ; une autre agence non ; filtre par etat',[ok(await C(salesA.key).sellerReservations(sA,{status:[],offer:[]},0n,10n)).total,ok(await C(filesA.key).sellerReservations(sA,{status:[{reserved:null}],offer:[o1]},0n,10n)).total,ok(await C(salesA.key).sellerReservations(sA,{status:[{sold:null}],offer:[]},0n,10n)).total,code(await C(chiefB.key).sellerReservations(sA,{status:[],offer:[]},0n,10n)),ok(await C(chiefB.key).sellerReservations(sB,{status:[],offer:[]},0n,10n)).total].join(','),'2,2,0,forbidden,0');
  // ----- J'ai paye et preuve : facultatifs, sans effet sur l'etat ni sur les places -----
  test('L-11','« J ai paye » avec reference',J(await C(p1.key).declarePaid(r1,1n,['TX-FICTIF-001'])),J({ok:2n}));
  test('L-12','Photo de preuve : acceptee ; faux type refuse ; un autre pelerin ne peut pas en poser',[J(await C(p1.key).setProof(r1,2n,'image/jpeg',jpg)),code(await C(p1.key).setProof(r1,3n,'image/png',jpg)),code(await C(p2.key).setProof(r1,3n,'image/jpeg',jpg))].join(','),J({ok:3n})+',invalid,notFound');
  X=await res(p1.key,r1);test('L-13','Apres declaration et preuve : toujours Reserve, places intactes',[st(X),X.hasProof,X.paymentRef[0],await pl()].join(' | '),`reserved | true | TX-FICTIF-001 | ${hM}:10 ${hD}:3`);
  test('L-14','La preuve est lue par le pelerin et le vendeur concerne ; pas par un autre pelerin, ni une autre agence, ni le PROPRIETAIRE tant qu aucune reclamation n est ouverte',[code(await C(p1.key).proof(r1)),code(await C(salesA.key).proof(r1)),code(await C(admin).proof(r1)),code(await C(p2.key).proof(r1)),code(await C(chiefB.key).proof(r1))].join(','),'ok,ok,forbidden,forbidden,forbidden');
  // ----- Vendu -----
  test('L-15','« Vendu » : refuse au role Dossiers, a une autre agence, au pelerin lui-meme',[code(await C(filesA.key).markSold(r1,3n,100_000n)),code(await C(chiefB.key).markSold(r1,3n,100_000n)),code(await C(p1.key).markSold(r1,3n,100_000n))].join(','),'forbidden,forbidden,forbidden');
  test('L-16','Version depassee ; montant superieur au total',[code(await C(salesA.key).markSold(r1,1n,100_000n)),code(await C(salesA.key).markSold(r1,3n,1_000_001n))].join(','),'stale,invalid');
  test('L-17','Le commercial marque Vendu avec l acompte recu',J(await C(salesA.key).markSold(r1,3n,200_000n)),J({ok:4n}));
  X=await res(p1.key,r1);test('L-18','Etat Vendu ; les places diminuent de 2 dans LES DEUX hotels de l option',[st(X),X.paidXaf[0],await pl()].join(' | '),`sold | 200000 | ${hM}:8 ${hD}:1`);
  test('L-19','Second appui : ancienne version, refus ; nouvelle version, refus ; les places ne bougent pas',[code(await C(salesA.key).markSold(r1,3n,200_000n)),code(await C(salesA.key).markSold(r1,4n,200_000n)),await pl()].join(' | '),`stale | invalid | ${hM}:8 ${hD}:1`);
  test('L-20','Une vente ne peut plus recevoir de declaration de paiement',code(await C(p1.key).declarePaid(r1,4n,[])),'invalid');
  // ----- Derniere place -----
  const a2=ok(await C(p2.key).reserve('m',dem(1))),a3=ok(await C(p3.key).reserve('m',dem(1)));
  test('L-21','Derniere place a Medine : deux demandes Reserve coexistent',[st(await res(p2.key,a2)),st(await res(p3.key,a3)),await pl()].join(' | '),`reserved | reserved | ${hM}:8 ${hD}:1`);
  const both=await Promise.all([C(salesA.key).markSold(a2,1n,0n),C(chiefA.key).markSold(a3,1n,0n)]);
  test('L-22','Deux « Vendu » en meme temps sur la derniere place : un seul reussit, l autre recoit Complet',both.map(code).sort().join(','),'full,ok');
  test('L-23','Medine est a zero, jamais en dessous ; une seule reservation est vendue',[await pl(),[st(await res(p2.key,a2)),st(await res(p3.key,a3))].sort().join('+')].join(' | '),`${hM}:7 ${hD}:0 | reserved+sold`);
  const perdant=st(await res(p2.key,a2))==='reserved'?[p2,a2]:[p3,a3];
  {const a=(await res(perdant[0].key,perdant[1])).placeAlertAt[0];const again=code(await C(salesA.key).markSold(perdant[1],1n,0n));const b=(await res(perdant[0].key,perdant[1]));
   const vu=ok(await C(salesA.key).sellerReservations(sA,{status:[{reserved:null}],offer:[o1]},0n,50n)).items.find(x=>x.id===perdant[1]).placeAlertAt[0];
   test('L-23b','« Vendu » refuse faute de place : signal durable sur la demande, vu du pelerin et du vendeur, non double par une repetition, version inchangee',[a>0n,again,b.placeAlertAt[0]===a,vu===a,b.version].join(','),'true,full,true,true,1')}
  test('L-24','L agence remet une place ; la demande restee Reserve est vendue',[code(await C(salesA.key).setPlaces(o1,hD,await lv(hD),1n)),code(await C(salesA.key).markSold(perdant[1],1n,0n)),await pl()].join(' | '),`ok | ok | ${hM}:6 ${hD}:0`);
  // ----- Annulation -----
  test('L-25','Annulation sans motif refusee ; par un tiers refusee',[code(await C(p1.key).cancelReservation(r1,4n,'')),code(await C(p2.key).cancelReservation(r1,4n,'tiers')),code(await C(chiefB.key).cancelReservation(r1,4n,'autre agence')),code(await C(filesA.key).cancelReservation(r1,4n,'role dossiers'))].join(','),'invalid,forbidden,forbidden,forbidden');
  test('L-26','Le pelerin annule sa VENTE avec un motif : les places reviennent dans les deux hotels',[J(await C(p1.key).cancelReservation(r1,4n,'Voyage reporte (fictif)')),await pl()].join(' | '),J({ok:5n})+` | ${hM}:8 ${hD}:2`);
  X=await res(p1.key,r1);test('L-27','Etat Annule, motif garde, annule par le pelerin',[st(X),X.cancelReason[0],X.cancelledBySeller[0]].join(' | '),'cancelled | Voyage reporte (fictif) | false');
  test('L-28','Seconde annulation refusee : les places ne reviennent qu UNE fois',[code(await C(p1.key).cancelReservation(r1,5n,'encore')),code(await C(salesA.key).cancelReservation(r1,5n,'encore')),await pl()].join(' | '),`invalid | invalid | ${hM}:8 ${hD}:2`);
  const r5=ok(await C(p1.key).reserve('n',dem(1)));
  test('L-29','Le vendeur annule une simple demande : aucune place ne revient',[code(await C(salesA.key).cancelReservation(r5,1n,'Dossier incomplet (fictif)')),await pl(),(await res(p1.key,r5)).cancelledBySeller[0]].join(' | '),`ok | ${hM}:8 ${hD}:2 | true`);
  // ----- Prix fige -----
  const r6r=await C(p3.key).reserve('prix',dem(1));const r6=ok(r6r);const demPrix=dem(1);let O=await mine(chiefA.key,sA,o1);
  ok(await C(salesA.key).updateOffer(o1,O.version,{kind:O.kind,rubric:O.rubric,tier:O.tier,title:'Sejour Essai (nouveau tarif)',about:O.about,departure:O.departure,return:O.return,depositXaf:O.depositXaf,options:O.options.map(o=>({id:[o.id],optionLabel:o.optionLabel,hotels:o.hotels,prices:o.prices.map(p=>({...p,priceXaf:p.priceXaf+50_000n})),bedsMax:o.bedsMax}))}));
  test('L-29b','L offre a change depuis l affichage : la demande est refusee et rien n est cree ; le rejeu d une demande DEJA enregistree reste servi',[code(await C(p2.key).reserve('perime',dem(1))),ok(await C(p2.key).myReservations(0n,50n)).total,J(await C(p3.key).reserve('prix',demPrix))===J(r6r)].join(','),'stale,2,true');
  OV=await ov();
  X=await res(p3.key,r6);test('L-30','Prix fige : apres une hausse du tarif, la demande garde le prix et le titre du moment de la reservation',[X.snapshot.unitPriceXaf,X.snapshot.offerTitle].join(' | '),'500000 | Sejour Essai');
  test('L-31','Une nouvelle demande prend le nouveau tarif',(await res(p2.key,ok(await C(p2.key).reserve('prix2',dem(1))))).snapshot.unitPriceXaf,550000n);
  // ----- Offre retiree -----
  O=await mine(chiefA.key,sA,o1);ok(await C(salesA.key).suspendOffer(o1,O.version));await settle(21_000);
  test('L-32','Offre retiree : plus de nouvelle demande ; « Vendu » refuse sur une demande existante ; la demande reste lisible',[code(await C(p1.key).reserve('ret',dem(1))),code(await C(salesA.key).markSold(r6,1n,0n)),st(await res(p3.key,r6))].join(','),'notFound,invalid,reserved');
  O=await mine(chiefA.key,sA,o1);ok(await C(salesA.key).resumeOffer(o1,O.version));await settle(21_000);OV=await ov();
  test('L-33','Offre reprise : « Vendu » aboutit',code(await C(salesA.key).markSold(r6,1n,0n)),'ok');
  // ----- Plafond de demandes ouvertes -----
  const pq=await person(100);const many=[];for(let i=0;i<6;i++)many.push(code(await C(pq.key).reserve('q'+i,dem(1,2n,[]))));
  test('L-34','Cinq demandes Reserve ouvertes par personne ; la sixieme est refusee',many.join(','),'ok,ok,ok,ok,ok,limit');
  // ----- Prestation sans hotel -----
  const rv=ok(await C(p1.key).reserve('visa',{offer:visa,option:1n,offerVersion:await ov(visa),beds:[],travelers:trav(3),couples:1,contact:'+236 70 00 00 09',note:'fictif'}));
  test('L-35','Visa, sans hotel : reservation puis Vendu, aucun compteur',[code(await C(salesA.key).markSold(rv,1n,300_000n)),st(await res(p1.key,rv)),(await mine(chiefA.key,sA,visa)).places.length].join(','),'ok,sold,0');
  // ----- Verification publique et reclamation -----
  const V=await anonyme.verifyReservation((await res(p1.key,rv)).code);
  test('L-36','Verification publique d un numero par un anonyme : etat, agence, offre, nombre de voyageurs',V.ok?[Object.keys(V.ok.status)[0],V.ok.sellerName[0],V.ok.offerTitle[0],V.ok.travelers].join(' | '):code(V),'sold | Agence Alpha | Visa Essai | 3');
  test('L-37','Elle ne rend rien de personnel : ni nom, ni contact, ni montant, ni reference',V.ok?Object.keys(V.ok).sort().join(','):'','code,offerTitle,sellerName,soldAt,status,travelers');
  test('L-38','Numero inconnu : introuvable',code(await anonyme.verifyReservation('LBK-AAAAAAAAAAAA')),'notFound');
  {const cd=(await res(p1.key,rv)).code;ok(await e.setSetting('public.browse',0n));await settle(21_000);
   const a=ok(await anonyme.verifyReservation(cd)),b=ok(await C(P(99)).verifyReservation(cd));ok(await C(p2.key).hello());const c=ok(await C(p2.key).verifyReservation(cd));
   test('L-38b','Visite libre FERMEE : sans compte, reponse reduite — etat et nombre de voyageurs, ni agence ni offre ; un inscrit reconnu recoit la reponse complete',[Object.keys(a.status)[0],a.travelers,a.sellerName.length,a.offerTitle.length,b.sellerName.length,c.sellerName[0],c.offerTitle[0]].join(' | '),'sold | 3 | 0 | 0 | 0 | Agence Alpha | Visa Essai');
   test('L-38b2','Reponse reduite d une vente datee : l heure de vente n est rendue ni a l anonyme ni a une identite sans compte ; l inscrit reconnu la recoit',[a.soldAt.length,b.soldAt.length,b.offerTitle.length,Object.keys(b.status)[0],b.travelers,c.soldAt.length].join(' | '),'0 | 0 | 0 | sold | 3 | 1');
   ok(await e.setSetting('public.browse',1n));await settle(21_000);
   {const o=ok(await anonyme.verifyReservation(cd)),i=ok(await C(P(99)).verifyReservation(cd));
   test('L-38c','Visite rouverte : la reponse complete revient pour tous, heure de vente comprise',[o.sellerName[0],o.soldAt.length,i.sellerName[0],i.soldAt.length].join(' | '),'Agence Alpha | 1 | Agence Alpha | 1')}
   // Observation du registre expiree (registre arrete plus de 60 secondes) : la visite est tenue pour fermee, meme si elle etait ouverte.
   await pic.stopCanister({canisterId:reg,sender:owner});await settle(61_000);
   {const o=await anonyme.verifyReservation(cd),i=await C(P(99)).verifyReservation(cd);
   test('L-38d','Observation du registre expiree : anonyme et identite sans compte recoivent la reponse reduite, sans agence, offre ni heure de vente',[o,i].map(x=>x.ok?[Object.keys(x.ok.status)[0],x.ok.travelers,x.ok.sellerName.length,x.ok.offerTitle.length,x.ok.soldAt.length].join(' '):code(x)).join(' | '),'sold 3 0 0 0 | sold 3 0 0 0')}
   await pic.startCanister({canisterId:reg,sender:owner});await settle(21_000);
   test('L-38e','Registre revenu : la reponse complete revient',ok(await anonyme.verifyReservation(cd)).soldAt.length,1)}
  // ----- Reclamation : ouverte par le pelerin ; le proprietaire ne lit que les dossiers ouverts -----
  const cv=(await res(p1.key,rv)).version;
  test('L-39','Sans reclamation : le proprietaire ne lit ni la reservation ni la preuve ; la liste des reclamations est vide',[code(await C(admin).claimReservation(r1)),code(await C(admin).proof(r1)),ok(await C(admin).claims(0n,10n)).total].join(','),'forbidden,forbidden,0');
  test('L-39b','Un autre pelerin et le vendeur ne peuvent pas ouvrir la reclamation ; texte vide refuse',[code(await C(p2.key).openClaim(r1,5n,'tiers')),code(await C(salesA.key).openClaim(r1,5n,'vendeur')),code(await C(p1.key).openClaim(r1,5n,''))].join(','),'notFound,notFound,invalid');
  test('L-39c','Le pelerin ouvre une reclamation sur SA reservation ; une seconde est refusee',[J(await C(p1.key).openClaim(r1,5n,'Remboursement non recu (fictif)')),code(await C(p1.key).openClaim(r1,6n,'encore'))].join(','),J({ok:6n})+',conflict');
  {const vu=ok(await C(salesA.key).sellerReservations(sA,{status:[],offer:[o1]},0n,50n)).items.find(x=>x.id===r1);
   test('L-39c2','Le vendeur voit qu une reclamation existe et sa date, PAS son texte ; le pelerin relit son texte',[vu.claim.length,vu.claim[0].at>0n,JSON.stringify(vu.claim[0].text),(await res(p1.key,r1)).claim[0].text].join(' | '),'1 | true | "" | Remboursement non recu (fictif)')}
  {const L=ok(await C(admin).claims(0n,10n));const R1=await C(admin).claimReservation(r1);
   test('L-39d','Le proprietaire voit le dossier, lit cette reservation avec son contact et sa preuve',[L.total,L.items[0].reservation===r1,code(R1),R1.ok&&R1.ok.contact,R1.ok&&R1.ok.claim[0].text,code(await C(admin).proof(r1))].join(' | '),'1 | true | ok | +236 70 00 00 02 | Remboursement non recu (fictif) | ok')}
  {const ev=async()=>ok(await C(admin).status()).events;const e0=await ev();ok(await C(admin).claims(0n,10n));const e1=await ev();ok(await C(admin).claimReservation(r1));const e2=await ev();ok(await C(admin).proof(r1));const e3=await ev();
   const refus=[code(await C(chiefA.key).claims(0n,10n)),code(await C(admin).claimReservation(rv))];
   test('L-39g','Chaque lecture du proprietaire laisse exactement une trace : la liste des reclamations, le dossier, la preuve ; une lecture refusee n en laisse aucune',[e1-e0,e2-e1,e3-e2,refus.join('+'),(await ev())-e3].join(' | '),'1 | 1 | 1 | forbidden+forbidden | 0')}
  test('L-39e','Il ne lit toujours pas une AUTRE reservation, sans reclamation ; un chef d agence ne lit aucun dossier',[code(await C(admin).claimReservation(rv)),code(await C(admin).proof(rv)),code(await C(chiefA.key).claimReservation(r1)),code(await C(chiefA.key).claims(0n,10n))].join(','),'forbidden,forbidden,forbidden,forbidden');
  test('L-39f','La reservation sans reclamation n a pas change',(await res(p1.key,rv)).version,cv);
  // ----- Hotels de l'option modifies par le vendeur : on ne debite et on ne rend que les hotels du bon -----
  {const off={kind:{omra:null},rubric:{lodging:null},tier:[],title:'Sejour Hotel Change',about:'fictif',departure:[],return:[],depositXaf:[],options:[opt('Un hotel',[hM],[prix(null,150_000n)])]};
   const o2=ok(await C(salesA.key).createOffer(sA,'chg',off));ok(await C(salesA.key).setPlaces(o2,hM,1n,5n));ok(await C(salesA.key).publishOffer(o2,1n));await settle(21_000);
   const of=async()=>mine(chiefA.key,sA,o2);const line=async h=>{const l=(await of()).places.find(x=>x.hotel===h);return l?l.places:'absent'};
   const d=async n=>({offer:o2,option:1n,offerVersion:(await of()).version,beds:[],travelers:trav(n),couples:0,contact:'+236 70 00 00 05',note:''});
   const x1=ok(await C(p2.key).reserve('c1',await d(2))),x2=ok(await C(p3.key).reserve('c2',await d(1)));
   test('L-44','Vente normale : 2 places retirees de l hotel du bon',[code(await C(salesA.key).markSold(x1,1n,0n)),await line(hM)].join(','),'ok,3');
   const swap=async h=>{const O2=await of();ok(await C(salesA.key).updateOffer(o2,O2.version,{...off,options:[opt('Un hotel',[h],[prix(null,150_000n)],1n)]}));if((await of()).places.find(x=>x.hotel===h).places===0n)ok(await C(salesA.key).setPlaces(o2,h,(await of()).places.find(x=>x.hotel===h).version,9n))};
   await swap(hLibre);
   test('L-45','Le vendeur remplace l hotel de l option : « Vendu » sur une demande faite pour l ANCIEN hotel est refuse, le nouvel hotel n est pas debite',[code(await C(salesA.key).markSold(x2,1n,0n)),await line(hLibre),(await res(p3.key,x2)).hotels.join('+')].join(','),`invalid,9,${hM}`);
   test('L-46','Annulation de la vente apres ce remplacement : les places ne vont PAS au nouvel hotel, et la reservation porte « places a verifier »',[code(await C(p2.key).cancelReservation(x1,2n,'fictif')),await line(hLibre),(await res(p2.key,x1)).placesCheckAt.length].join(','),'ok,9,1');
   await swap(hM);
   test('L-47','L ancien hotel remis dans l option repart de zero, le vendeur regle ses places (9) ; la demande en attente peut alors etre vendue',[await line(hM),code(await C(salesA.key).markSold(x2,1n,0n)),await line(hM)].join(','),'9,ok,8');
   test('L-48','Seconde annulation de la premiere vente : refusee, rien ne revient deux fois',[code(await C(salesA.key).cancelReservation(x1,3n,'encore')),await line(hM)].join(','),'invalid,8');
   test('L-49','Annulation de la seconde vente, hotel toujours dans l option : ses places reviennent, une fois',[code(await C(p3.key).cancelReservation(x2,2n,'fictif')),await line(hM),code(await C(p3.key).cancelReservation(x2,3n,'encore')),await line(hM),(await res(p3.key,x2)).placesCheckAt.length].join(','),'ok,9,invalid,9,0');
   // Cas demande par ChatGPT : vente sur A, A retire, A remis et regle a neuf par le vendeur, PUIS annulation.
   const x3=ok(await C(p2.key).reserve('c3',await d(1)));ok(await C(salesA.key).markSold(x3,1n,0n));const apresVente=await line(hM);await swap(hLibre);await swap(hM);const regle=await line(hM);
   const an=code(await C(salesA.key).cancelReservation(x3,2n,'fictif'));const vuV=ok(await C(salesA.key).sellerReservations(sA,{status:[{cancelled:null}],offer:[o2]},0n,50n)).items.find(z=>z.id===x3);
   test('L-50','Hotel retire puis remis et regle a neuf AVANT l annulation : le nombre regle par le vendeur ne bouge pas ; signal « places a verifier » vu du vendeur',[apresVente,regle,an,await line(hM),vuV.placesCheckAt.length].join(','),'8,9,ok,9,1');
   // Paire mixte, demandee par ChatGPT : vente de 1 sur A et B ; A retire puis remis et regle a 9 ; B reste cite en continu ; annulation.
   const offP={kind:{omra:null},rubric:{lodging:null},tier:[],title:'Sejour Paire Mixte',about:'fictif',departure:[],return:[],depositXaf:[],options:[opt('Deux hotels',[hM,hD],[prix(null,250_000n)])]};
   const o3=ok(await C(salesA.key).createOffer(sA,'mixte',offP));ok(await C(salesA.key).setPlaces(o3,hM,1n,5n));ok(await C(salesA.key).setPlaces(o3,hD,1n,5n));ok(await C(salesA.key).publishOffer(o3,1n));await settle(21_000);
   const of3=async()=>mine(chiefA.key,sA,o3);const l3=async()=>{const O=await of3();return [hM,hD].map(h=>{const l=O.places.find(x=>x.hotel===h);return l?l.places:'absent'}).join('/')};
   const x4=ok(await C(p2.key).reserve('m1',{offer:o3,option:1n,offerVersion:(await of3()).version,beds:[],travelers:trav(1),couples:0,contact:'+236 70 00 00 05',note:''}));
   ok(await C(salesA.key).markSold(x4,1n,0n));const vendu=await l3();
   ok(await C(salesA.key).updateOffer(o3,(await of3()).version,{...offP,options:[opt('Deux hotels',[hD],[prix(null,250_000n)],1n)]}));const sansA=await l3();
   ok(await C(salesA.key).updateOffer(o3,(await of3()).version,{...offP,options:[opt('Deux hotels',[hM,hD],[prix(null,250_000n)],1n)]}));const remis=await l3();
   ok(await C(salesA.key).setPlaces(o3,hM,(await of3()).places.find(x=>x.hotel===hM).version,9n));const regle3=await l3();
   const an4=code(await C(p2.key).cancelReservation(x4,2n,'fictif'));const apres4=await l3();
   const vu4=ok(await C(salesA.key).sellerReservations(sA,{status:[{cancelled:null}],offer:[o3]},0n,50n)).items.find(z=>z.id===x4);
   const encore=[code(await C(salesA.key).cancelReservation(x4,3n,'encore')),code(await C(p2.key).cancelReservation(x4,3n,'encore'))].join('+');
   test('L-51','Paire mixte : A retire puis remis et regle a 9, B cite en continu, puis annulation — A reste a 9, B recupere exactement une place, signal « places a verifier » vu du vendeur',[vendu,sansA,remis,regle3,an4,apres4,vu4.placesCheckAt.length].join(' | '),'4/4 | absent/4 | 0/4 | 9/4 | ok | 9/5 | 1');
   test('L-52','Paire mixte : un second essai d annulation est refuse et ne change aucun compteur',[encore,await l3()].join(' | '),'invalid+invalid | 9/5')}
  // ----- Filtre d'entree de reserve (constat R5) : la borne suit la plus grande demande valide, quelle que soit l'ecriture -----
  {const regler=async(cle,valeur)=>{const s=(await C(admin).settings()).find(x=>x.key===cle);return C(admin).setSetting(cle,s.version,valeur)};
   ok(await regler('travelers.max',50n));const pg=await person(110);const vV=await ov(visa);
   const rep=(c,n)=>Array(n).fill(c).join('');   // n SIGNES, meme pour un signe que JavaScript compte double
   const grande=(c,noms=80,note=500)=>({offer:visa,option:1n,offerVersion:vV,beds:[],travelers:Array.from({length:50},()=>({name:rep(c,noms),gender:{woman:null}})),couples:25,contact:rep(c,40),note:rep(c,note)});
   const octets=c=>IDL.encode(new Map(comIdl({IDL})._fields).get('reserve').argTypes,[rep(c,64),grande(c)]).byteLength;
   const r=[];for(const c of ['a','\u0639','\u{10348}'])r.push(code(await C(pg.key).reserve(rep(c,64),grande(c))));
   test('L-53','Groupe de 50, noms de 80 signes, contact de 40, note de 500, cle de 64 : accepte en lettres latines, en lettres arabes (2 octets) et en signes de 4 octets',r.join(','),'ok,ok,ok');
   test('L-53b','La plus grande de ces demandes (signes de 4 octets) tient sous la borne du filtre de reserve (19 272 octets)',[octets('\u{10348}')>8192,octets('\u{10348}')<=19272].join(','),'true,true');
   test('L-53c','Un nom de 81 signes de 4 octets passe le filtre et recoit une reponse typee (invalid), pas un rejet muet',code(await C(pg.key).reserve('k81',grande('\u{10348}',81))),'invalid');
   test('L-53d','Une note de 501 signes : reponse typee aussi ; un message de plus de 19 272 octets est arrete par le filtre, avant tout cout',[code(await C(pg.key).reserve('k501',grande('\u{10348}',80,501))),code(await C(pg.key).reserve('kgros',grande('\u{10348}',80,900)))].join(','),'invalid,filtre');
   test('L-53e','Les autres methodes gardent leur borne de 8 192 octets : un motif d annulation demesure est arrete par le filtre',code(await C(pg.key).cancelReservation(1n,1n,rep('a',9000))),'filtre');
   ok(await regler('travelers.max',10n))}
  // ----- Cout d'un reserve refuse (constat R7) : le compte est lu avant le tirage du numero -----
  {const inconnu=C(P(98));const d=dem(1);const mesure=async f=>{const b0=await pic.getCyclesBalance(com);const c=[];for(let i=0;i<5;i++)c.push(code(await f(i)));return [(Number(b0)-Number(await pic.getCyclesBalance(com)))/5,c.join(',')]};
   const [cr,rr]=await mesure(i=>inconnu.reserve('x'+i,d)),[cl,rl]=await mesure(()=>inconnu.myReservations(0n,10n));
   console.log('MESURE cle sans compte : reserve refuse '+Math.round(cr/1e6)+' millions de cycles par appel, myReservations refuse '+Math.round(cl/1e6)+' millions');
   test('L-54','Une cle sans compte : reserve est refuse (forbidden) sans tirage au hasard — son cout reste voisin de celui d une lecture refusee (moins de 1,2 fois)',[rr,rl,cr<1.2*cl].join(' | '),'forbidden,forbidden,forbidden,forbidden,forbidden | forbidden,forbidden,forbidden,forbidden,forbidden | true')}
  // ===== Six regles du proprietaire, 1er janvier 2027, 09 h 15 (annexe A16) : R1, R2, R3, R4, R6 de la revue de securite =====
  {const regler=async(cle,valeur)=>{const x=(await C(admin).settings()).find(y=>y.key===cle);return C(admin).setSetting(cle,x.version,valeur)};
   const D=async(n=1)=>{OV=await ov();return dem(n)};const img=(n,c)=>(b=>{b.set([0xFF,0xD8,0xFF]);return b})(new Uint8Array(n).fill(c));
   const ev=async()=>ok(await C(admin).status()).events;const R_=async(k,id)=>{const r=await res(k,id);return st(r)+':v'+r.version+':'+(r.paymentRef[0]||'-')+':'+(r.hasProof?'preuve':'sans')};
   ok(await C(salesA.key).setPlaces(o1,hM,await lv(hM),50n));ok(await C(salesA.key).setPlaces(o1,hD,await lv(hD),50n));
   const poids=x=>'ok' in x?x.ok.data.length:code(x);
   const q1=await person(230),q2=await person(232),q3=await person(234);
   // ----- R2 : « J'ai paye » compte une fois ; corrections de reference et depots de photo : 5 par reservation -----
   const a=ok(await C(q1.key).reserve('n1',await D()));const d0=J(await C(q1.key).declarePaid(a,1n,['REF-A']));const t0=(await res(q1.key,a)).declaredPaidAt[0],e0=await ev();
   test('L-60','« J ai paye » : premier appui enregistre ; le meme appui repete rend la meme reponse sans rien ecrire ni prendre de ligne ; avec l ancienne version il est perime',
    [d0,J(await C(q1.key).declarePaid(a,2n,['REF-A'])),code(await C(q1.key).declarePaid(a,1n,['REF-A'])),await ev()-e0,await R_(q1.key,a)].join(' | '),J({ok:2n})+' | '+J({ok:2n})+' | stale | 0 | reserved:v2:REF-A:sans');
   await settle(3_000);
   test('L-61','Reference corrigee : enregistree (1 correction), la date de la premiere declaration est gardee',[J(await C(q1.key).declarePaid(a,2n,['REF-B'])),await R_(q1.key,a),(await res(q1.key,a)).declaredPaidAt[0]===t0].join(' | '),J({ok:3n})+' | reserved:v3:REF-B:sans | true');
   const e1=await ev();
   test('L-62','Photo : depot (2), le MEME fichier redepose ne change rien et ne prend aucune ligne, un autre fichier la remplace (3)',
    [J(await C(q1.key).setProof(a,3n,'image/jpeg',img(1200,5))),J(await C(q1.key).setProof(a,4n,'image/jpeg',img(1200,5))),await ev()-e1,J(await C(q1.key).setProof(a,4n,'image/jpeg',img(1300,6)))].join(' | '),J({ok:4n})+' | '+J({ok:4n})+' | 1 | '+J({ok:5n}));
   ok(await C(q1.key).declarePaid(a,5n,['REF-C']));ok(await C(q1.key).declarePaid(a,6n,['REF-D']));const e2=await ev();
   test('L-63','Cinq changements faits : le sixieme (reference ou photo) est refuse (limit), rien n est ecrit ; la repetition identique reste servie',
    [code(await C(q1.key).declarePaid(a,7n,['REF-E'])),code(await C(q1.key).setProof(a,7n,'image/jpeg',img(1400,7))),J(await C(q1.key).declarePaid(a,7n,['REF-D'])),await ev()-e2,await R_(q1.key,a)].join(' | '),'limit | limit | '+J({ok:7n})+' | 0 | reserved:v7:REF-D:preuve');
   test('L-63b','Le plafond est par reservation : une autre demande du meme pelerin garde ses 5 changements ; le retrait de la photo reste possible au plafond',
    [(x=>x)(await (async()=>{const b=ok(await C(q1.key).reserve('n1b',await D()));const r=code(await C(q1.key).setProof(b,1n,'image/jpeg',img(1200,5)));ok(await C(q1.key).cancelReservation(b,2n,'Essai'));return r})()),J(await C(q1.key).removeProof(a,7n)),await R_(q1.key,a)].join(' | '),'ok | '+J({ok:8n})+' | reserved:v8:REF-D:sans');
   // ----- R4 : la preuve est figee a « Vendu » -----
   const b=ok(await C(q1.key).reserve('n2',await D()));ok(await C(q1.key).setProof(b,1n,'image/jpeg',img(1200,5)));ok(await C(salesA.key).markSold(b,2n,0n));
   const c=ok(await C(q1.key).reserve('n3',await D()));ok(await C(salesA.key).markSold(c,1n,0n));
   test('L-64','Apres « Vendu » : ni remplacement, ni retrait, ni nouvelle reference ; une vente sans photo n en recoit plus ; le vendeur retrouve la piece sur laquelle il a vendu',
    [code(await C(q1.key).setProof(b,3n,'image/jpeg',img(1300,6))),code(await C(q1.key).removeProof(b,3n)),code(await C(q1.key).declarePaid(b,3n,['REF-X'])),code(await C(q1.key).setProof(c,2n,'image/jpeg',img(1200,5))),poids(await C(salesA.key).proof(b))].join(','),'invalid,invalid,invalid,invalid,1200');
   ok(await C(q1.key).cancelReservation(b,(await res(q1.key,b)).version,'Essai'));
   test('L-65','La vente est annulee ensuite : la preuve reste figee (elle sert en cas de reclamation)',[code(await C(q1.key).removeProof(b,4n)),code(await C(q1.key).setProof(b,4n,'image/jpeg',img(1300,6))),poids(await C(q1.key).proof(b))].join(','),'invalid,invalid,1200');
   const d=ok(await C(q1.key).reserve('n4',await D()));ok(await C(q1.key).setProof(d,1n,'image/jpeg',img(1200,5)));ok(await C(q1.key).cancelReservation(d,2n,'Essai'));
   const e=ok(await C(q1.key).reserve('n5',await D()));ok(await C(q1.key).setProof(e,1n,'image/jpeg',img(1200,5)));ok(await C(q1.key).openClaim(e,2n,'Reclamation fictive'));ok(await C(q1.key).cancelReservation(e,3n,'Essai'));
   test('L-66','Simple demande annulee, jamais vendue : plus de depot, mais le pelerin peut retirer sa preuve (une fois) ; avec une reclamation ouverte, la piece ne se retire pas',
    [code(await C(q1.key).setProof(d,3n,'image/jpeg',img(1300,6))),code(await C(q1.key).removeProof(d,3n)),code(await C(q1.key).removeProof(d,4n)),code(await C(q1.key).removeProof(e,4n))].join(','),'invalid,ok,notFound,invalid');
   // ----- Reclamation ouverte : la piece est figee (decision du proprietaire, 1er janvier 2027, 10 h 50) -----
   {const ev2=async()=>ok(await C(admin).status()).events;const poidsAdm=async id=>poids(await C(admin).proof(id));
    const c1=ok(await C(q2.key).reserve('c1',await D()));ok(await C(q2.key).setProof(c1,1n,'image/jpeg',img(1200,5)));ok(await C(q2.key).openClaim(c1,2n,'Reclamation fictive'));
    const e0=await ev2(),v0=await R_(q2.key,c1);
    const r=[code(await C(q2.key).setProof(c1,3n,'image/jpeg',img(1100,6))),code(await C(q2.key).removeProof(c1,3n)),code(await C(q2.key).setProof(c1,3n,'image/jpeg',img(1200,5)))];
    test('L-76','Reclamation ouverte, photo presente : ni remplacement ni retrait ; le meme fichier redepose est refuse aussi ; version, journal et piece inchanges ; le proprietaire lit la piece d origine',
     [r.join(','),await R_(q2.key,c1)===v0,await ev2()-e0,poids(await C(q2.key).proof(c1))].join(' | '),'invalid,invalid,invalid | true | 0 | 1200');
    test('L-76b','Le proprietaire lit bien la piece du moment de la reclamation',await poidsAdm(c1),1200);
    ok(await C(q2.key).cancelReservation(c1,3n,'Essai'));
    test('L-77','Apres annulation, la reclamation existe toujours : la piece reste figee',[code(await C(q2.key).removeProof(c1,4n)),code(await C(q2.key).setProof(c1,4n,'image/jpeg',img(1100,6))),await poidsAdm(c1)].join(','),'invalid,invalid,1200');
    const c2=ok(await C(q2.key).reserve('c2',await D()));ok(await C(q2.key).openClaim(c2,1n,'Reclamation fictive sans piece'));
    test('L-78','Reclamation ouverte SANS photo, demande encore Reservee : un premier depot est accepte, une seule fois ; ensuite la piece est figee',
     [J(await C(q2.key).setProof(c2,2n,'image/jpeg',img(1200,5))),code(await C(q2.key).setProof(c2,3n,'image/jpeg',img(1100,6))),code(await C(q2.key).removeProof(c2,3n)),await poidsAdm(c2)].join(','),J({ok:3n})+',invalid,invalid,1200');
    const c3=ok(await C(q2.key).reserve('c3',await D()));ok(await C(q2.key).openClaim(c3,1n,'Reclamation fictive sans piece'));ok(await C(q2.key).cancelReservation(c3,2n,'Essai'));
    test('L-79','Reclamation sans photo, demande annulee : plus aucun depot (la demande n est plus Reservee)',code(await C(q2.key).setProof(c3,3n,'image/jpeg',img(1200,5))),'invalid');
    const c4=ok(await C(q2.key).reserve('c4',await D()));ok(await C(q2.key).setProof(c4,1n,'image/jpeg',img(1200,5)));
    test('L-79b','Temoin, sans reclamation : la photo se remplace et se retire comme avant',[code(await C(q2.key).setProof(c4,2n,'image/jpeg',img(1100,6))),code(await C(q2.key).removeProof(c4,3n))].join(','),'ok,ok');
    ok(await C(q2.key).cancelReservation(c4,4n,'Essai'));ok(await C(q2.key).cancelReservation(c2,3n,'Essai'))}
   // ----- R3 : part de stockage des preuves par personne -----
   ok(await regler('proofBytes.perAccount',100_000n));
   const f=ok(await C(q2.key).reserve('s1',await D())),g=ok(await C(q2.key).reserve('s2',await D())),h=ok(await C(q1.key).reserve('s3',await D()));
   test('L-67','Part par personne (ici 100 Ko) : 60 Ko acceptes, 60 Ko de plus refuses (limit) ; un AUTRE pelerin depose ses 60 Ko sans gene',
    [code(await C(q2.key).setProof(f,1n,'image/jpeg',img(60_000,1))),code(await C(q2.key).setProof(g,1n,'image/jpeg',img(60_000,2))),code(await C(q1.key).setProof(h,1n,'image/jpeg',img(60_000,3)))].join(','),'ok,limit,ok');
   test('L-68','Un remplacement compte la difference de taille : 90 Ko a la place de 60 acceptes, 101 Ko refuses',[code(await C(q2.key).setProof(f,2n,'image/jpeg',img(90_000,4))),code(await C(q2.key).setProof(f,3n,'image/jpeg',img(101_000,5)))].join(','),'ok,limit');
   ok(await C(q2.key).cancelReservation(f,3n,'Essai'));
   test('L-69','La preuve d une demande annulee reste comptee ; retiree par le pelerin, elle libere sa part',[code(await C(q2.key).setProof(g,1n,'image/jpeg',img(60_000,2))),code(await C(q2.key).removeProof(f,4n)),code(await C(q2.key).setProof(g,1n,'image/jpeg',img(60_000,2)))].join(','),'limit,ok,ok');
   ok(await regler('proofBytes.perAccount',10_000_000n));
   // ----- R6 : le retour de places ne depasse jamais places.max et ne reduit jamais un chiffre saisi -----
   const max0=(await C(admin).settings()).find(y=>y.key==='places.max').value;
   const k1=ok(await C(q1.key).reserve('m1',await D()));ok(await C(salesA.key).markSold(k1,1n,0n));ok(await regler('places.max',60n));
   ok(await C(salesA.key).setPlaces(o1,hM,await lv(hM),60n));const pm=await pl();
   ok(await C(q1.key).cancelReservation(k1,2n,'Essai'));const X1=await res(q1.key,k1);
   test('L-70','Vente de 1, La Mecque reglee au maximum (60) par le vendeur, vente annulee : La Mecque reste a 60, Medine recoit sa place ; signal « places a verifier »',[pm,await pl(),X1.placesCheckAt.length].join(' | '),`${hM}:60 ${hD}:48 | ${hM}:60 ${hD}:49 | 1`);
   const k2=ok(await C(q1.key).reserve('m2',await D()));ok(await C(salesA.key).markSold(k2,1n,0n));ok(await C(salesA.key).setPlaces(o1,hM,await lv(hM),60n));ok(await regler('places.max',55n));
   ok(await C(q1.key).cancelReservation(k2,2n,'Essai'));
   test('L-71','Le maximum a baisse a 55 alors que la ligne vaut 60 : le retour ne REDUIT pas le chiffre saisi ; l autre hotel recoit sa place ; annulation rejouee refusee, rien ne bouge',
    [await pl(),(await res(q1.key,k2)).placesCheckAt.length,code(await C(q1.key).cancelReservation(k2,3n,'encore')),await pl()].join(' | '),`${hM}:60 ${hD}:49 | 1 | invalid | ${hM}:60 ${hD}:49`);
   ok(await regler('places.max',max0));
   const k3=ok(await C(q1.key).reserve('m3',await D()));ok(await C(salesA.key).markSold(k3,1n,0n));ok(await C(q1.key).cancelReservation(k3,2n,'Essai'));
   test('L-72','Temoin, maximum remis a sa valeur : sous le maximum, la place revient exactement et aucun signal n est pose',[await pl(),(await res(q1.key,k3)).placesCheckAt.length].join(' | '),`${hM}:60 ${hD}:49 | 0`);
   // ----- R1 : demandes creees par personne et par jour -----
   ok(await regler('reservations.perDay',3n));const x1=await C(q3.key).reserve('j1',await D());
   const r1_=[code(x1),code(await C(q3.key).reserve('jbad',{...(await D()),option:99n})),code(await C(q3.key).reserve('j2',await D())),code(await C(q3.key).reserve('j3',await D())),code(await C(q3.key).reserve('j4',await D()))];
   test('L-73','Trois demandes creees par jour (reglage) : une demande refusee pour une autre raison ne compte pas ; la quatrieme creation est refusee (limit)',r1_.join(','),'ok,invalid,ok,ok,limit');
   ok(await C(q3.key).cancelReservation(ok(x1),1n,'Essai'));
   test('L-74','Au plafond : le rejeu d une demande deja creee rend encore son numero ; annuler ne rend pas de creation ; un autre pelerin n est pas gene',
    [J(await C(q3.key).reserve('j1',await D()))===J(x1),code(await C(q3.key).reserve('j5',await D())),code(await C((await person(236)).key).reserve('j6',await D()))].join(','),'true,limit,ok');
   await settle(86_400_000);
   test('L-75','Le lendemain le compteur repart : la creation aboutit',code(await C(q3.key).reserve('j7',await D())),'ok');
   ok(await regler('reservations.perDay',10n))}
  // ----- Cle retiree du compte, registre arrete, mise a jour -----
  ok(await R(pq.key).issueDeviceCode().then(async c=>{ok(await R(P(101+100)).redeem(ok(c).code));return R(P(201)).removeKey(pq.key)}));
  test('L-40','Appareil retire du compte au registre : il ne lit plus les reservations ; le nouvel appareil les retrouve',[code(await C(pq.key).myReservations(0n,10n)),ok(await C(P(201)).myReservations(0n,10n)).total].join(','),'forbidden,5');
  const avant=await pl();await pic.stopCanister({canisterId:reg,sender:owner});
  test('L-41','Registre arrete : ni reservation, ni Vendu, ni annulation ; rien n est ecrit',[code(await C(p2.key).reserve('panne',dem(1))),code(await C(salesA.key).markSold(perdant[1],2n,0n)),code(await C(p3.key).cancelReservation(r6,2n,'panne'))].join(','),'registry,registry,registry');
  await pic.startCanister({canisterId:reg,sender:owner});await settle(21_000);
  test('L-42','Registre revenu : places inchangees, la meme cle de reservation aboutit',[await pl()===avant,code(await C(p2.key).reserve('panne',dem(1)))].join(','),'true,ok');
  const dump=J(ok(await C(p1.key).myReservations(0n,50n)).items);
  await pic.upgradeCanister({canisterId:com,sender:owner,wasm:comW,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});await settle(21_000);
  test('L-43','Mise a jour du service : reservations, preuve et places conservees',[J(ok(await C(p1.key).myReservations(0n,50n)).items)===dump,code(await C(p1.key).proof(r1)),await pl()===avant].join(','),'true,ok,true');
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
