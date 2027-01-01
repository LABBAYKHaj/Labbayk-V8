'use strict';
// REPETITION LOCALE de l'essai en ligne de la tranche 2 (ticket n° 19). Rien n'est installe sur le reseau : PocketIC, donnees fictives.
// Meme ordre et memes modules que la sequence prevue : registre EN LIGNE (R3 45B) charge de donnees -> mise a jour R4 45B -> creation de
// Commerce (lots 1 et 2) avec le registre en argument -> enregistrement du service -> parcours complet -> mise a jour de Commerce -> retrait.
// node essais/repetition-essai-t2.cjs   (apres npm run build)
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const R3=path.join(B,'ref/Entreprise-R3-45B.wasm'),R4=path.join(B,'essai-1c/Entreprise/build/Entreprise.wasm'),COM=path.join(B,'ref/Commerce-lot2.wasm');   // module des lots 1 et 2, celui du paquet ; la source du depot produit depuis le lot 3a un autre module
const REF=JSON.parse(fs.readFileSync(path.join(B,'EMPREINTES.json'),'utf8'));
const regIdl=require(path.join(B,'Entreprise/build/Entreprise.idl.cjs')).idlFactory,comIdl=require(path.join(B,'Commerce/build/Commerce.idl.cjs')).idlFactory;
const P=n=>{const b=new Uint8Array(32);b[0]=n;b[3]=6;return Principal.selfAuthenticating(b)};
const admin=P(2),owner=P(1),t0=Date.parse('2027-01-01T00:00:00Z'),day=86400000;
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?v+'n':v);
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];
const ok=r=>{if(!(r&&'ok' in r))throw new Error('preparation : '+J(r));return r.ok};
const hex=u=>Buffer.from(u).toString('hex');
let pass=0,fail=0;const test=(id,label,value,expected)=>{const g=String(value)===String(expected);g?pass++:fail++;console.log((g?'PASS ':'FAIL ')+id+' '+label+' → '+String(value)+(g?'':' (attendu '+expected+')'))};
(async()=>{
 const server=await PocketIcServer.start();let pic;
 try{
  test('E-0','Modules de la repetition = references du depot : registre en ligne R3 45B, registre R4 45B, Commerce lots 1 et 2',
   [sha(R3)===REF['backend/ref/Entreprise-R3-45B.wasm'],sha(R3).slice(0,8),sha(R4)===REF['backend/essai-1c/Entreprise/build/Entreprise.wasm'],sha(R4).slice(0,8),sha(COM)===REF['backend/ref/Commerce-lot2.wasm'],sha(COM).slice(0,8)].join(','),'true,0bcd259a,true,0f924a14,true,'+REF['backend/ref/Commerce-lot2.wasm'].slice(0,8));
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  const settle=async(ms=0)=>{if(ms)await pic.advanceTime(ms);for(let i=0;i<10;i++)await pic.tick()};
  const solde=async c=>Number(await pic.getCyclesBalance(c));const T=n=>(n/1e12).toFixed(4)+' T';
  // ----- 1. Le registre tel qu'il est en ligne : module R3 45B, donnees fictives -----
  const reg=await pic.createCanister({sender:owner,controllers:[owner,admin],cycles:3_000_000_000_000n});await pic.installCode({sender:owner,canisterId:reg,wasm:R3,arg:IDL.encode([IDL.Principal],[admin])});
  const R=p=>{const a=pic.createActor({canisterId:reg,idlFactory:regIdl});a.setPrincipal(p);return a};const E=R(admin);
  const inscrire=async n=>{const a=R(P(n));const account=ok(await a.register());ok(await a.setRecovery(P(n+1)));return {key:P(n),account}};
  ok(await E.setSetting('signup.free',1n));const chef=await inscrire(10),commercial=await inscrire(30),autreChef=await inscrire(20);ok(await E.setSetting('signup.free',0n));
  const mk=async(name,key,c)=>{const ag=ok(await E.registerAgency({name,country:'CF',city:'Bangui',reference:'R-'+key,key,validUntil:BigInt(t0+200*day)*1000000n}));
   ok(await E.activate(ag,ok(await E.agency(ag)).version));ok(await R(c.key).acceptChief(ok(await E.proposeChief(ag,c.account,'n-'+key))));return ag};
  const A=await mk('Agence Essai Alpha','A',chef),Bg=await mk('Agence Essai Beta','B',autreChef);
  ok(await R(chef.key).setMember(A,commercial.account,{sales:null},0n));
  const charte=ok(await E.publishPolicy('Charte fictive','empreinte-fictive-1'));ok(await R(chef.key).acceptPolicy(A,charte));ok(await R(autreChef.key).acceptPolicy(Bg,charte));
  const dump=async()=>{const o={meta:ok(await E.exportMeta())};for(const k of ['Accounts','Agencies','Members','Nominations','Policies','Events','Sponsors','Phones']){let off=0n,items=[];for(;;){const pg=ok(await E['export'+k](off,100n));items=items.concat(pg.items);off+=100n;if(off>=pg.total)break}o[k]=items}o.set=ok(await E.exportSettings());return J(o)};
  const reglages=async()=>Object.fromEntries((await E.settings()).map(x=>[x.key,x.value]));
  const d1=await dump(),s1=await reglages(),c1=(await pic.getControllers(reg)).map(String).sort().join(','),b1=await solde(reg);
  // ----- 2. Mise a jour du registre vers R4, memoire conservee -----
  let sansOption='acceptee';try{await pic.upgradeCanister({canisterId:reg,sender:owner,wasm:R4,arg:IDL.encode([IDL.Principal],[admin])})}catch(e){sansOption=/Missing upgrade option/.test(String(e))?'refusee':'autre erreur'}
  test('E-1','Garde du reseau : une mise a jour SANS l option de conservation de la memoire est refusee, rien ne change',[sansOption,await dump()===d1].join(','),'refusee,true');
  // Constat de la repetition : juste apres une installation (ici la tentative refusee), le reseau peut repondre « CanisterInstallCodeRateLimited »
  // (trop d'instructions dans les installations precedentes : reessayer plus tard). Ce n'est PAS un echec de la mise a jour : on attend, on reessaie.
  let limite=0;for(;;){try{await pic.upgradeCanister({canisterId:reg,sender:owner,wasm:R4,arg:IDL.encode([IDL.Principal],[admin]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});break}
   catch(e){if(!/CanisterInstallCodeRateLimited/.test(String(e))||++limite>40)throw e;for(let i=0;i<20;i++)await pic.tick()}}
  test('E-1b','Apres une attente, la mise a jour avec conservation de la memoire aboutit (limite de debit du reseau rencontree '+(limite?'oui':'non')+')',await dump()===d1,true);
  const s2=await reglages(),b2=await solde(reg);
  test('E-2','Registre R3 → R4 : donnees exportees identiques ; 12 reglages conserves, un 13e (public.browse) apparait a 1 ; inscription toujours fermee',
   [await dump()===d1,Object.keys(s1).length,Object.keys(s2).length,Object.keys(s1).every(k=>s1[k]===s2[k]),s2['public.browse'],s2['signup.free']].join(','),'true,12,13,true,1,0');
  test('E-3','Controleurs du registre inchanges ; le proprietaire reste administrateur ; les roles d agence sont intacts',
   [(await pic.getControllers(reg)).map(String).sort().join(',')===c1,await E.myAdmin(),code(await R(chef.key).setMember(A,commercial.account,{sales:null},1n))].join(','),'true,true,ok');
  // ----- 3. Creation de Commerce : memes controleurs que le registre, registre en argument -----
  const com=await pic.createCanister({sender:owner,controllers:[owner,admin],cycles:1_500_000_000_000n});const b3=await solde(com);
  await pic.installCode({sender:owner,canisterId:com,wasm:COM,arg:IDL.encode([IDL.Principal],[reg])});await settle(21_000);const b4=await solde(com);
  const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return a};const anonyme=pic.createActor({canisterId:com,idlFactory:comIdl});
  const nbReglages=(await anonyme.settings()).length;
  test('E-4','Commerce : memes controleurs que le registre ; tant que le service n est pas enregistre : catalogue indisponible, ecriture d agence refusee, numero inconnu introuvable. Seule reponse publique : les reglages de Commerce (ses limites, aucune donnee)',
   [(await pic.getControllers(com)).map(String).sort().join(',')===c1,code(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)),code(await C(chef.key).setPaymentInfo({agency:A},0n,'PAIEMENT-FICTIF-70000001')),code(await anonyme.verifyReservation('LBK-AAAAAAAAAAAA')),nbReglages>0].join(','),'true,unavailable,forbidden,notFound,true');
  // ----- 4. Enregistrement du service : geste du proprietaire -----
  ok(await E.setService(com,true));await settle(21_000);
  const sA={agency:A},k=C(commercial.key);
  ok(await C(chef.key).setPaymentInfo(sA,0n,'PAIEMENT-FICTIF-70000001'));
  const hot=(name,city,lat,lon)=>({name,city:{[city]:null},gps:[{latE6:lat,lonE6:lon}],declaredDistanceM:[],about:'fictif'});
  const hM=ok(await k.createHotel(sA,'hM',hot('Hotel Essai La Mecque','makkah',21_419_000n,39_826_206n))),hD=ok(await k.createHotel(sA,'hD',hot('Hotel Essai Medine','madinah',24_470_000n,39_611_100n)));
  const o1=ok(await k.createOffer(sA,'sej',{kind:{omra:null},rubric:{lodging:null},tier:[],title:'Sejour Essai',about:'offre fictive',departure:[20270301],return:[20270315],depositXaf:[100_000n],
   options:[{id:[],optionLabel:'La Mecque et Medine',hotels:[hM,hD],prices:[{beds:[2],priceXaf:500_000n,breakdown:[]}],bedsMax:[]}]}));
  ok(await k.setPlaces(o1,hM,1n,10n));ok(await k.setPlaces(o1,hD,1n,10n));ok(await k.publishOffer(o1,1n));await settle(21_000);
  const cat=await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n);
  test('E-5','Service enregistre : le commercial cree hotels et offre, regle les places, publie ; un visiteur voit l offre au catalogue',[code(cat),cat.ok&&cat.ok.total].join(','),'ok,1');
  // ----- 5. Un pelerin s'inscrit (inscription ouverte brievement par le proprietaire, puis refermee) et reserve -----
  ok(await E.setSetting('signup.free',1n));const pel=await inscrire(70);ok(await E.setSetting('signup.free',0n));const p=C(pel.key);
  test('E-6','Le pelerin est reconnu par Commerce (hello) ; l inscription est refermee',[(h=>'ok' in h?h.ok.account.length:code(h))(await p.hello()),(await reglages())['signup.free']].join(','),'1,0');
  const offre=async()=>ok(await k.sellerOffers(sA,0n,10n)).items.find(x=>x.id===o1);const pl=async()=>(await offre()).places.map(l=>l.places).join('/');
  const d={offer:o1,option:1n,offerVersion:(await offre()).version,beds:[2],travelers:[{name:'Voyageur Fictif 1',gender:{man:null}},{name:'Voyageur Fictif 2',gender:{woman:null}}],couples:1,contact:'+236 70 00 00 01',note:''};
  const r=ok(await p.reserve('essai-1',d));const fiche=async()=>ok(await p.myReservation(r));
  const jpg=(b=>{b.set([0xFF,0xD8,0xFF]);return b})(new Uint8Array(1200).fill(5));
  ok(await p.declarePaid(r,1n,['REF-FICTIVE-1']));ok(await p.setProof(r,2n,'image/jpeg',jpg));
  test('E-7','Reservation de 2 voyageurs : numero public, prix et moyens de paiement figes sur le bon ; « J ai paye » et preuve enregistres ; places intactes',
   [/^LBK-[A-Z0-9]{12}$/.test((await fiche()).code),(await fiche()).snapshot.totalXaf,(await fiche()).snapshot.paymentInfo,Object.keys((await fiche()).status)[0],(await fiche()).hasProof,await pl()].join(','),'true,1000000,PAIEMENT-FICTIF-70000001,reserved,true,10/10');
  test('E-8','Une autre agence ne lit ni ne vend cette demande ; le commercial la marque Vendu : 2 places retirees dans les deux hotels',
   [code(await C(autreChef.key).markSold(r,3n,0n)),code(await k.markSold(r,3n,200_000n)),Object.keys((await fiche()).status)[0],await pl()].join(','),'forbidden,ok,sold,8/8');
  const v=await anonyme.verifyReservation((await fiche()).code);
  test('E-9','Verification publique du numero : etat et effectif',[Object.keys(v.ok.status)[0],v.ok.travelers].join(','),'sold,2');
  const ns=async()=>BigInt(await pic.getTime())*1000000n;const evts=async()=>ok(await C(admin).status()).events;
  const h0=await ns();ok(await p.openClaim(r,4n,'Reclamation fictive'));const h1=await ns();
  const e0=await evts(),dossier=await C(admin).claimReservation(r),piece=await C(admin).proof(r),e1=await evts();
  const vueAgence=ok(await k.sellerReservations(sA,{status:[],offer:[]},0n,10n)).items[0].claim[0];
  test('E-10','Reclamation ouverte par le pelerin. Le proprietaire lit le dossier : texte exact, date dans l intervalle de l ouverture. Il lit la preuve : memes octets et meme type que la piece deposee. Ces deux lectures ajoutent exactement 2 lignes au journal. L agence voit la meme date, pas le texte',
   [code(dossier),'ok' in dossier&&dossier.ok.claim[0].text==='Reclamation fictive','ok' in dossier&&dossier.ok.claim[0].at>=h0&&dossier.ok.claim[0].at<=h1+1000000000n,code(piece),'ok' in piece&&hex(piece.ok.data)===hex(jpg),'ok' in piece&&piece.ok.mime,e1-e0,'ok' in dossier&&vueAgence.at===dossier.ok.claim[0].at,vueAgence.text===''].join(','),'ok,true,true,ok,true,image/jpeg,2,true,true');
  // ----- 6. Mise a jour de Commerce en place (niveau orange apres creation) : donnees conservees -----
  const avant=J(await fiche())+await pl();const pieceAvant=ok(await p.proof(r)),journalAvant=await evts();const b5=await solde(com);
  for(let n=0;;){try{await pic.upgradeCanister({canisterId:com,sender:owner,wasm:COM,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});break}
   catch(e){if(!/CanisterInstallCodeRateLimited/.test(String(e))||++n>40)throw e;for(let i=0;i<20;i++)await pic.tick()}}
  await settle(21_000);
  const pieceApres=await p.proof(r);
  test('E-11','Mise a jour de Commerce, memoire conservee : fiche de reservation et places identiques ; preuve identique octet par octet a celle d avant et a la piece deposee, meme type ; journal : meme nombre de lignes',
   [J(await fiche())+await pl()===avant,'ok' in pieceApres&&hex(pieceApres.ok.data)===hex(pieceAvant.data),'ok' in pieceApres&&hex(pieceApres.ok.data)===hex(jpg),'ok' in pieceApres&&pieceApres.ok.mime===pieceAvant.mime,await evts()===journalAvant].join(','),'true,true,true,true,true');
  test('E-12','Le pelerin annule sa vente : les places reviennent une seule fois',[code(await p.cancelReservation(r,(await fiche()).version,'Voyage reporte (fictif)')),await pl(),code(await p.cancelReservation(r,(await fiche()).version,'encore'))].join(','),'ok,10/10,invalid');
  // ----- 7. Temoin : une SECONDE agence, active, avec une offre publiee et une vente. Elle sert a isoler les deux retraits. -----
  const sB={agency:Bg},kb=C(autreChef.key);
  ok(await kb.setPaymentInfo(sB,0n,'PAIEMENT-FICTIF-70000002'));
  const hB=ok(await kb.createHotel(sB,'hB',hot('Hotel Essai Temoin','makkah',21_420_000n,39_826_300n)));
  const o2=ok(await kb.createOffer(sB,'tem',{kind:{omra:null},rubric:{lodging:null},tier:[],title:'Sejour Temoin',about:'offre fictive',departure:[20270401],return:[20270410],depositXaf:[],
   options:[{id:[],optionLabel:'La Mecque',hotels:[hB],prices:[{beds:[2],priceXaf:300_000n,breakdown:[]}],bedsMax:[]}]}));
  ok(await kb.setPlaces(o2,hB,1n,10n));ok(await kb.publishOffer(o2,1n));await settle(21_000);
  const offreB=async()=>ok(await kb.sellerOffers(sB,0n,10n)).items.find(x=>x.id===o2);
  const d2={offer:o2,option:1n,offerVersion:(await offreB()).version,beds:[2],travelers:[{name:'Voyageur Fictif 3',gender:{man:null}}],couples:0,contact:'+236 70 00 00 02',note:''};
  const r2=ok(await p.reserve('essai-temoin',d2));ok(await kb.markSold(r2,ok(await p.myReservation(r2)).version,300_000n));const code2=ok(await p.myReservation(r2)).code;
  const catalogue=async()=>(x=>'ok' in x?x.ok.items.map(o=>o.title).sort().join('+')||'vide':code(x))(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n));
  const verif=async a=>(x=>'ok' in x?[Object.keys(x.ok.status)[0],x.ok.travelers,x.ok.soldAt.length,x.ok.sellerName.length,x.ok.offerTitle.length].join('/'):code(x))(await a.verifyReservation(code2));
  const nouvelHotel=(a,s,key)=>a.createHotel(s,key,hot('Hotel Essai '+key,'makkah',21_419_000n,39_826_206n));
  // ----- 8. Retrait d'un droit au registre : l'agence Alpha est suspendue, le temoin Beta reste actif -----
  const versionO1=(await offre()).version;
  const avant13=[await catalogue(),code(await k.sellerOffers(sA,0n,10n)),code(await nouvelHotel(k,sA,'a1'))].join(',');
  ok(await E.setHold(A,true,ok(await E.agency(A)).version));const t13=Number(await pic.getTime());
  const aussitot13=[code(await nouvelHotel(k,sA,'a2')),code(await k.sellerOffers(sA,0n,10n)),code(await k.sellerOffersBrief(sA,0n,10n))].join(',');
  await settle(60_000);const ecoule13=Number(await pic.getTime())-t13;
  test('E-13','Agence Alpha suspendue au registre, agence temoin Beta active. Avant : catalogue = les deux offres ; sellerOffers et createHotel d Alpha acceptes. Aussitot la suspension : createHotel et sellerOffers d Alpha refuses (suspended) ; la lecture de surete sellerOffersBrief reste acceptee. Constat apres une avance simulee de 60 s (temps ecoule depuis la suspension : '+ecoule13+' ms) : le catalogue ne porte plus que l offre temoin ; createHotel d Alpha toujours refuse ; le retrait de sa propre offre (suspendOffer) reste permis a Alpha ; Beta ecrit toujours',
   [avant13,aussitot13,ecoule13>=60_000&&ecoule13<61_000,await catalogue(),code(await nouvelHotel(k,sA,'a3')),code(await k.suspendOffer(o1,versionO1)),code(await nouvelHotel(kb,sB,'b1'))].join(' | '),'Sejour Essai+Sejour Temoin,ok,ok | suspended,suspended,ok | true | Sejour Temoin | suspended | ok | ok');
  // ----- 9. Retrait du service, isole : l'agence temoin Beta est active et n'a rien perdu au registre -----
  const lecturePrivee=async()=>[code(await p.myReservation(r2)),code(await kb.sellerReservations(sB,{status:[],offer:[]},0n,10n)),code(await C(admin).status())].join('/');
  const ecriture=async key=>[code(await nouvelHotel(kb,sB,key)),code(await p.reserve('essai-'+key,{...d2,offerVersion:(await offreB().catch(()=>({version:0n}))).version}))].join('/');
  const autresPubliques=async()=>[code(await anonyme.publicOffer(o2)),code(await anonyme.publicHotel(hB)),code(await anonyme.hotelPhoto(hB,0n)),code(await anonyme.sellerProfile(sB)),code(await anonyme.hello())].join('/');
  const avant14=[await autresPubliques(),await catalogue(),await lecturePrivee(),await ecriture('b2'),await verif(anonyme),(await anonyme.settings()).length===nbReglages].join(',');
  ok(await E.setService(com,false));const t14=Number(await pic.getTime());
  const aussitot14=[await lecturePrivee(),await ecriture('b3'),await catalogue(),await verif(anonyme),await autresPubliques()].join(',');
  await settle(60_000);const ecoule14=Number(await pic.getTime())-t14;
  test('E-14a','Temoin AVANT le retrait du service (agence Beta active) : catalogue servi ; lectures privees acceptees (pelerin, agence, proprietaire) ; ecritures acceptees (hotel, reservation) ; verification publique du numero connu complete (etat, 1 voyageur, heure de vente, vendeur, titre) ; reglages publics ; en tete, les autres lectures publiques (offre, hotel, photo absente, profil du vendeur, hello)',
   avant14,'ok/ok/notFound/ok/ok,Sejour Temoin,ok/ok/ok,ok/ok,sold/1/1/1/1,true');
  test('E-14b','Service desenregistre par le proprietaire, AUSSITOT : lectures privees et ecritures deja refusees. Le catalogue, la verification complete et les autres lectures publiques sont ENCORE servis, sur la derniere observation du registre',aussitot14,'forbidden/forbidden/forbidden,forbidden/forbidden,Sejour Temoin,sold/1/1/1/1,ok/ok/notFound/ok/ok');
  test('E-14c','Service desenregistre, constat apres une avance simulee de 60 s (temps ecoule depuis le retrait : '+ecoule14+' ms) : offre, hotel, photo, profil du vendeur et hello indisponibles ; catalogue indisponible ; lectures privees refusees ; ecritures refusees. Deux reponses publiques RESTENT : la verification d un numero connu, reduite a l etat et au nombre de voyageurs (ni heure de vente, ni vendeur, ni titre), pour un visiteur comme pour le pelerin ; et les reglages de Commerce (ses limites, aucune donnee). Retour arriere sans suppression',
   [ecoule14>=60_000&&ecoule14<61_000,await autresPubliques(),await catalogue(),await lecturePrivee(),await ecriture('b4'),await verif(anonyme),await verif(p),(await anonyme.settings()).length===nbReglages].join(','),'true,unavailable/unavailable/unavailable/unavailable/unavailable,unavailable,forbidden/forbidden/forbidden,forbidden/forbidden,sold/1/0/0/0,sold/1/0/0/0,true');
  const b6=await solde(com),b7=await solde(reg);
  console.log('MESURE locale, NON transposable au reseau (PocketIC) — registre : mise a jour R4 '+T(b1-b2)+' ; Commerce : installation et premiere relecture '+T(b3-b4)+', parcours complet '+T(b4-b5)+', mise a jour et fin de sequence '+T(b5-b6)+' ; registre sur toute la sequence '+T(b1-b7));
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
