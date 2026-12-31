'use strict';
// Service Commerce, lot 1, etape 1 : plateforme, vendeurs, hotels, photos. DEUX canisters reels sous PocketIC : le registre R4 et Commerce.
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
 const didBuilt=fs.readFileSync(path.join(B,'Commerce/build/Commerce.did')),didFrozen=fs.readFileSync(path.resolve(__dirname,'../contrat/Commerce-lot1.did'));
 test('C-0','Le service compile produit exactement le contrat gele, octet pour octet',didBuilt.equals(didFrozen),true);
 const server=await PocketIcServer.start();let pic;
 try{
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  const reg=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:reg,wasm:regW,arg:IDL.encode([IDL.Principal],[admin])});
  const com=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:com,wasm:comW,arg:IDL.encode([IDL.Principal],[reg])});
  const R=p=>{const a=pic.createActor({canisterId:reg,idlFactory:regIdl});a.setPrincipal(p);return a};const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return a};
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
  test('C-10','Un inscrit sans agence est refuse',code(await C(stranger.key).createHotel(sA,'k8',hotel)),'forbidden');
  test('C-11','Un anonyme est refuse',code(await pic.createActor({canisterId:com,idlFactory:comIdl}).createHotel(sA,'k7',hotel)),'unauthenticated');
  test('C-12','Le role Dossiers ne cree pas d hotel',code(await C(filesA.key).createHotel(sA,'k6',hotel)),'forbidden');
  test('C-13','Version depassee : refus',code(await C(salesA.key).updateHotel(h1.ok,7n,hotel)),'stale');
  test('C-14','Modification avec la bonne version',J(await C(salesA.key).updateHotel(h1.ok,1n,{...hotel,about:'fictif, modifie'})),J({ok:2n}));
  test('C-15','GPS hors limites : refuse',code(await C(salesA.key).createHotel(sA,'k5',{...hotel,gps:[{latE6:95_000_000n,lonE6:0n}]})),'invalid');
  // ----- Droit retire au registre : effet immediat dans Commerce -----
  ok(await R(chiefA.key).revokeMember(A,salesA.account,1n));
  test('C-16','Droit retire au registre : le commercial est aussitot refuse dans Commerce',code(await C(salesA.key).updateHotel(h1.ok,2n,hotel)),'forbidden');
  test('C-17','L hotel n a pas change',ok(await C(chiefA.key).sellerHotels(sA,0n,10n)).items.find(x=>x.id===h1.ok).version,2n);
  // ----- Photos -----
  const jpg=new Uint8Array(2000).fill(7);
  test('C-18','Ajout d une photo',code(await C(chiefA.key).addHotelPhoto(h1.ok,2n,'image/jpeg',jpg)),'ok');
  test('C-19','Type de fichier refuse',code(await C(chiefA.key).addHotelPhoto(h1.ok,3n,'application/pdf',jpg)),'invalid');
  test('C-20','Photo trop lourde refusee (plus de 300 Ko)',code(await C(chiefA.key).addHotelPhoto(h1.ok,3n,'image/jpeg',new Uint8Array(300_001))),'invalid');
  let v=3n;for(let i=0;i<4;i++){ok(await C(chiefA.key).addHotelPhoto(h1.ok,v,'image/png',jpg));v++}
  test('C-21','Sixieme photo refusee : cinq au plus',code(await C(chiefA.key).addHotelPhoto(h1.ok,v,'image/png',jpg)),'limit');
  test('C-22','Le vendeur relit sa photo ; une autre agence non',[code(await C(chiefA.key).sellerHotelPhoto(h1.ok,0n)),code(await C(chiefB.key).sellerHotelPhoto(h1.ok,0n))].join(','),'ok,forbidden');
  test('C-23','Retrait d une photo',code(await C(chiefA.key).removeHotelPhoto(h1.ok,v,0n)),'ok');
  // ----- Moyens de paiement : direction seule -----
  ok(await R(chiefA.key).restoreMember(A,salesA.account,2n));
  test('C-24','Le commercial ne peut PAS modifier les moyens de paiement',code(await C(salesA.key).setPaymentInfo(sA,0n,'Mobile money 000 (pirate)')),'forbidden');
  test('C-25','Le chef les modifie',J(await C(chiefA.key).setPaymentInfo(sA,0n,'Mobile money fictif 70 00 00 01')),J({ok:1n}));
  test('C-26','Le chef d une autre agence ne les modifie pas',code(await C(chiefB.key).setPaymentInfo(sA,1n,'x')),'forbidden');
  const sheet=ok(await C(chiefA.key).sellerSheet(sA));test('C-27','La fiche privee du vendeur les contient',sheet.paymentInfo,'Mobile money fictif 70 00 00 01');
  // ----- Plateforme : l'administrateur est celui du registre -----
  test('C-28','Un chef d agence ne peut pas agreer le Hajj',code(await C(chiefA.key).setHajjApproved(A,0n,true)),'forbidden');
  test('C-29','Le proprietaire agree une agence pour le Hajj',J(await C(admin).setHajjApproved(A,0n,true)),J({ok:1n}));
  test('C-30','Version attendue depassee sur l agrement',code(await C(admin).setHajjApproved(A,0n,false)),'stale');
  test('C-31','L agrement est visible dans la fiche ; pas chez Beta',[ok(await C(chiefA.key).sellerSheet(sA)).profile.hajjApproved,ok(await C(chiefB.key).sellerSheet(sB)).profile.hajjApproved].join(','),'true,false');
  test('C-32','Reglage : le proprietaire passe les photos a 3 par hotel',J(await C(admin).setSetting('photos.max',0n,3n)),J({ok:1n}));
  test('C-33','Reglage hors bornes, cle inconnue, version depassee, non proprietaire',[code(await C(admin).setSetting('photos.max',1n,99n)),code(await C(admin).setSetting('inconnu',0n,1n)),code(await C(admin).setSetting('photos.max',0n,4n)),code(await C(chiefA.key).setSetting('photos.max',1n,4n))].join(','),'invalid,notFound,stale,forbidden');
  test('C-34','Les reglages sont lisibles avec leur version',(x=>[x.value,x.min,x.max,x.default,x.version].join(','))((await C(stranger.key).settings()).find(x=>x.key==='photos.max')),'3,0,10,5,1');
  // ----- Prestataire agree -----
  const sP={provider:prov.account};
  test('C-35','Compte non agree : refuse comme prestataire',code(await C(prov.key).createHotel(sP,'p1',hotel)),'forbidden');
  test('C-36','Le proprietaire agree un prestataire d hebergement',J(await C(admin).setProvider(prov.account,0n,'Prestataire Essai',[{lodging:null}],true)),J({ok:1n}));
  test('C-37','Transport ou forfait interdits a un prestataire',[code(await C(admin).setProvider(stranger.account,0n,'X',[{transport:null}],true)),code(await C(admin).setProvider(stranger.account,0n,'X',[{package:null}],true))].join(','),'invalid,invalid');
  test('C-38','Le prestataire cree son hotel',code(await C(prov.key).createHotel(sP,'p1',hotel)),'ok');
  test('C-39','Un autre compte ne peut pas agir au nom du prestataire',code(await C(stranger.key).createHotel(sP,'p2',hotel)),'forbidden');
  test('C-40','Un prestataire ne touche pas aux hotels d une agence',code(await C(prov.key).updateHotel(h1.ok,ok(await C(chiefA.key).sellerHotels(sA,0n,10n)).items.find(x=>x.id===h1.ok).version,hotel)),'forbidden');
  ok(await C(admin).setProvider(prov.account,1n,'Prestataire Essai',[{lodging:null}],false));
  test('C-41','Prestataire desactive : refuse',code(await C(prov.key).createHotel(sP,'p3',hotel)),'suspended');
  // ----- Agence suspendue, administrateur remplace, service retire -----
  ok(await e.setHold(A,true,ok(await e.agency(A)).version));
  test('C-42','Agence suspendue au registre : plus de creation',code(await C(chiefA.key).createHotel(sA,'k20',hotel)),'suspended');
  ok(await e.setHold(A,false,ok(await e.agency(A)).version));
  ok(await e.proposeAdmin(P(70)));ok(await R(P(70)).acceptAdmin());
  test('C-43','Administrateur remplace au registre : l ancien est refuse dans Commerce, le nouveau accepte',[code(await C(admin).setSetting('photos.max',1n,5n)),code(await C(P(70)).setSetting('photos.max',1n,5n))].join(','),'forbidden,ok');
  ok(await R(P(70)).setService(com,false));
  test('C-44','Service retire au registre : Commerce ne peut plus rien autoriser',[code(await C(chiefA.key).createHotel(sA,'k21',hotel)),code(await C(P(70)).status())].join(','),'forbidden,forbidden');
  ok(await R(P(70)).setService(com,true));
  // ----- Registre injoignable -----
  await pic.stopCanister({canisterId:reg,sender:owner});
  test('C-45','Registre arrete : erreur registry, rien n est ecrit',code(await C(chiefA.key).createHotel(sA,'k22',hotel)),'registry');
  await pic.startCanister({canisterId:reg,sender:owner});
  test('C-46','Registre revenu : la meme cle aboutit',code(await C(chiefA.key).createHotel(sA,'k22',hotel)),'ok');
  const st=ok(await C(P(70)).status());test('C-47','Etat lu par le proprietaire : hotels, prestataires, echecs du registre comptes',[st.hotels,st.providers,st.registryFailures>0n].join(','),'4,1,true');
  // ----- Mise a jour du service avec donnees conservees -----
  const before=J(ok(await C(chiefA.key).sellerHotels(sA,0n,10n)).items);
  await pic.upgradeCanister({canisterId:com,sender:owner,wasm:comW,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});
  test('C-48','Mise a jour du service : hotels, photos et reglages conserves',[J(ok(await C(chiefA.key).sellerHotels(sA,0n,10n)).items)===before,code(await C(chiefA.key).sellerHotelPhoto(h1.ok,0n)),(await C(stranger.key).settings()).find(x=>x.key==='photos.max').value].join(','),'true,ok,5');
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
