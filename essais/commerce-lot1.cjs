'use strict';
// Service Commerce, lot 1, etape 1 : plateforme, vendeurs, hotels, photos (reserves de la contre-relecture de ChatGPT comprises). DEUX canisters reels sous PocketIC : le registre R4 et Commerce.
// Identites, agences et hotels fictifs. node essais/commerce-lot1.cjs
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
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
 const didBuilt=fs.readFileSync(path.join(B,'Commerce/build/Commerce.did')),didFrozen=fs.readFileSync(path.resolve(__dirname,'../contrat/Commerce-lot3b.did'));   // lot 3b : le contrat gele en vigueur ; contrat-lot3a-inchange prouve que les 69 methodes precedentes n'ont pas bouge
 test('C-0','Le service compile produit exactement le contrat gele, octet pour octet',didBuilt.equals(didFrozen),true);
 const server=await PocketIcServer.start();let pic;
 try{
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  const reg=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:reg,wasm:regW,arg:IDL.encode([IDL.Principal],[admin])});
  const com=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:com,wasm:comW,arg:IDL.encode([IDL.Principal],[reg])});
  const R=p=>{const a=pic.createActor({canisterId:reg,idlFactory:regIdl});a.setPrincipal(p);return a};
  // Un message refuse par le filtre d'entree du service (avant toute acceptation, sans cout pour lui) est note « filtre ».
  const filtre=a=>new Proxy(a,{get:(t,m)=>typeof t[m]!=='function'||m==='setPrincipal'?t[m]:async(...x)=>{try{return await t[m](...x)}catch(e){if(String(e&&e.message).includes('canister_inspect_message'))return {err:{filtre:null}};throw e}}});
  const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return filtre(a)};
  const e=R(admin);
  const person=async n=>{const a=R(P(n));const account=ok(await a.register());ok(await a.setRecovery(P(n+1)));return {key:P(n),account}};
  const chiefA=await person(10),chiefB=await person(20),salesA=await person(30),filesA=await person(40),prov=await person(50),stranger=await person(60);
  const mk=async(name,key,c)=>{const ag=ok(await e.registerAgency({name,country:'CF',city:'Bangui',reference:'R-'+key,key,validUntil:BigInt(t0+200*day)*1000000n}));
   ok(await e.activate(ag,ok(await e.agency(ag)).version));ok(await R(c.key).acceptChief(ok(await e.proposeChief(ag,c.account,'n-'+key))));return ag};
  const A=await mk('Agence Alpha','A',chiefA),Bg=await mk('Agence Beta','B',chiefB);
  ok(await R(chiefA.key).setMember(A,salesA.account,{sales:null},0n));ok(await R(chiefA.key).setMember(A,filesA.account,{files:null},0n));
  const sA={agency:A},sB={agency:Bg};const hotel={name:'Hotel Essai Ajyad',city:{makkah:null},gps:[{latE6:21_419_000n,lonE6:39_826_206n}],declaredDistanceM:[],about:'fictif'};

  // ----- Le service n'est pas encore enregistre au registre : tout est refuse, rien n'est ecrit -----
  test('C-1','Service non enregistre au registre : une creation d hotel est refusee',code(await C(chiefA.key).createHotel(sA,'k1',hotel)),'forbidden');
  ok(await e.setService(com,true));
  // ----- Hotels -----
  const h1=await C(salesA.key).createHotel(sA,'k1',hotel);test('C-2','Le commercial de l agence cree un hotel',code(h1),'ok');
  test('C-3','Rejeu : meme cle, meme contenu, meme numero',J(await C(salesA.key).createHotel(sA,'k1',hotel)),J(h1));
  test('C-4','Rejeu : meme cle, contenu different, conflit',code(await C(salesA.key).createHotel(sA,'k1',{...hotel,name:'Autre'})),'conflict');
  const list=ok(await C(chiefA.key).sellerHotels(sA,0n,10n));const H=list.items[0];
  test('C-5','Distance calculee par la plateforme depuis le GPS (environ 390 m), signalee comme calculee',[H.distanceComputed,H.distanceM[0]>350n&&H.distanceM[0]<430n].join(','),'true,true');
  const h2=ok(await C(salesA.key).createHotel(sA,'k2',{...hotel,name:'Hotel Essai Sans GPS',gps:[],declaredDistanceM:[900n]}));const H2=ok(await C(chiefA.key).sellerHotels(sA,0n,10n)).items.find(x=>x.id===h2);
  test('C-6','Sans GPS : distance declaree, signalee comme declaree',[H2.distanceComputed,H2.distanceM[0]].join(','),'false,900');
  test('C-7','Un chef d une AUTRE agence ne cree rien chez Alpha',code(await C(chiefB.key).createHotel(sA,'k9',hotel)),'forbidden');
  test('C-8','Un chef d une autre agence ne lit pas les hotels d Alpha',code(await C(chiefB.key).sellerHotels(sA,0n,10n)),'forbidden');
  test('C-9','Un chef d une autre agence ne modifie pas un hotel d Alpha',code(await C(chiefB.key).updateHotel(h1.ok,1n,{...hotel,name:'Pirate'})),'forbidden');
  test('C-9b','Un numero d hotel inconnu donne la MEME reponse que l hotel d un autre (aucun indice d existence)',[code(await C(chiefB.key).updateHotel(9999n,1n,hotel)),code(await C(chiefB.key).sellerHotelPhoto(9999n,0n)),code(await C(chiefB.key).setHotelActive(9999n,1n,false)),code(await filtre(pic.createActor({canisterId:com,idlFactory:comIdl})).updateHotel(9999n,1n,hotel))].join(','),'forbidden,forbidden,forbidden,filtre');
  test('C-10','Un inscrit sans agence est refuse',code(await C(stranger.key).createHotel(sA,'k8',hotel)),'forbidden');
  test('C-11','Un anonyme est refuse des l entree, avant toute acceptation',code(await filtre(pic.createActor({canisterId:com,idlFactory:comIdl})).createHotel(sA,'k7',hotel)),'filtre');
  test('C-12','Le role Dossiers ne cree pas d hotel',code(await C(filesA.key).createHotel(sA,'k6',hotel)),'forbidden');
  test('C-13','Version depassee : refus',code(await C(salesA.key).updateHotel(h1.ok,7n,hotel)),'stale');
  test('C-14','Modification avec la bonne version',J(await C(salesA.key).updateHotel(h1.ok,1n,{...hotel,about:'fictif, modifie'})),J({ok:2n}));
  test('C-15','GPS hors limites : refuse',code(await C(salesA.key).createHotel(sA,'k5',{...hotel,gps:[{latE6:95_000_000n,lonE6:0n}]})),'invalid');
  const bord=async(k,lat,lon)=>{const r=await C(salesA.key).createHotel(sA,k,{...hotel,name:'Hotel Essai '+k,gps:[{latE6:lat,lonE6:lon}]});return 'ok' in r?String(ok(await C(chiefA.key).sellerHotels(sA,0n,50n)).items.find(x=>x.id===r.ok).distanceM[0]):code(r)};
  const dPole=await bord('g1',90_000_000n,180_000_000n),dSud=await bord('g2',-90_000_000n,-180_000_000n),dAnti=await bord('g3',-21_422_487n,-140_173_794n);
  test('C-15b','Coordonnees aux bornes acceptees sans arret ; a l oppose du globe, environ 20 015 km a vol d oiseau ; une unite au-dela des bornes refusee',[Number(dPole)>7_000_000,Number(dSud)>12_000_000,Math.abs(Number(dAnti)-20_015_087)<2_000,await bord('g4',90_000_001n,0n),await bord('g5',0n,-180_000_001n)].join(','),'true,true,true,invalid,invalid');
  // ----- Deux ecritures en meme temps -----
  const deux=await Promise.all([C(salesA.key).updateHotel(h2,1n,{...hotel,name:'Course A',gps:[],declaredDistanceM:[900n]}),C(chiefA.key).updateHotel(h2,1n,{...hotel,name:'Course B',gps:[],declaredDistanceM:[900n]})]);
  test('C-15c','Deux modifications en meme temps sur la meme version : une seule reussit, l autre est perimee',deux.map(code).sort().join(','),'ok,stale');
  const ev0=ok(await C(admin).status()).events,nb0=ok(await C(chiefA.key).sellerHotels(sA,0n,1n)).total;
  const jum=await Promise.all([C(salesA.key).createHotel(sA,'jumeaux',hotel),C(chiefA.key).createHotel(sA,'jumeaux',hotel)]);
  test('C-15d','Deux creations en meme temps, meme cle, meme contenu : un seul hotel, un seul evenement au journal',[J(jum[0])===J(jum[1]),ok(await C(chiefA.key).sellerHotels(sA,0n,1n)).total-nb0,ok(await C(admin).status()).events-ev0].join(','),'true,1,1');
  const memeCle=[await C(salesA.key).createHotel(sA,'partagee',hotel),await C(chiefB.key).createHotel(sB,'partagee',hotel)];
  test('C-15e','La meme cle chez deux vendeurs : deux hotels distincts',[code(memeCle[0]),code(memeCle[1]),memeCle[0].ok!==memeCle[1].ok].join(','),'ok,ok,true');
  // ----- Duree de la decision du registre -----
  ok(await e.setDecisionTtl(0n));
  test('C-15f','Decision du registre de duree nulle : deja echue quand Commerce la recoit, donc « verification indisponible » (registry), pas « interdit » : le droit n est plus verifiable',code(await C(chiefA.key).createHotel(sA,'ttl0',hotel)),'registry');
  ok(await e.setDecisionTtl(5_000_000_000n));
  // ----- Droit retire au registre : effet immediat dans Commerce -----
  ok(await R(chiefA.key).revokeMember(A,salesA.account,1n));
  test('C-16','Droit retire au registre : le commercial est aussitot refuse dans Commerce',code(await C(salesA.key).updateHotel(h1.ok,2n,hotel)),'forbidden');
  test('C-16b','Droit retire : meme le rejeu d une ancienne cle, deja aboutie, est refuse',code(await C(salesA.key).createHotel(sA,'k1',hotel)),'forbidden');
  test('C-17','L hotel n a pas change',ok(await C(chiefA.key).sellerHotels(sA,0n,10n)).items.find(x=>x.id===h1.ok).version,2n);
  // ----- Photos -----
  const img=(type,n)=>{const b=new Uint8Array(n).fill(7);b.set(type==='jpeg'?[0xFF,0xD8,0xFF]:type==='png'?[0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]:[0x52,0x49,0x46,0x46,0,0,0,0,0x57,0x45,0x42,0x50]);return b};
  const jpg=img('jpeg',2000),png=img('png',2000);
  test('C-18','Ajout d une photo',code(await C(chiefA.key).addHotelPhoto(h1.ok,2n,'image/jpeg',jpg)),'ok');
  test('C-19','Type de fichier refuse',code(await C(chiefA.key).addHotelPhoto(h1.ok,3n,'application/pdf',jpg)),'invalid');
  test('C-20','Photo trop lourde refusee (plus de 300 Ko)',code(await C(chiefA.key).addHotelPhoto(h1.ok,3n,'image/jpeg',img('jpeg',300_001))),'invalid');
  test('C-20b','Premiers octets : un JPEG annonce PNG, un contenu factice et un fichier vide sont refuses ; un WebP est accepte puis retire',[code(await C(chiefA.key).addHotelPhoto(h1.ok,3n,'image/png',jpg)),code(await C(chiefA.key).addHotelPhoto(h1.ok,3n,'image/jpeg',new Uint8Array(2000).fill(7))),code(await C(chiefA.key).addHotelPhoto(h1.ok,3n,'image/jpeg',new Uint8Array(0))),code(await C(chiefA.key).addHotelPhoto(h1.ok,3n,'image/webp',img('webp',500))),code(await C(chiefA.key).removeHotelPhoto(h1.ok,4n,1n))].join(','),'invalid,invalid,invalid,ok,ok');
  let v=5n;for(let i=0;i<4;i++){ok(await C(chiefA.key).addHotelPhoto(h1.ok,v,'image/png',png));v++}
  test('C-21','Sixieme photo refusee : cinq au plus',code(await C(chiefA.key).addHotelPhoto(h1.ok,v,'image/png',png)),'limit');
  test('C-22','Le vendeur relit sa photo ; une autre agence non',[code(await C(chiefA.key).sellerHotelPhoto(h1.ok,0n)),code(await C(chiefB.key).sellerHotelPhoto(h1.ok,0n))].join(','),'ok,forbidden');
  test('C-23','Retrait d une photo',code(await C(chiefA.key).removeHotelPhoto(h1.ok,v,0n)),'ok');
  // ----- Moyens de paiement : direction seule -----
  ok(await R(chiefA.key).restoreMember(A,salesA.account,2n));
  test('C-24','Le commercial ne peut PAS modifier les moyens de paiement',code(await C(salesA.key).setPaymentInfo(sA,0n,'Mobile money 000 (pirate)')),'forbidden');
  test('C-25','Le chef les modifie',J(await C(chiefA.key).setPaymentInfo(sA,0n,'Mobile money fictif 70 00 00 01')),J({ok:1n}));
  test('C-26','Le chef d une autre agence ne les modifie pas',code(await C(chiefB.key).setPaymentInfo(sA,1n,'x')),'forbidden');
  const sheet=ok(await C(chiefA.key).sellerSheet(sA));test('C-27','La fiche privee du vendeur les contient',sheet.paymentInfo,'Mobile money fictif 70 00 00 01');
  test('C-27b','La fiche privee porte le nom et l etat lus au registre, jamais une valeur par defaut',[sheet.profile.name,sheet.profile.active].join(','),'Agence Alpha,true');
  // ----- Plateforme : l'administrateur est celui du registre -----
  test('C-28','Un chef d agence ne peut pas agreer le Hajj',code(await C(chiefA.key).setHajjApproval(A,0n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231})),'forbidden');
  test('C-29','Le proprietaire agree une agence pour le Hajj',J(await C(admin).setHajjApproval(A,0n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231})),J({ok:1n}));
  test('C-29b','Agrement Hajj sur un numero d agence qui n existe pas : refuse pour le proprietaire (introuvable), a l octroi comme au retrait, et sans indice pour un autre',[code(await C(admin).setHajjApproval(9999n,0n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231})),code(await C(chiefA.key).setHajjApproval(9999n,0n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231})),code(await C(admin).setHajjApproved(9999n,0n,false))].join(','),'notFound,forbidden,notFound');
  test('C-30','Version attendue depassee sur l agrement',code(await C(admin).setHajjApproved(A,0n,false)),'stale');
  test('C-31','L agrement est visible dans la fiche ; pas chez Beta',[ok(await C(chiefA.key).sellerSheet(sA)).profile.hajjApproved,ok(await C(chiefB.key).sellerSheet(sB)).profile.hajjApproved].join(','),'true,false');
  test('C-32','Reglage : le proprietaire passe les photos a 3 par hotel',J(await C(admin).setSetting('photos.max',0n,3n)),J({ok:1n}));
  test('C-33','Reglage hors bornes, cle inconnue, version depassee, non proprietaire',[code(await C(admin).setSetting('photos.max',1n,99n)),code(await C(admin).setSetting('inconnu',0n,1n)),code(await C(admin).setSetting('photos.max',0n,4n)),code(await C(chiefA.key).setSetting('photos.max',1n,4n))].join(','),'invalid,notFound,stale,forbidden');
  test('C-34','Les reglages sont lisibles avec leur version',(x=>[x.value,x.min,x.max,x.default,x.version].join(','))((await C(stranger.key).settings()).find(x=>x.key==='photos.max')),'3,0,10,5,1');
  // ----- Prestataire agree -----
  const sP={provider:prov.account};
  test('C-35','Compte non agree : refuse comme prestataire',code(await C(prov.key).createHotel(sP,'p1',hotel)),'forbidden');
  test('C-36','Le proprietaire agree un prestataire d hebergement',J(await C(admin).setProvider(prov.account,0n,'Prestataire Essai',[{lodging:null}],true)),J({ok:1n}));
  const nbP=async()=>ok(await C(admin).status()).providers;const nbP0=await nbP();
  test('C-36b','Agrement sur un numero de compte qui n existe pas encore : refuse pour le proprietaire (introuvable), actif ou non ; aucune ligne ecrite',[code(await C(admin).setProvider(9999n,0n,'Fantome',[{visa:null}],true)),code(await C(admin).setProvider(9999n,0n,'Fantome',[{visa:null}],false)),code(await C(admin).setProvider(0n,0n,'Fantome',[{visa:null}],true)),await nbP()-nbP0].join(','),'notFound,notFound,notFound,0');
  test('C-36c','Un autre appelant n apprend pas si le compte existe : meme refus sur un compte reel et sur un numero futur ; un anonyme aussi',[code(await C(chiefA.key).setProvider(9999n,0n,'X',[{visa:null}],true)),code(await C(chiefA.key).setProvider(stranger.account,0n,'X',[{visa:null}],true)),code(await filtre(pic.createActor({canisterId:com,idlFactory:comIdl})).setProvider(9999n,0n,'X',[{visa:null}],true))].join(','),'forbidden,forbidden,filtre');
  test('C-36d','Version depassee sur un compte reel : refusee comme avant',code(await C(admin).setProvider(prov.account,0n,'Prestataire Essai',[{lodging:null}],true)),'stale');
  test('C-37','Transport, forfait ou rubrique en double interdits a un prestataire',[code(await C(admin).setProvider(stranger.account,0n,'X',[{transport:null}],true)),code(await C(admin).setProvider(stranger.account,0n,'X',[{package:null}],true)),code(await C(admin).setProvider(stranger.account,0n,'X',[{visa:null},{visa:null}],true))].join(','),'invalid,invalid,invalid');
  ok(await C(admin).setProvider(stranger.account,0n,'Prestataire Visa Essai',[{visa:null}],true));
  test('C-37b','Un prestataire agree pour le visa seulement ne prepare pas d hotel',code(await C(stranger.key).createHotel({provider:stranger.account},'v1',hotel)),'forbidden');
  const fp=ok(await C(prov.key).sellerSheet(sP));test('C-37c','Fiche privee du prestataire : nom et rubriques de son agrement',[fp.profile.name,fp.profile.active,fp.profile.rubrics.map(x=>Object.keys(x)[0]).join('+')].join(','),'Prestataire Essai,true,lodging');
  test('C-38','Le prestataire cree son hotel',code(await C(prov.key).createHotel(sP,'p1',hotel)),'ok');
  test('C-39','Un autre compte ne peut pas agir au nom du prestataire',code(await C(stranger.key).createHotel(sP,'p2',hotel)),'forbidden');
  test('C-40','Un prestataire ne touche pas aux hotels d une agence',code(await C(prov.key).updateHotel(h1.ok,ok(await C(chiefA.key).sellerHotels(sA,0n,10n)).items.find(x=>x.id===h1.ok).version,hotel)),'forbidden');
  ok(await C(admin).setProvider(prov.account,1n,'Prestataire Essai',[{lodging:null}],false));
  test('C-41','Prestataire desactive : refuse',code(await C(prov.key).createHotel(sP,'p3',hotel)),'suspended');
  ok(await C(admin).setProvider(prov.account,2n,'Prestataire Essai',[{lodging:null}],true));
  test('C-41b','Prestataire retabli : il agit de nouveau, et la cle refusee pendant la desactivation aboutit',code(await C(prov.key).createHotel(sP,'p3',hotel)),'ok');
  // ----- Rubrique hebergement retiree a un prestataire deja actif -----
  const hp=async()=>ok(await C(prov.key).sellerHotels(sP,0n,10n)).items[0];let HP=await hp();
  ok(await C(prov.key).addHotelPhoto(HP.id,HP.version,'image/jpeg',jpg));HP=await hp();const aboutHP=HP.about;
  ok(await C(admin).setProvider(prov.account,3n,'Prestataire Essai',[{visa:null}],true));
  const sansHeb=[code(await C(prov.key).updateHotel(HP.id,HP.version,{...hotel,about:'apres le retrait de la rubrique'})),code(await C(prov.key).addHotelPhoto(HP.id,HP.version,'image/jpeg',jpg)),code(await C(prov.key).createHotel(sP,'p4',hotel))];
  const retraits=[code(await C(prov.key).removeHotelPhoto(HP.id,HP.version,0n))];HP=await hp();retraits.push(code(await C(prov.key).setHotelActive(HP.id,HP.version,false)));HP=await hp();
  sansHeb.push(code(await C(prov.key).setHotelActive(HP.id,HP.version,true)));
  test('C-41c','Rubrique hebergement retiree : le prestataire ne modifie plus un hotel, n y ajoute pas de photo, n en cree pas, n en reactive pas',sansHeb.join(','),'forbidden,forbidden,forbidden,forbidden');
  test('C-41d','Rubrique hebergement retiree : retirer une photo et desactiver un hotel restent possibles ; le descriptif n a pas change',[retraits.join(','),HP.photos,HP.active,HP.about===aboutHP].join(','),'ok,ok,0,false,true');
  ok(await C(admin).setProvider(prov.account,4n,'Prestataire Essai',[{lodging:null}],true));
  test('C-41e','Rubrique hebergement rendue : il reactive son hotel',code(await C(prov.key).setHotelActive(HP.id,HP.version,true)),'ok');
  // ----- Agence suspendue, administrateur remplace, service retire -----
  ok(await e.setHold(A,true,ok(await e.agency(A)).version));
  test('C-42','Agence suspendue au registre : plus de creation',code(await C(chiefA.key).createHotel(sA,'k20',hotel)),'suspended');
  ok(await e.setHold(A,false,ok(await e.agency(A)).version));
  ok(await e.proposeAdmin(P(70)));ok(await R(P(70)).acceptAdmin());
  test('C-43','Administrateur remplace au registre : l ancien est refuse dans Commerce, le nouveau accepte',[code(await C(admin).setSetting('photos.max',1n,5n)),code(await C(P(70)).setSetting('photos.max',1n,5n))].join(','),'forbidden,ok');
  ok(await R(P(70)).setService(com,false));
  test('C-44','Service retire au registre : Commerce ne peut plus rien autoriser',[code(await C(chiefA.key).createHotel(sA,'k21',hotel)),code(await C(P(70)).status())].join(','),'forbidden,forbidden');
  ok(await R(P(70)).setService(com,true));
  // ----- Plafonds de poids des photos (reglages du proprietaire) -----
  const adm=C(P(70)),gros=img('jpeg',300_000),hvA=async id=>ok(await C(chiefA.key).sellerHotels(sA,0n,50n)).items.find(x=>x.id===id).version;
  ok(await adm.setSetting('photoBytes.perSeller',0n,1_000_000n));
  for(let i=0;i<3;i++)ok(await C(chiefA.key).addHotelPhoto(h2,await hvA(h2),'image/jpeg',gros));
  test('C-44b','Plafond de poids par vendeur (regle a 1 Mo) : la photo de trop est refusee ; un retrait reste possible, puis l ajout passe',[code(await C(chiefA.key).addHotelPhoto(h2,await hvA(h2),'image/jpeg',gros)),code(await C(chiefA.key).removeHotelPhoto(h2,await hvA(h2),0n)),code(await C(chiefA.key).addHotelPhoto(h2,await hvA(h2),'image/jpeg',gros))].join(','),'limit,ok,ok');
  ok(await adm.setSetting('photoBytes.total',0n,1_000_000n));const hBeta=memeCle[1].ok;
  test('C-44c','Plafond de poids du service entier (regle a 1 Mo) : refuse aussi a un autre vendeur',code(await C(chiefB.key).addHotelPhoto(hBeta,1n,'image/jpeg',gros)),'limit');
  // ----- Registre injoignable -----
  await pic.stopCanister({canisterId:reg,sender:owner});
  test('C-45','Registre arrete : erreur registry, rien n est ecrit',code(await C(chiefA.key).createHotel(sA,'k22',hotel)),'registry');
  await pic.startCanister({canisterId:reg,sender:owner});
  test('C-46','Registre revenu : la meme cle aboutit',code(await C(chiefA.key).createHotel(sA,'k22',hotel)),'ok');
  const st=ok(await C(P(70)).status());const tot=async(k,s)=>ok(await C(k).sellerHotels(s,0n,1n)).total;
  test('C-47','Etat lu par le proprietaire : tous les hotels et les prestataires sont comptes',[st.hotels===await tot(chiefA.key,sA)+await tot(chiefB.key,sB)+await tot(prov.key,sP),st.providers].join(','),'true,2');
  // ----- Mise a jour du service avec donnees conservees -----
  const before=J(ok(await C(chiefA.key).sellerHotels(sA,0n,10n)).items);
  await pic.upgradeCanister({canisterId:com,sender:owner,wasm:comW,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});
  test('C-48','Mise a jour du service : hotels, photos et reglages conserves',[J(ok(await C(chiefA.key).sellerHotels(sA,0n,10n)).items)===before,code(await C(chiefA.key).sellerHotelPhoto(h1.ok,0n)),(await C(stranger.key).settings()).find(x=>x.key==='photos.max').value].join(','),'true,ok,5');
  test('C-49','Apres la mise a jour, le rejeu d une cle deja aboutie rend le meme numero',J(await C(chiefA.key).createHotel(sA,'k22',hotel)),J({ok:(await C(chiefA.key).sellerHotels(sA,0n,50n)).ok.items.at(-1).id}));
  // ----- Filtre d'entree (revue de securite du 31 decembre) : un message trop gros ou anonyme est refuse AVANT d'etre accepte, donc sans cout -----
  const offreDe=about=>({kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa',about,departure:[],return:[],depositXaf:[],options:[]});
  const cout=async f=>{const b0=await pic.getCyclesBalance(com);const r=code(await f());return [r,Number(b0)-Number(await pic.getCyclesBalance(com))]};
  const [enorme,cGros]=await cout(()=>C(stranger.key).createOffer(sA,'gros',offreDe('x'.repeat(1_900_000))));
  const [grosAnon,cAnon]=await cout(()=>filtre(pic.createActor({canisterId:com,idlFactory:comIdl})).createOffer(sA,'gros2',offreDe('x'.repeat(1_900_000))));
  test('C-50','Message de 1,9 Mo, d un inscrit sans droit puis d un anonyme : refuse a l entree, et le service ne paie rien (moins de 100 millions de cycles ; pres de 4 milliards sans filtre)',[enorme,grosAnon,cGros<100_000_000,cAnon<100_000_000].join(','),'filtre,filtre,true,true');
  const plein='\u{1F54B}'.repeat(4000);   // 4000 caracteres de 4 octets : le plus long descriptif admis
  test('C-51','Les plus gros contenus admis passent le filtre : descriptif d offre de 4000 caracteres larges, fiche d hotel de 1000, moyens de paiement de 500',[code(await C(chiefA.key).createOffer(sA,'plein',offreDe(plein))),code(await C(chiefA.key).createHotel(sA,'plein',{...hotel,name:'\u{1F54B}'.repeat(120),about:'\u{1F54B}'.repeat(1000)})),code(await C(chiefA.key).setPaymentInfo(sA,999_999n,'\u{1F54B}'.repeat(500)))].join(','),'ok,ok,stale');
  const pmax=Number((await C(stranger.key).settings()).find(x=>x.key==='photo.maxBytes').value),jpeg=n=>{const b=new Uint8Array(n).fill(7);b.set([0xFF,0xD8,0xFF]);return b};
  test('C-52','Photo : au poids maximal elle passe le filtre (refusee ensuite pour sa version) ; 2000 octets de plus, refusee a l entree',[code(await C(chiefA.key).addHotelPhoto(h1.ok,999_999n,'image/jpeg',jpeg(pmax))),code(await C(chiefA.key).addHotelPhoto(h1.ok,999_999n,'image/jpeg',jpeg(pmax+2000)))].join(','),'stale,filtre');
  const visiteur=filtre(pic.createActor({canisterId:com,idlFactory:comIdl}));
  test('C-53','Le visiteur anonyme garde ses lectures et hello() ; ses ecritures sont refusees a l entree',[code(await visiteur.hello()),(await visiteur.settings()).length>0,code(await visiteur.setSetting('photos.max',0n,1n)),code(await visiteur.blockOffer(1n,1n,'x'))].join(','),'ok,true,filtre,filtre');
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
