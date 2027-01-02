'use strict';
// Service Commerce, LOT 3b (contrat gele contrat/Commerce-lot3b.did) — partie 1 : avis, reponse de l'agence, signalement, moderation, notes affichees.
// DEUX canisters reels sous PocketIC : le registre R4 et Commerce. Identites, agences, hotels, offres, voyageurs et avis fictifs.
// node essais/commerce-lot3b.cjs [--wasm=chemin]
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
  const ps=[];for(let i=0;i<9;i++)ps.push(await person(70+10*i));const [p1,p2,p3,p4,p5,p6,p7,p8,p9]=ps;
  const OV=async(o=o1)=>ok(await chef.sellerOffers(sA,0n,50n)).items.find(x=>x.id===o).version;
  const T=(tag,genres)=>genres.split('').map((g,i)=>({name:'MARQUEUR-'+tag+'-'+(i+1),gender:g==='H'?{man:null}:{woman:null}}));
  const dem=async(tag,offer=o1)=>({offer,option:2n,offerVersion:await OV(offer),beds:[],travelers:T(tag,'H'),couples:0,contact:'+236 70 00 00 01',note:''});
  const reserver=async(k,key,offer=o1)=>ok(await C(k.key).reserve(key,await dem(key.toUpperCase(),offer)));
  const vendre=async(k,key,offer=o1)=>{const id=await reserver(k,key,offer);ok(await vente.markSold(id,1n,0n));return id};
  const annuler=async(k,id)=>{const x=ok(await C(k.key).myReservation(id));ok(await C(k.key).cancelReservation(id,x.version,'Voyage reporte (fictif)'))};
  const avis=(rating,comment='Avis fictif',displayName='Prenom')=>({rating,comment,displayName});
  const MR=async(k,id)=>{const r=await C(k.key).myReview(id);if(!('ok' in r))return code(r);const s=r.ok;return (s.review.length?'avis v'+s.review[0].version:'aucun')+'/'+(s.post.length?Object.keys(s.post[0])[0]:'permis')+'/'+(s.until.length?'echeance':'sans')};
  const ns=ms=>BigInt(ms)*1000000n;const now=async()=>BigInt(await pic.getTime())*1000000n;
  const pub=async(who=anonyme,f={seller:[],offer:[]})=>{const r=await who.publicReviews(f,0n,50n);return 'ok' in r?r.ok:code(r)};
  const note=async(who=anonyme)=>{const r=await who.sellerRating(sA);return 'ok' in r?(r.ok.length?r.ok[0].average100+'/'+r.ok[0].count:'aucune'):code(r)};
  const noteOffre=async(o=o1)=>{const r=await anonyme.offerRating(o);return 'ok' in r?(r.ok.length?r.ok[0].average100+'/'+r.ok[0].count:'aucune'):code(r)};
  const cles=x=>Object.keys(x).sort().join(',');
  const inconnu=C(P(250));   // identite sans compte au registre

  const r1=await vendre(p1,'r1'),r2=await reserver(p2,'r2'),r3=await vendre(p3,'r3'),r4=await vendre(p4,'r4'),r5=await vendre(p5,'r5'),r6=await vendre(p6,'r6',o2),r7=await vendre(p7,'r7'),r8=await vendre(p8,'r8'),r10=await vendre(p2,'r10');

  // ===== Droit de publier =====
  test('V-1','Droit lu avant tout depot : vente active permise sans echeance ; simple demande jamais vendue ; reservation d un autre introuvable ; anonyme arrete au filtre ; identite sans compte refusee',
   [await MR(p1,r1),await MR(p2,r2),await MR(p2,r1),code(await anonyme.myReview(r1)),code(await inconnu.myReview(r1))].join(' | '),'aucun/permis/sans | aucun/notSold/sans | notFound | filtre | forbidden');
  test('V-2','Depot refuse sur une demande jamais vendue ; par un autre pelerin ; par le chef de l agence ; rien n est cree',
   [code(await C(p2.key).postReview(r2,0n,avis(5))),code(await C(p2.key).postReview(r1,0n,avis(1))),code(await chef.postReview(r1,0n,avis(5))),await MR(p1,r1)].join(','),'notSold,notFound,notFound,aucun/permis/sans');
  test('V-3','Saisie refusee : note 0, note 6, commentaire de 1 001 signes, prenom vide, prenom de 41 signes',
   [code(await C(p1.key).postReview(r1,0n,avis(0))),code(await C(p1.key).postReview(r1,0n,avis(6))),code(await C(p1.key).postReview(r1,0n,avis(5,'x'.repeat(1001)))),code(await C(p1.key).postReview(r1,0n,avis(5,'ok',''))),code(await C(p1.key).postReview(r1,0n,avis(5,'ok','x'.repeat(41))))].join(','),'invalid,invalid,invalid,invalid,invalid');
  test('V-4','Premier depot : version attendue 0 exigee ; depot accepte, version 1 ; second « premier depot » refuse (conflict) ; commentaire de 1 000 signes accepte',
   [code(await C(p1.key).postReview(r1,1n,avis(5))),J(await C(p1.key).postReview(r1,0n,avis(5,'é'.repeat(1000),'Awa'))),code(await C(p1.key).postReview(r1,0n,avis(4))),await MR(p1,r1)].join(' | '),'stale | '+J({ok:1n})+' | conflict | avis v1/permis/echeance');
  {const s=ok(await C(p1.key).myReview(r1));const v=s.review[0];
   test('V-5','Vue de l auteur : sa reservation, son vendeur, le titre du bon ; echeance de modification = depot + 30 jours',
    [v.reservation===r1,J(v.seller)===J(sA),v.offerTitle,v.rating,v.displayName,v.hidden,v.editedAt.length,s.until[0]-v.at===ns(30*day)].join(','),'true,true,Sejour Essai,5,Awa,false,0,true')}
  test('V-6','Modification : version perimee refusee ; repetition identique rendue sans rien ecrire ; changement accepte, version 2, date de modification posee',
   [code(await C(p1.key).postReview(r1,9n,avis(3))),J(await C(p1.key).postReview(r1,1n,avis(5,'é'.repeat(1000),'Awa'))),J(await C(p1.key).postReview(r1,1n,avis(3,'Sejour correct (fictif)','Awa'))),(s=>s.review[0].editedAt.length+'/'+s.review[0].rating)(ok(await C(p1.key).myReview(r1)))].join(' | '),'stale | '+J({ok:1n})+' | '+J({ok:2n})+' | 1/3');

  // ===== Vendeur =====
  {const l=ok(await vente.sellerReviews(sA,0n,50n));const t=J(l);
   test('V-7','Le vendeur lit l avis recu : ni reservation, ni compte, ni numero public, ni nom de voyageur ; une autre agence et un anonyme ne lisent rien',
    [l.total,cles(l.items[0]),/MARQUEUR|LBK-|reservation|account/.test(t),code(await autre.sellerReviews(sA,0n,50n)),code(await anonyme.sellerReviews(sA,0n,50n))].join(' | '),'1 | at,comment,displayName,editedAt,hidden,id,offer,offerTitle,rating,reply,version | false | forbidden | filtre')}
  const a1=ok(await vente.sellerReviews(sA,0n,50n)).items[0].id;
  test('V-8','Reponse : texte vide refuse ; autre agence, membre « Dossiers » (sans droit de decider) et avis inconnu refuses de la meme facon ; version perimee',
   [code(await vente.replyReview(a1,2n,'')),code(await autre.replyReview(a1,2n,'Merci')),code(await dossiers.replyReview(a1,2n,'Merci')),code(await vente.replyReview(9999n,1n,'Merci')),code(await vente.replyReview(a1,1n,'Merci'))].join(','),'invalid,forbidden,forbidden,forbidden,stale');
  test('V-9','Une seule reponse : acceptee (version 3), la seconde refusee (conflict) ; l auteur la lit ; l agence ne peut ni masquer ni lire la moderation',
   [J(await vente.replyReview(a1,2n,'Merci pour votre retour (fictif)')),code(await vente.replyReview(a1,3n,'Autre reponse')),ok(await C(p1.key).myReview(r1)).review[0].reply[0].text,code(await chef.setReviewHidden(a1,3n,true,'gene')),code(await chef.reviewReports(false,0n,50n))].join(' | '),J({ok:3n})+' | conflict | Merci pour votre retour (fictif) | forbidden | forbidden');
  test('V-10','L auteur modifie encore son avis apres la reponse : la reponse reste, la version avance',
   [J(await C(p1.key).postReview(r1,3n,avis(3,'Sejour correct, merci (fictif)','Awa'))),ok(await C(p1.key).myReview(r1)).review[0].reply.length].join(' | '),J({ok:4n})+' | 1');

  // ===== Lecture publique et seuil de la note =====
  {const l=await pub();
   test('V-11','Vue publique : l avis visible et sa reponse, sans reservation, version ni etat « masque » ; sous le seuil de 3 avis, ni moyenne ni nombre',
    [l.total,cles(l.items[0]),l.items[0].reply.length,await note(),await noteOffre()].join(' | '),'1 | at,comment,displayName,editedAt,id,offer,offerTitle,rating,reply,seller | 1 | aucune | aucune')}
  ok(await C(p4.key).postReview(r4,0n,avis(5,'Tres bien (fictif)','Binta')));ok(await C(p5.key).postReview(r5,0n,avis(4,'','Chantal')));
  test('V-12','Trois avis visibles (3, 5, 4) : moyenne 4,00 sur 3 pour le vendeur et pour l offre ; commentaire vide accepte ; l autre offre reste sans note',
   [await note(),await noteOffre(),await noteOffre(o2)].join(' | '),'400/3 | 400/3 | aucune');
  ok(await C(p6.key).postReview(r6,0n,avis(2,'Decevant (fictif)','Dede')));
  test('V-13','Quatrieme avis, sur une autre offre : vendeur 3,50 sur 4 ; offre 1 inchangee ; filtre par offre et par vendeur ; les plus recents d abord',
   [await note(),await noteOffre(),(await pub(anonyme,{seller:[],offer:[o2]})).total,(await pub(anonyme,{seller:[sB],offer:[]})).total,(await pub()).items.map(x=>x.rating).join('')].join(' | '),'350/4 | 400/3 | 1 | 0 | 2453');
  const idDe=async n=>(await pub()).items.find(x=>x.displayName===n).id;
  const a4=await idDe('Binta'),a5=await idDe('Chantal'),a6=await idDe('Dede');

  // ===== Signalement =====
  test('V-14','Signalement : anonyme arrete au filtre ; identite sans compte refusee ; motif vide refuse ; avis inconnu introuvable',
   [code(await anonyme.reportReview(a1,'abus')),code(await inconnu.reportReview(a1,'abus')),code(await C(p2.key).reportReview(a1,'')),code(await C(p2.key).reportReview(9999n,'abus'))].join(','),'filtre,forbidden,invalid,notFound');
  test('V-15','Tout inscrit signale, une fois par avis : premier accepte, second refuse (conflict) ; un autre inscrit signale le meme avis ; la version de l avis ne bouge pas',
   [code(await C(p2.key).reportReview(a1,'Propos a verifier (fictif)')),code(await C(p2.key).reportReview(a1,'Encore')),code(await autre.reportReview(a1,'Second motif (fictif)')),ok(await C(p1.key).myReview(r1)).review[0].version].join(','),'ok,conflict,ok,4');
  {const k='reports.perDay';const v=(await anonyme.settings()).find(x=>x.key===k);ok(await prop.setSetting(k,v.version,2n));
   test('V-16','Nombre de signalements par personne et par jour (reglage a 2) : le troisieme du jour est refuse (limit) ; le lendemain il passe',
    [code(await C(p2.key).reportReview(a4,'Motif fictif')),code(await C(p2.key).reportReview(a6,'Motif fictif')),await settle(day).then(async()=>code(await C(p2.key).reportReview(a6,'Motif fictif')))].join(','),'ok,limit,ok')}

  // ===== Moderation : deux listes =====
  {const l=ok(await prop.reviewReports(false,0n,50n));const x=l.items.find(y=>y.review===a1);
   test('V-17','Liste 1, avis visibles signales : trois avis ; le proprietaire lit le contenu, le nombre de signalements et le dernier motif ; ni compte ni reservation de l auteur ou des signalants',
    [l.total,x.reports,x.lastReason[0],x.comment,x.version,cles(x),/MARQUEUR|LBK-|reservation|account/.test(J(l)),ok(await prop.reviewReports(true,0n,50n)).total].join(' | '),
    '3 | 2 | Second motif (fictif) | Sejour correct, merci (fictif) | 4 | at,comment,displayName,hidden,hiddenAt,hiddenReason,lastAt,lastReason,offer,offerTitle,rating,reply,reports,review,seller,version | false | 0')}
  test('V-18','Masquer : refuse au chef et a un anonyme ; motif vide refuse ; version perimee refusee ; masquage accepte (version 5) ; le refaire est refuse (conflict)',
   [code(await chef.setReviewHidden(a1,4n,true,'x')),code(await anonyme.setReviewHidden(a1,4n,true,'x')),code(await prop.setReviewHidden(a1,4n,true,'')),code(await prop.setReviewHidden(a1,3n,true,'x')),J(await prop.setReviewHidden(a1,4n,true,'Propos contraires a la charte (fictif)')),code(await prop.setReviewHidden(a1,5n,true,'x'))].join(' | '),'forbidden | filtre | invalid | stale | '+J({ok:5n})+' | conflict');
  test('V-19','Avis masque : sorti de la liste publique et de la moyenne (3 visibles : 5, 4, 2 → 3,67) ; l auteur et le vendeur le voient « masque » ; il ne se signale plus (introuvable)',
   [(await pub()).total,await note(),await noteOffre(),ok(await C(p1.key).myReview(r1)).review[0].hidden,ok(await vente.sellerReviews(sA,0n,50n)).items.find(x=>x.id===a1).hidden,code(await C(p3.key).reportReview(a1,'abus'))].join(' | '),'3 | 367/3 | aucune | true | true | notFound');
  {const l=ok(await prop.reviewReports(true,0n,50n));const x=l.items[0];
   test('V-20','Liste 2, avis masque qui avait ete signale : contenu lisible, motif et date du masquage, version pour retablir ; il a quitte la liste 1',
    [l.total,x.review===a1,x.comment,x.rating,x.hiddenReason[0],x.hiddenAt.length,x.version,ok(await prop.reviewReports(false,0n,50n)).total].join(' | '),'1 | true | Sejour correct, merci (fictif) | 3 | Propos contraires a la charte (fictif) | 1 | 5 | 2')}
  ok(await prop.setReviewHidden(a5,1n,true,'Masquage direct (fictif)'));
  {const l=ok(await prop.reviewReports(true,0n,50n));const x=l.items.find(y=>y.review===a5);
   test('V-21','Liste 2, avis masque JAMAIS signale (A18) : metadonnees de moderation seulement — commentaire et prenom vides, note a zero, aucune reponse ; numero, version, motif et date du masquage rendus',
    [l.total,J(x.comment),J(x.displayName),x.rating,x.reply.length,x.reports,x.lastReason.length,x.version,x.hiddenReason[0],x.hiddenAt.length,/Chantal/.test(J(l))].join(' | '),'2 | "" | "" | 0 | 0 | 0 | 0 | 2 | Masquage direct (fictif) | 1 | false')}
  test('V-22','Retablir : motif exige ; version perimee refusee ; retablissement accepte ; l avis redevient public avec son contenu ; le motif du dernier masquage reste lisible du proprietaire',
   [code(await prop.setReviewHidden(a5,2n,false,'')),code(await prop.setReviewHidden(a5,1n,false,'x')),J(await prop.setReviewHidden(a5,2n,false,'Erreur de masquage (fictif)')),(await pub()).items.some(x=>x.id===a5&&x.displayName==='Chantal'),await note(),ok(await prop.reviewReports(true,0n,50n)).total].join(' | '),'invalid | stale | '+J({ok:3n})+' | true | 367/3 | 1');
  // Masquer sans version lue (expected = 0) : accord ecrit de ChatGPT, demande n° 58.
  ok(await C(p5.key).postReview(r5,3n,avis(4,'Avis revu entre la lecture et le retrait (fictif)','Chantal')));   // version 4, jamais signale
  test('V-22b','Masquer SANS version lue (0) : refuse a un chef et sans motif ; accepte pour le proprietaire meme si l avis a ete modifie depuis (version 5) ; le refaire est sans second effet (conflict) ; metadonnees seules en liste 2 ; une version non nulle perimee reste refusee ; RETABLIR a zero est refuse, a la version exacte accepte',
   [code(await chef.setReviewHidden(a5,0n,true,'x')),code(await prop.setReviewHidden(a5,0n,true,'')),J(await prop.setReviewHidden(a5,0n,true,'Retrait sans version lue (fictif)')),code(await prop.setReviewHidden(a5,0n,true,'Encore')),
    (x=>x?x.version+'/'+x.reports+'/'+J(x.comment)+'/'+x.rating:'absent')(ok(await prop.reviewReports(true,0n,50n)).items.find(y=>y.review===a5)),code(await prop.setReviewHidden(a6,9n,true,'x')),code(await prop.setReviewHidden(a5,0n,false,'x')),code(await prop.setReviewHidden(a5,4n,false,'x')),J(await prop.setReviewHidden(a5,5n,false,'Retabli (fictif)')),await note()].join(' | '),
   'forbidden | invalid | '+J({ok:5n})+' | conflict | 5/0/""/0 | stale | stale | stale | '+J({ok:6n})+' | 367/3');
  test('V-23','Un avis masque reste modifiable par son auteur dans le delai, et reste masque',
   [J(await C(p1.key).postReview(r1,5n,avis(4,'Texte revu (fictif)','Awa'))),(await pub()).items.some(x=>x.id===a1),ok(await C(p1.key).myReview(r1)).review[0].hidden].join(' | '),J({ok:6n})+' | false | true');

  // ===== Visite libre fermee, vendeur suspendu =====
  ok(await e.setSetting('public.browse',0n));await settle(21_000);
  test('V-24','Visite libre fermee : un visiteur ne lit ni les avis ni les notes (« Inscrivez-vous ») ; un inscrit reconnu apres hello() les lit',
   [await pub(),await note(),await noteOffre(),await C(p2.key).hello().then(async()=>(await pub(C(p2.key))).total)].join(' | '),'browseClosed | browseClosed | browseClosed | 3');
  ok(await e.setSetting('public.browse',1n));await settle(21_000);
  {const v=ok(await e.agency(A)).version;ok(await e.setHold(A,true,v));await settle(21_000);
   const fermes=[(await pub()).total,await note(),await noteOffre()].join(',');
   ok(await e.setHold(A,false,ok(await e.agency(A)).version));await settle(21_000);
   test('V-25','Agence suspendue au registre : ses avis et ses notes sortent des lectures publiques, puis reviennent a la levee de la suspension',[fermes,(await pub()).total,await note()].join(' | '),'0,aucune,aucune | 3 | 367/3')}

  // Agence : derniere offre retiree, puis remise — profil, avis, notes coherents, AVANT et APRES la relecture du registre ; le repere des pages change sans nouvel avis.
  {const prof=async()=>code(await anonyme.sellerProfile(sA));const etat=async()=>[await prof(),(await pub()).total,await note(),await noteOffre()].join('/');
   const p1=await pub();const a0=p1.anchor;
   ok(await vente.suspendOffer(o1,await OV(o1)));ok(await vente.suspendOffer(o2,await OV(o2)));
   const toutDeSuite=await etat();const a1=(await pub()).anchor;await settle(21_000);const apres=await etat();
   ok(await vente.resumeOffer(o1,await OV(o1)));const remise=await etat();const a2=(await pub()).anchor;await settle(21_000);const remiseApres=await etat();ok(await vente.resumeOffer(o2,await OV(o2)));await settle(21_000);
   test('V-25c','Agence : derniere offre retiree, le profil, les avis et les notes se ferment ENSEMBLE, tout de suite et apres la relecture du registre ; offre remise, ils reviennent ensemble a la relecture suivante du registre (jamais l un sans l autre) ; le repere des pages d avis change a chaque fois, sans nouvel avis',
    [toutDeSuite,apres,remise,remiseApres,a1!==a0,a2!==a1].join(' | '),'notFound/0/aucune/aucune | notFound/0/aucune/aucune | notFound/0/aucune/aucune | ok/3/367/3/aucune | true | true')}
  // Prestataire : meme regle que son profil public — actif ET au moins une offre publiee.
  {ok(await prop.setProvider(prov.account,0n,'Prestataire Fictif',[{visa:null}],true));const pr=C(prov.key);
   const oV=ok(await pr.createOffer(sP,'visa',{kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa Essai',about:'fictif',departure:[],return:[],depositXaf:[],options:[opt('Visa seul',[],[prix(null,50_000n)])]}));ok(await pr.publishOffer(oV,1n));await settle(21_000);
   const vo=async()=>ok(await pr.sellerOffers(sP,0n,50n)).items[0].version;
   const r9=ok(await C(p9.key).reserve('r9',{offer:oV,option:1n,offerVersion:await vo(),beds:[],travelers:T('R9','H'),couples:0,contact:'+236 70 00 00 01',note:''}));ok(await pr.markSold(r9,1n,0n));
   ok(await C(p9.key).postReview(r9,0n,avis(5,'Visa rapide (fictif)','Issa')));
   const vus=async()=>(await pub(anonyme,{seller:[sP],offer:[]})).total;const avant=await vus();
   ok(await pr.suspendOffer(oV,await vo()));await settle(21_000);const sans=await vus();ok(await pr.resumeOffer(oV,await vo()));await settle(21_000);
   test('V-25b','Prestataire : son avis est public tant qu il a une offre publiee ; offre retiree, l avis sort des lectures publiques ; offre remise, il revient ; le prestataire le lit toujours',
    [avant,sans,await vus(),ok(await pr.sellerReviews(sP,0n,50n)).total].join(','),'1,0,1,1')}

  // ===== Seuil regle par le proprietaire =====
  {const k='review.ratingMin';const v=(await anonyme.settings()).find(x=>x.key===k);
   test('V-26','Seuil de la note : reglage du proprietaire, refuse a un chef ; a 4, trois avis visibles ne suffisent plus ; a 1, l offre 2 affiche sa note',
    [code(await chef.setSetting(k,v.version,4n)),await prop.setSetting(k,v.version,4n).then(()=>note()),await prop.setSetting(k,v.version+1n,1n).then(()=>noteOffre(o2))].join(' | '),'forbidden | aucune | 200/1');
   ok(await prop.setSetting(k,v.version+2n,3n))}

  // ===== Annulation d une vente =====
  await annuler(p4,r4);
  test('V-27','Vente annulee APRES l avis : l avis est garde, toujours public, encore modifiable dans son delai',
   [(await pub()).items.some(x=>x.id===a4),await MR(p4,r4),J(await C(p4.key).postReview(r4,1n,avis(5,'Toujours tres bien (fictif)','Binta')))].join(' | '),'true | avis v1/permis/echeance | '+J({ok:2n}));
  ok(await C(p8.key).postReview(r8,0n,avis(4,'Avis du jour (fictif)','Hawa')));
  await annuler(p3,r3);await annuler(p7,r7);
  {const s=ok(await C(p3.key).myReview(r3));const x=ok(await C(p3.key).myReservation(r3));
   test('V-28','Vente annulee SANS avis : premier depot encore permis, echeance = annulation + 30 jours',[s.review.length,s.post.length,s.until[0]-x.cancelledAt[0]===ns(30*day)].join(','),'0,0,true')}
  await settle(29*day);
  test('V-29','29 jours apres l annulation : premier depot accepte ; un avis depose il y a 29 jours se modifie encore',[J(await C(p3.key).postReview(r3,0n,avis(1,'Annule par l agence (fictif)','Cisse'))),await MR(p3,r3),J(await C(p8.key).postReview(r8,1n,avis(3,'Avis revu au 29e jour (fictif)','Hawa')))].join(' | '),J({ok:1n})+' | avis v1/permis/echeance | '+J({ok:2n}));
  await settle(2*day);
  test('V-30','31 jours apres l annulation : premier depot refuse (tooLate), le droit lu dit la meme chose avec l echeance passee ; rien n est cree',
   [await MR(p7,r7),code(await C(p7.key).postReview(r7,0n,avis(1))),await MR(p7,r7)].join(' | '),'aucun/tooLate/echeance | tooLate | aucun/tooLate/echeance');
  test('V-31','Plus de 30 jours apres le PREMIER depot : modification refusee (tooLate) avant meme le controle de version, meme si l avis a ete modifie il y a 2 jours (le delai ne repart pas) ; le droit lu le dit ; une vente active sans avis garde son droit sans echeance',
   [code(await C(p1.key).postReview(r1,6n,avis(5))),code(await C(p1.key).postReview(r1,1n,avis(5))),await MR(p1,r1),code(await C(p8.key).postReview(r8,2n,avis(5))),await MR(p8,r8),await MR(p2,r10),J(await C(p2.key).postReview(r10,0n,avis(5,'Avis tardif (fictif)','Kadi')))].join(' | '),'tooLate | tooLate | avis v6/tooLate/echeance | tooLate | avis v2/tooLate/echeance | aucun/permis/sans | '+J({ok:1n}));

  // ===== Mise a jour du service, donnees conservees =====
  {const lire=async()=>J(await pub())+J(ok(await vente.sellerReviews(sA,0n,50n)))+J(ok(await prop.reviewReports(true,0n,50n)))+J(ok(await prop.reviewReports(false,0n,50n)))+J(ok(await C(p1.key).myReview(r1)))+await note();
   const a=await lire();for(let i=0;i<6;i++)await pic.tick();
   await pic.upgradeCanister({canisterId:com,sender:owner,wasm:comW,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});await settle(21_000);
   const b=await lire();
   test('V-32','Mise a jour du service : avis, reponses, signalements, masquages et notes conserves a l identique ; un signalement deja fait reste refuse',[a===b,code(await C(p2.key).reportReview(a4,'Encore'))].join(','),'true,conflict')}
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
