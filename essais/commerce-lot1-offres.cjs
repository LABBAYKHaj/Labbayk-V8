'use strict';
// Service Commerce, lot 1, etape 2 : offres, places, hello, relecture du registre, lectures publiques.
// DEUX canisters reels sous PocketIC : le registre R4 et Commerce. Identites, agences, hotels et offres fictifs.
// node essais/commerce-lot1-offres.cjs [--wasm=chemin]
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

  // ----- Creation, rejeu, droits -----
  const o1r=await C(salesA.key).createOffer(sA,'o1',omra);test('D-1','Le commercial cree une offre : brouillon',code(o1r),'ok');const o1=o1r.ok;
  test('D-2','Rejeu : meme cle, meme contenu, meme numero ; contenu different, conflit',[J(await C(salesA.key).createOffer(sA,'o1',omra))===J(o1r),code(await C(salesA.key).createOffer(sA,'o1',{...omra,title:'Autre'}))].join(','),'true,conflict');
  let O=await mine(chiefA.key,sA,o1);
  test('D-3','Brouillon : numeros d option 1 et 2 ; une ligne de places par hotel cite, a zero',[Object.keys(O.status)[0],O.options.map(x=>x.id).join('+'),places(O)].join(' | '),`draft | 1+2 | ${hM}:0:v1 ${hD}:0:v1`);
  test('D-4','Autre agence : ne lit, ne modifie, ne publie, ne regle rien',[code(await C(chiefB.key).sellerOffers(sA,0n,10n)),code(await C(chiefB.key).sellerOffersBrief(sA,0n,10n)),code(await C(chiefB.key).updateOffer(o1,1n,omra)),code(await C(chiefB.key).publishOffer(o1,1n)),code(await C(chiefB.key).setPlaces(o1,hM,1n,5n)),code(await C(chiefB.key).suspendOffer(o1,1n))].join(','),'forbidden,forbidden,forbidden,forbidden,forbidden,forbidden');
  test('D-5','Inscrit sans agence, anonyme, role Dossiers : pas de creation ; le role Dossiers lit',[code(await C(stranger.key).createOffer(sA,'x1',omra)),code(await anonyme.createOffer(sA,'x2',omra)),code(await C(filesA.key).createOffer(sA,'x3',omra)),code(await C(filesA.key).sellerOffers(sA,0n,10n))].join(','),'forbidden,filtre,forbidden,ok');
  test('D-6','L hotel d une AUTRE agence ne peut pas entrer dans une offre',code(await C(salesA.key).createOffer(sA,'x4',{...omra,options:[opt('pirate',[hB],[prix(null,1n)])]})),'invalid');
  const bad=async(k,patch)=>code(await C(salesA.key).createOffer(sA,k,{...omra,...patch}));
  test('D-7','Forme : detail different du prix ; deux prix uniques ; 9 lits ; date impossible ; retour avant l aller ; numero d option a la creation ; deux hotels dans la meme ville ; prix nul',
   [await bad('f1',{options:[opt('x',[],[prix(2,1_000n,[{rubric:{ticket:null},amountXaf:999n}])])]}),await bad('f2',{options:[opt('x',[],[prix(null,5n),prix(null,6n)])]}),await bad('f3',{options:[opt('x',[],[prix(9,5n)])]}),
    await bad('f4',{departure:[20270230]}),await bad('f5',{departure:[20270315],return:[20270301]}),await bad('f6',{options:[opt('x',[],[prix(null,5n)],1n)]}),await bad('f7',{options:[opt('x',[hM,hLibre],[prix(null,5n)])]}),await bad('f8',{options:[opt('x',[],[prix(null,0n)])]})].join(','),
   'invalid,invalid,invalid,invalid,invalid,invalid,invalid,invalid');
  test('D-8','Plus d options que le reglage (8) : limite',await bad('f9',{options:Array.from({length:9},(_,i)=>opt('o'+i,[],[prix(null,5n)]))}),'limit');

  // ----- Places : une ligne par (offre, hotel) -----
  test('D-9','Places : La Mecque 10, Medine 3',[J(await C(salesA.key).setPlaces(o1,hM,1n,10n)),J(await C(salesA.key).setPlaces(o1,hD,1n,3n))].join(','),[J({ok:2n}),J({ok:2n})].join(','));
  test('D-10','Places : version depassee ; hotel non cite ; au-dela du reglage ; role Dossiers',[code(await C(salesA.key).setPlaces(o1,hM,1n,11n)),code(await C(salesA.key).setPlaces(o1,hLibre,1n,1n)),code(await C(salesA.key).setPlaces(o1,hM,2n,10_001n)),code(await C(filesA.key).setPlaces(o1,hM,2n,4n))].join(','),'stale,notFound,invalid,forbidden');
  O=await mine(chiefA.key,sA,o1);test('D-11','Regler les places ne change pas la version de l offre',[O.version,places(O)].join(' | '),`1 | ${hM}:10:v2 ${hD}:3:v2`);

  // ----- Publication et catalogue -----
  test('D-12','Avant publication : absente du catalogue',[code(await anonyme.publicOffer(o1)),ok(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)).total].join(','),'notFound,0');
  test('D-13','Le role Dossiers ne publie pas ; le commercial publie',[code(await C(filesA.key).publishOffer(o1,1n)),J(await C(salesA.key).publishOffer(o1,1n))].join(','),'forbidden,'+J({ok:2n}));
  const sansDetail=ok(await C(salesA.key).createOffer(sA,'sd',{...omra,title:'Omra sans detail',options:[opt('x',[],[prix(null,900_000n)])]}));
  test('D-13b','Forfait Omra dont un prix n a pas son detail par rubrique : publication refusee',code(await C(salesA.key).publishOffer(sansDetail,1n)),'invalid');
  test('D-13c','Un numero d offre inconnu donne la meme reponse que l offre d un autre (aucun indice d existence)',[code(await C(chiefB.key).updateOffer(9999n,1n,omra)),code(await C(chiefB.key).publishOffer(9999n,1n)),code(await C(chiefB.key).setPlaces(9999n,hM,1n,1n)),code(await anonyme.suspendOffer(9999n,1n))].join(','),'forbidden,forbidden,forbidden,filtre');
  await settle();
  let pub=ok(await anonyme.publicOffer(o1));
  test('D-14','Catalogue : nom du vendeur lu au registre, prix visibles, acompte',[pub.sellerName,pub.pricesShown,pub.depositXaf[0],pub.options[0].prices[0].length].join(','),'Agence Alpha,true,300000,2');
  test('D-15','Paire a 10 et 3 : l option offre 3 places ; l option « La Mecque seule » en offre 10',[pub.options[0].available[0],pub.options[0].full,pub.options[1].available[0],pub.full].join(','),'3,false,10,false');
  test('D-16','Detail par rubrique rattache a chaque prix (ici la chambre de 4), egal au prix',pub.options[0].prices[0][1].breakdown.reduce((a,l)=>a+l.amountXaf,0n),1_200_000n);
  // Modification du descriptif : les places ne bougent pas, les numeros d'option sont stables
  const v2={...omra,title:'Omra Essai Ramadan (modifiee)',options:[opt('La Mecque et Medine',[hM,hD],[prix(2,1_550_000n,det(1_550_000n))],1n),opt('Nouvelle option sans hotel',[],[prix(null,700_000n,det(700_000n))])]};
  test('D-17','Version depassee refusee ; modification acceptee',[code(await C(salesA.key).updateOffer(o1,1n,v2)),J(await C(salesA.key).updateOffer(o1,2n,v2))].join(','),'stale,'+J({ok:3n}));
  O=await mine(chiefA.key,sA,o1);
  test('D-18','Modifier le descriptif ne touche pas les places ; l option 1 garde son numero, la nouvelle recoit 3 (le 2 ne resservira pas)',[places(O),O.options.map(x=>x.id).join('+')].join(' | '),`${hM}:10:v2 ${hD}:3:v2 | 1+3`);
  pub=ok(await anonyme.publicOffer(o1));test('D-19','Option sans hotel : aucun compteur, jamais complete',[pub.options[1].available.length,pub.options[1].full].join(','),'0,false');
  ok(await C(salesA.key).setPlaces(o1,hD,2n,0n));pub=ok(await anonyme.publicOffer(o1));
  test('D-20','Medine a zero : l option a paire est complete ; l offre reste vendable par l autre option',[pub.options[0].available[0],pub.options[0].full,pub.full].join(','),'0,true,false');
  ok(await C(salesA.key).setPlaces(o1,hD,3n,3n));
  test('D-21','Un numero d option inconnu ou repete est refuse',[code(await C(salesA.key).updateOffer(o1,3n,{...v2,options:[opt('x',[],[prix(null,5n)],2n)]})),code(await C(salesA.key).updateOffer(o1,3n,{...v2,options:[opt('x',[],[prix(null,5n)],1n),opt('y',[],[prix(null,5n)],1n)]}))].join(','),'invalid,invalid');
  test('D-22','Une offre publiee doit rester publiable : forfait sans date de retour refuse, rien n est ecrit',[code(await C(salesA.key).updateOffer(o1,3n,{...v2,return:[]})),(await mine(chiefA.key,sA,o1)).version].join(','),'invalid,3');
  {const cur=await mine(chiefA.key,sA,o1);const mod={kind:cur.kind,rubric:cur.rubric,tier:cur.tier,title:cur.title,about:cur.about,departure:cur.departure,return:cur.return,depositXaf:cur.depositXaf,options:cur.options.map(o=>({id:[o.id],optionLabel:o.optionLabel,hotels:o.hotels,prices:o.prices,bedsMax:o.bedsMax}))};
   const avec=[...mod.options[0].prices,{beds:[5],priceXaf:1_000_000n,breakdown:[]}];   // un SEUL prix sans detail, ajoute aux prix existants
   const r=await C(salesA.key).updateOffer(o1,cur.version,{...mod,options:[{...mod.options[0],prices:avec},...mod.options.slice(1)]});const apres=await mine(chiefA.key,sA,o1);
   test('D-22b','Forfait Omra publie : un seul prix sans detail parmi plusieurs est refuse a la modification ; l offre publiee reste intacte et au catalogue',[code(r),apres.version===cur.version,J(apres.options)===J(cur.options),code(await anonyme.publicOffer(o1))].join(','),'invalid,true,true,ok');
   const tous=ok(await anonyme.publicOffer(o1)).options.flatMap(o=>o.prices[0]);
   test('D-22c','Chaque prix publie du forfait Omra porte un detail dont la somme egale le prix',tous.length>0&&tous.every(pr=>pr.breakdown.length>0&&pr.breakdown.reduce((x,l)=>x+l.amountXaf,0n)===pr.priceXaf),true)}
  test('D-23','Acompte superieur au plus petit prix : refuse sur une offre publiee',code(await C(salesA.key).updateOffer(o1,3n,{...v2,depositXaf:[700_001n]})),'invalid');
  // Hotels cites : garde-fous
  test('D-24','Hotel cite par une offre publiee : ne peut pas etre desactive ; cite par une offre : ne change pas de ville',[code(await C(salesA.key).setHotelActive(hM,await hv(sA,chiefA.key,hM),false)),code(await C(salesA.key).updateHotel(hM,await hv(sA,chiefA.key,hM),hot('Hotel Essai La Mecque','madinah',24_470_000n,39_611_100n)))].join(','),'invalid,invalid');
  test('D-25','Hotel public s il est cite par une offre visible ; photo lisible ; hotel non cite : introuvable',[code(await anonyme.publicHotel(hM)),code(await anonyme.hotelPhoto(hM,0n)),code(await anonyme.publicHotel(hLibre)),code(await anonyme.hotelPhoto(hLibre,0n)),code(await anonyme.publicHotel(hB))].join(','),'ok,ok,notFound,notFound,notFound');
  const prof=ok(await anonyme.sellerProfile(sA));
  test('D-26','Profil public : nom ; aucune trace des moyens de paiement dans les lectures publiques',[prof.name,J(prof).includes('PAIEMENT'),J(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,50n)).includes('PAIEMENT'),'paymentInfo' in prof].join(','),'Agence Alpha,false,false,false');
  test('D-27','Agence sans offre publiee : pas de profil public dans Commerce',code(await anonyme.sellerProfile(sB)),'notFound');
  // Contre-relecture de ChatGPT (31 decembre, 20 h 43) : le profil suit la publication COURANTE, sans attendre la relecture du registre.
  {const visa=t=>({kind:{omra:null},rubric:{visa:null},tier:[],title:t,about:'fictif',departure:[],return:[],depositXaf:[],options:[{id:[],optionLabel:'',hotels:[],prices:[prix(null,85_000n)],bedsMax:[]}]});
   const kB=C(chiefB.key),pB=async()=>code(await anonyme.sellerProfile(sB)),nB=async()=>ok(await anonyme.publicOffers({kind:[],rubric:[],seller:[sB],city:[]},0n,10n)).total;
   const b1=ok(await kB.createOffer(sB,'b1',visa('Visa Beta 1'))),b2=ok(await kB.createOffer(sB,'b2',visa('Visa Beta 2')));
   ok(await kB.publishOffer(b1,1n));ok(await kB.publishOffer(b2,1n));await settle(21_000);
   const deux=await pB();ok(await kB.suspendOffer(b1,2n));const une=await pB();
   test('D-27b','Agence avec deux offres publiees, l une retiree : une publication demeure, le profil reste',[deux,une,await nB()].join(','),'ok,ok,1');
   ok(await kB.suspendOffer(b2,2n));   // aucune relecture du registre entre le retrait et la lecture
   test('D-27c','Derniere offre publiee RETIREE par le vendeur : plus de profil public aussitot, sans attendre la relecture du registre',[await nB(),await pB()].join(','),'0,notFound');
   ok(await kB.resumeOffer(b2,3n));const revenu=await pB();ok(await C(admin).blockOffer(b2,4n,'Motif fictif D-27d'));
   test('D-27d','Derniere offre publiee BLOQUEE par le proprietaire : plus de profil public aussitot ; a la reprise le profil etait revenu',[revenu,await nB(),await pB()].join(','),'ok,0,notFound');
   ok(await C(admin).unblockOffer(b2,5n));await settle(21_000);
   test('D-27e','Apres la relecture du registre : toujours pas de profil, et aucun moyen de paiement dans un profil public',[await pB(),J(await anonyme.sellerProfile(sA)).includes('PAIEMENT')].join(','),'notFound,false')}

  // ----- Hajj : agences agreees seulement, une paire par option -----
  const hajj=(h1,h2)=>({kind:{hajj:null},rubric:{package:null},tier:[{vip:null}],title:'Hajj Essai VIP',about:'fictif',departure:[20270520],return:[20270615],depositXaf:[],options:[{id:[],optionLabel:'Paire',hotels:h2==null?[h1]:[h1,h2],prices:[prix(null,4_000_000n)],bedsMax:[4]}]});
  const hjB=ok(await C(chiefB.key).createOffer(sB,'hj',hajj(hB,hB2)));
  test('D-28','Hajj par une agence NON agreee : publication refusee',code(await C(chiefB.key).publishOffer(hjB,1n)),'hajjNotApproved');
  ok(await C(admin).setHajjApproval(A,0n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231}));
  const hj1=ok(await C(salesA.key).createOffer(sA,'hj1',hajj(hM)));const hjT=ok(await C(salesA.key).createOffer(sA,'hjT',{...hajj(hM,hD),tier:[]}));const hj=ok(await C(salesA.key).createOffer(sA,'hj',hajj(hM,hD)));
  test('D-29','Hajj agree : un seul hotel refuse ; sans categorie refuse ; paire La Mecque et Medine acceptee',[code(await C(salesA.key).publishOffer(hj1,1n)),code(await C(salesA.key).publishOffer(hjT,1n)),code(await C(salesA.key).publishOffer(hj,1n))].join(','),'invalid,invalid,ok');
  test('D-30','Filtres du catalogue : Hajj ; ville Medine ; vendeur ; les plus recentes d abord',[ok(await anonyme.publicOffers({kind:[{hajj:null}],rubric:[],seller:[],city:[]},0n,10n)).items.map(x=>x.id).join('+'),ok(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[{madinah:null}]},0n,10n)).total,ok(await anonyme.publicOffers({kind:[],rubric:[],seller:[sB],city:[]},0n,10n)).total,ok(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)).items.map(x=>x.id).join('+')].join(' | '),`${hj} | 2 | 0 | ${hj}+${o1}`);
  ok(await C(admin).setHajjApproved(A,1n,false));
  test('D-31','Agrement Hajj retire : l offre Hajj quitte aussitot le catalogue ; l Omra reste',[code(await anonyme.publicOffer(hj)),code(await anonyme.publicOffer(o1))].join(','),'notFound,ok');
  ok(await C(admin).setHajjApproval(A,2n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231}));
  test('D-31b','Agrement rendu : l offre Hajj reparait sans nouvelle publication',code(await anonyme.publicOffer(hj)),'ok');

  // ----- Blocage par le proprietaire -----
  test('D-32','Un chef d agence ne bloque pas une offre ; motif obligatoire',[code(await C(chiefA.key).blockOffer(hj,2n,'x')),code(await C(admin).blockOffer(hj,2n,''))].join(','),'forbidden,invalid');
  test('D-33','Le proprietaire bloque l offre',J(await C(admin).blockOffer(hj,2n,'Motif fictif de controle')),J({ok:3n}));
  O=await mine(chiefA.key,sA,hj);
  test('D-34','Bloquee : hors catalogue ; le vendeur voit l etat et le motif ; il ne peut ni modifier, ni publier, ni reprendre, ni retirer, ni debloquer',[code(await anonyme.publicOffer(hj)),Object.keys(O.status)[0],O.blockedReason[0],code(await C(chiefA.key).updateOffer(hj,3n,hajj(hM,hD))),code(await C(chiefA.key).publishOffer(hj,3n)),code(await C(chiefA.key).resumeOffer(hj,3n)),code(await C(chiefA.key).suspendOffer(hj,3n)),code(await C(chiefA.key).unblockOffer(hj,3n))].join(','),'notFound,blocked,Motif fictif de controle,invalid,invalid,invalid,invalid,forbidden');
  test('D-35','Le proprietaire retrouve les offres bloquees, par etat et par vendeur ; un chef d agence n y accede pas',[ok(await C(admin).adminOffers({status:[{blocked:null}],seller:[]},0n,10n)).items.map(x=>x.id).join('+'),ok(await C(admin).adminOffers({status:[{blocked:null}],seller:[sB]},0n,10n)).total,ok(await C(admin).adminOffers({status:[],seller:[sA]},0n,50n)).total===ok(await C(chiefA.key).sellerOffers(sA,0n,1n)).total,code(await C(chiefA.key).adminOffers({status:[],seller:[]},0n,10n))].join(' | '),`${hj} | 0 | true | forbidden`);
  const lgB=O.places.find(l=>l.hotel===hM);
  test('D-35b','Bloquee : les places sont figees elles aussi ; nombres et versions intacts',[code(await C(salesA.key).setPlaces(hj,hM,lgB.version,lgB.places+4n)),places(await mine(chiefA.key,sA,hj))===places(O)].join(','),'invalid,true');
  const deb=await C(admin).unblockOffer(hj,3n);O=await mine(chiefA.key,sA,hj);
  test('D-36','Deblocage (regle du proprietaire) : l offre repasse en BROUILLON, sans motif ; elle ne revient pas seule au catalogue',[J(deb),Object.keys(O.status)[0],O.blockedReason.length,code(await anonyme.publicOffer(hj))].join(','),J({ok:4n})+',draft,0,notFound');
  test('D-37','Le vendeur corrige puis republie lui-meme : l offre revient au catalogue',[J(await C(salesA.key).updateOffer(hj,4n,{...hajj(hM,hD),about:'fictif, corrige'})),J(await C(salesA.key).publishOffer(hj,5n)),code(await anonyme.publicOffer(hj))].join(','),[J({ok:5n}),J({ok:6n}),'ok'].join(','));
  ok(await C(salesA.key).suspendOffer(hj,6n));ok(await C(admin).setHajjApproved(A,3n,false));
  test('D-38','Reprise refusee sans agrement, acceptee apres',[code(await C(salesA.key).resumeOffer(hj,7n)),code(await C(admin).setHajjApproval(A,4n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231})),code(await C(salesA.key).resumeOffer(hj,7n))].join(','),'hajjNotApproved,ok,ok');
  {ok(await C(admin).blockOffer(hj,8n,'Troisieme motif fictif'));ok(await C(admin).setHajjApproved(A,5n,false));ok(await C(admin).unblockOffer(hj,9n));ok(await C(admin).setHajjApproval(A,6n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231}));
   test('D-38b','Agrement rendu alors que l offre debloquee est en brouillon : elle ne se republie PAS seule',[Object.keys((await mine(chiefA.key,sA,hj)).status)[0],code(await anonyme.publicOffer(hj))].join(','),'draft,notFound');
   test('D-38c','L agence la republie elle-meme',[code(await C(salesA.key).publishOffer(hj,10n)),code(await anonyme.publicOffer(hj))].join(','),'ok,ok')}

  // ----- Prestataire agree : ses rubriques seulement -----
  ok(await C(admin).setProvider(prov.account,0n,'Prestataire Essai',[{lodging:null}],true));
  const hP=ok(await C(prov.key).createHotel(sP,'hP',hot('Residence Prestataire','makkah',21_423_000n,39_826_206n)));
  const lodg=(rubric,hs)=>({kind:{omra:null},rubric:{[rubric]:null},tier:[],title:'Prestation fictive '+rubric,about:'',departure:[],return:[],depositXaf:[],options:[opt('',hs,[prix(null,50_000n)])]});
  const pL=ok(await C(prov.key).createOffer(sP,'pL',lodg('lodging',[hP]))),pT=ok(await C(prov.key).createOffer(sP,'pT',lodg('ticket',[]))),pH=ok(await C(prov.key).createOffer(sP,'pH',{...hajj(hP),options:[opt('',[],[prix(null,5n)])]})),pS=ok(await C(prov.key).createOffer(sP,'pS',lodg('lodging',[])));
  test('D-39a','Prestataire agree et actif, avec une offre en brouillon seulement : pas de profil public (decision du proprietaire, 31 decembre, 22 h 57)',code(await anonyme.sellerProfile(sP)),'notFound');
  test('D-39','Prestataire : hebergement publie ; billet hors agrement refuse ; Hajj refuse ; hebergement sans hotel refuse',[code(await C(prov.key).publishOffer(pL,1n)),code(await C(prov.key).publishOffer(pT,1n)),code(await C(prov.key).publishOffer(pH,1n)),code(await C(prov.key).publishOffer(pS,1n))].join(','),'ok,forbidden,hajjNotApproved,invalid');
  test('D-40','Offre du prestataire au catalogue, sous son nom ; un autre compte n agit pas a sa place',[ok(await anonyme.publicOffer(pL)).sellerName,code(await C(stranger.key).updateOffer(pL,2n,lodg('lodging',[hP]))),code(await C(chiefA.key).suspendOffer(pL,2n))].join(','),'Prestataire Essai,forbidden,forbidden');
  {const pf=async()=>{const r=await anonyme.sellerProfile(sP);return 'ok' in r?r.ok.name+':'+r.ok.rubrics.map(x=>Object.keys(x)[0]).join('+')+(J(r.ok).includes('PAIEMENT')?':PAIEMENT':''):code(r)};
   test('D-40b','Une offre publiee : le profil public du prestataire existe, avec son nom et ses rubriques, sans moyen de paiement',await pf(),'Prestataire Essai:lodging');
   const pL2=ok(await C(prov.key).createOffer(sP,'pL2',lodg('lodging',[hP])));ok(await C(prov.key).publishOffer(pL2,1n));ok(await C(prov.key).suspendOffer(pL,2n));
   test('D-40c','Deuxieme offre publiee, la premiere retiree : le profil est maintenu',await pf(),'Prestataire Essai:lodging');
   ok(await C(prov.key).suspendOffer(pL2,2n));
   test('D-40d','Plus aucune offre publiee : le profil disparait aussitot',await pf(),'notFound');
   test('D-40e','La premiere offre est reprise : le profil revient',[code(await C(prov.key).resumeOffer(pL,3n)),await pf()].join(','),'ok,Prestataire Essai:lodging')}
  ok(await C(admin).setProvider(prov.account,1n,'Prestataire Essai',[{lodging:null}],false));
  test('D-41','Prestataire desactive : hors catalogue ; liste complete fermee ; liste breve et retrait encore possibles',[code(await anonyme.publicOffer(pL)),code(await anonyme.sellerProfile(sP)),code(await C(prov.key).sellerOffers(sP,0n,10n)),code(await C(prov.key).sellerOffersBrief(sP,0n,10n)),code(await C(prov.key).createOffer(sP,'pZ',lodg('lodging',[hP]))),code(await C(prov.key).suspendOffer(pL,4n))].join(','),'notFound,notFound,suspended,ok,suspended,ok');

  // ----- Prix masques (reglage public.prices du registre) -----
  ok(await e.setSetting('public.prices',0n));await settle(21_000);
  pub=ok(await anonyme.publicOffer(o1));
  test('D-42','Prix fermes : le visiteur ne recoit ni prix, ni detail, ni acompte (absents, jamais zero)',[pub.pricesShown,pub.options[0].prices.length,pub.depositXaf.length,J(pub).includes('1550000')].join(','),'false,0,0,false');
  const hi=ok(await C(stranger.key).hello());pub=ok(await C(stranger.key).publicOffer(o1));
  test('D-43','hello() reconnait un inscrit ; il voit alors les prix',[hi.account[0]===stranger.account,hi.admin,pub.pricesShown,pub.options[0].prices[0][0].priceXaf].join(','),'true,false,true,1550000');
  ok(await e.setSetting('public.prices',1n));

  // ----- Visite libre fermee (reglage public.browse du registre) -----
  ok(await e.setSetting('public.browse',0n));await settle(21_000);
  const tous=async a=>[code(await a.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)),code(await a.publicOffer(o1)),code(await a.publicHotel(hM)),code(await a.hotelPhoto(hM,0n)),code(await a.sellerProfile(sA))].join(',');
  test('D-44','Visite fermee : sans compte, AUCUNE lecture publique (liste, offre, hotel, photo, profil)',await tous(anonyme),'browseClosed,browseClosed,browseClosed,browseClosed,browseClosed');
  test('D-45','Visite fermee : une cle sans compte reste refusee, meme apres hello()',[J(ok(await C(P(99)).hello()).account),await tous(C(P(99)))].join(' | '),'[] | browseClosed,browseClosed,browseClosed,browseClosed,browseClosed');
  test('D-46','Visite fermee : un inscrit qui n a pas appele hello() est refuse ; apres hello(), il voit tout',[await tous(C(filesA.key)),ok(await C(filesA.key).hello()).browseOpen,await tous(C(filesA.key))].join(' | '),'browseClosed,browseClosed,browseClosed,browseClosed,browseClosed | false | ok,ok,ok,ok,ok');
  test('D-47','hello() : anonyme sans compte et visite fermee ; proprietaire reconnu',[J(ok(await anonyme.hello()).account),ok(await anonyme.hello()).browseOpen,ok(await C(admin).hello()).admin].join(','),'[],false,true');
  await settle(30_000);await settle(31_000);
  test('D-48','Le resultat de hello() expire apres 60 secondes : l inscrit est de nouveau refuse tant qu il n a pas rappele',[await tous(C(filesA.key)),code(await C(filesA.key).hello()),code(await C(filesA.key).publicOffer(o1))].join(' | '),'browseClosed,browseClosed,browseClosed,browseClosed,browseClosed | ok | ok');
  ok(await e.setSetting('public.browse',1n));await settle(21_000);
  test('D-49','Visite rouverte : le visiteur relit le catalogue',await tous(anonyme),'ok,ok,ok,ok,ok');

  // ----- Agence suspendue au registre -----
  const anc0=ok(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)).anchor;await settle(21_000);
  test('D-50','Le repere de liste ne change pas quand une relecture du registre n apporte rien de nouveau',ok(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)).anchor===anc0,true);
  ok(await e.setHold(A,true,ok(await e.agency(A)).version));await settle(21_000);
  test('D-51','Agence suspendue : ses offres quittent le catalogue apres la relecture ; le repere de liste change',[code(await anonyme.publicOffer(o1)),code(await anonyme.sellerProfile(sA)),ok(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)).total,ok(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)).anchor!==anc0].join(','),'notFound,notFound,0,true');
  test('D-52','Agence suspendue : liste complete, modification, places et publication fermees',[code(await C(salesA.key).sellerOffers(sA,0n,10n)),code(await C(salesA.key).updateOffer(o1,3n,v2)),code(await C(salesA.key).setPlaces(o1,hM,2n,1n)),code(await C(salesA.key).publishOffer(hj1,1n)),code(await C(salesA.key).createOffer(sA,'sus',omra))].join(','),'suspended,suspended,suspended,suspended,suspended');
  const brief=await C(salesA.key).sellerOffersBrief(sA,0n,50n);
  test('D-53','Agence suspendue : la liste breve reste ouverte a la direction et au commercial, sans prix ni places ; pas au role Dossiers',[code(brief),Object.keys(brief.ok.items[0]).sort().join('+'),code(await C(filesA.key).sellerOffersBrief(sA,0n,10n))].join(','),'ok,id+status+title+version,forbidden');
  test('D-54','Agence suspendue : le commercial RETIRE une offre ; il ne peut pas la reprendre',[J(await C(salesA.key).suspendOffer(o1,3n)),code(await C(salesA.key).resumeOffer(o1,4n))].join(','),J({ok:4n})+',suspended');
  ok(await e.setHold(A,false,ok(await e.agency(A)).version));await settle(21_000);
  test('D-55','Suspension levee : l offre retiree reste retiree jusqu a la reprise par le vendeur',[code(await anonyme.publicOffer(o1)),code(await C(salesA.key).resumeOffer(o1,4n)),code(await anonyme.publicOffer(o1))].join(','),'notFound,ok,ok');
  // Droit retire au registre : effet immediat
  ok(await R(chiefA.key).revokeMember(A,salesA.account,1n));
  test('D-56','Droit retire au registre : le commercial ne modifie plus, ne regle plus, ne retire plus',[code(await C(salesA.key).updateOffer(o1,5n,v2)),code(await C(salesA.key).setPlaces(o1,hM,2n,1n)),code(await C(salesA.key).suspendOffer(o1,5n)),code(await C(salesA.key).sellerOffersBrief(sA,0n,10n))].join(','),'forbidden,forbidden,forbidden,forbidden');
  ok(await R(chiefA.key).restoreMember(A,salesA.account,2n));

  // ----- Plafond d'offres par vendeur (reglage du proprietaire) -----
  const nA=ok(await C(chiefA.key).sellerOffers(sA,0n,1n)).total;
  test('D-57','Reglage « offres par vendeur » abaisse au nombre actuel : la creation suivante est refusee',[code(await C(admin).setSetting('offers.perSeller',0n,nA)),code(await C(salesA.key).createOffer(sA,'plein',omra))].join(','),'ok,limit');
  ok(await C(admin).setSetting('offers.perSeller',1n,200n));
  // Le plafond change PENDANT l'attente du registre : prouve avec le registre factice, ou l'ordre est impose (F-15, commerce-lot1-attente.cjs).
  // Ici, entre deux canisters reels, l'ordre de deux appels simultanes n'est pas garanti : le reglage est donc pose d'abord, puis l'ecriture tentee.
  const lo=(await mine(chiefA.key,sA,o1)).places.find(l=>l.hotel===hM),pv=(await C(stranger.key).settings()).find(x=>x.key==='places.max').version;
  const course=[await C(admin).setSetting('places.max',pv,5n),await C(salesA.key).setPlaces(o1,hM,lo.version,8n)];
  const la=(await mine(chiefA.key,sA,o1)).places.find(l=>l.hotel===hM);
  test('D-57b','Plafond des places abaisse a 5 : 8 places refusees ensuite ; nombre et version de la ligne intacts',[course.map(code).join(','),la.places===lo.places,la.version===lo.version].join(','),'ok,invalid,true,true');
  ok(await C(admin).setSetting('places.max',pv+1n,10_000n));

  // ----- Limite stricte de 60 secondes : registre injoignable -----
  await settle(21_000);
  const st0=ok(await C(admin).status());const seenMs=Number(st0.registrySeenAt/1_000_000n),aligned=st0.registrySeenAt%1_000_000n===0n;
  test('D-58','Etat : observation fraiche, aucune relecture en echec, offres comptees',[st0.registryFresh,st0.registryFailures,st0.browseOpen,st0.pricesShown,st0.offers>0n].join(','),'true,0,true,true,true');
  await pic.stopCanister({canisterId:reg,sender:owner});
  await pic.setTime(seenMs+59_000);await pic.tick();await pic.tick();
  test('D-59','Registre arrete, 59 secondes apres la derniere observation : le catalogue repond encore',await tous(anonyme),'ok,ok,ok,ok,ok');
  const reste=st0.registrySeenAt%1_000_000n;   // l'horloge d'essai se regle a la milliseconde : on encadre la limite a une milliseconde pres
  if(!aligned){await pic.setTime(seenMs+60_000);await pic.tick();await pic.tick();
   test('D-59b','Une fraction de milliseconde AVANT 60 secondes (age : 60 s moins '+reste+' ns) : le catalogue repond encore',await tous(anonyme),'ok,ok,ok,ok,ok')}
  await pic.setTime(seenMs+(aligned?60_000:60_001));await pic.tick();await pic.tick();
  test('D-60','A 60 secondes'+(aligned?' exactement':' (moins d une milliseconde apres la limite)')+' : CHAQUE lecture publique rend « indisponible », hello() anonyme aussi',[await tous(anonyme),await tous(C(filesA.key)),code(await anonyme.hello())].join(' | '),'unavailable,unavailable,unavailable,unavailable,unavailable | unavailable,unavailable,unavailable,unavailable,unavailable | unavailable');
  test('D-61','Registre arrete : aucune ecriture, erreur registry ; hello() d un inscrit aussi',[code(await C(salesA.key).createOffer(sA,'panne',omra)),code(await C(salesA.key).setPlaces(o1,hM,2n,7n)),code(await C(stranger.key).hello())].join(','),'registry,registry,registry');
  await settle(21_000);await settle(21_000);
  await pic.startCanister({canisterId:reg,sender:owner});
  const st1=ok(await C(admin).status());
  test('D-62','Au retour du registre, avant la relecture suivante : au moins trois echecs de suite comptes, observation non fraiche, catalogue encore indisponible',[st1.registryFailures>=3n,st1.registryFresh,code(await anonyme.publicOffer(o1))].join(','),'true,false,unavailable');
  await settle(21_000);const st2=ok(await C(admin).status());
  test('D-63','Apres une relecture reussie : catalogue rouvert, compteur d echecs remis a zero ; rien n a ete ecrit pendant la panne ; la meme cle aboutit',[code(await anonyme.publicOffer(o1)),st2.registryFresh,st2.registryFailures,places(await mine(chiefA.key,sA,o1)).includes(`${hM}:10:v2`),code(await C(salesA.key).createOffer(sA,'panne',omra))].join(','),'ok,true,0,true,ok');

  // ----- Service retire du registre -----
  ok(await e.setService(com,false));await settle(21_000);await settle(21_000);await settle(21_000);
  test('D-64','Service retire du registre : apres 60 secondes le catalogue est indisponible ; aucune ecriture',[code(await anonyme.publicOffer(o1)),code(await C(salesA.key).suspendOffer(o1,5n))].join(','),'unavailable,forbidden');
  ok(await e.setService(com,true));await settle(21_000);

  // ----- Mise a jour du service : donnees conservees, minuterie relancee -----
  const avant=J([ok(await C(chiefA.key).sellerOffers(sA,0n,50n)),ok(await C(prov.key).sellerOffersBrief(sP,0n,50n)),ok(await C(admin).adminOffers({status:[],seller:[]},0n,50n))]);
  await pic.upgradeCanister({canisterId:com,sender:owner,wasm:comW,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});
  await settle();
  const apres=J([ok(await C(chiefA.key).sellerOffers(sA,0n,50n)),ok(await C(prov.key).sellerOffersBrief(sP,0n,50n)),ok(await C(admin).adminOffers({status:[],seller:[]},0n,50n))]);
  test('D-65','Mise a jour du service : offres, options, places, etats et motifs conserves a l identique',apres===avant,true);
  await settle(45_000);await settle(45_000);
  test('D-66','Apres la mise a jour, la relecture du registre continue : catalogue toujours disponible 90 secondes plus tard',[code(await anonyme.publicOffer(o1)),ok(await C(admin).status()).registryFresh].join(','),'ok,true');
  const idApres=ok(await C(salesA.key).createOffer(sA,'apres',omra));
  test('D-67','Apres la mise a jour, les numeros ne resservent pas',idApres>pH&&idApres>hj,true);
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
