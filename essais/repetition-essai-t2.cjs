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
const R3=path.join(B,'ref/Entreprise-R3-45B.wasm'),R4=path.join(B,'essai-1c/Entreprise/build/Entreprise.wasm'),COM=path.join(B,'Commerce/build/Commerce.wasm');
const REF=JSON.parse(fs.readFileSync(path.join(B,'EMPREINTES.json'),'utf8'));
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
  test('E-0','Modules de la repetition = references du depot : registre en ligne R3 45B, registre R4 45B, Commerce lots 1 et 2',
   [sha(R3)===REF['backend/ref/Entreprise-R3-45B.wasm'],sha(R3).slice(0,8),sha(R4)===REF['backend/essai-1c/Entreprise/build/Entreprise.wasm'],sha(R4).slice(0,8),sha(COM)===REF['backend/Commerce/build/Commerce.wasm'],sha(COM).slice(0,8)].join(','),'true,0bcd259a,true,0f924a14,true,'+REF['backend/Commerce/build/Commerce.wasm'].slice(0,8));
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
  test('E-4','Commerce : memes controleurs que le registre ; tant que le service n est pas enregistre, il ne sert rien (catalogue indisponible, ecriture refusee)',
   [(await pic.getControllers(com)).map(String).sort().join(',')===c1,code(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)),code(await C(chef.key).setPaymentInfo({agency:A},0n,'PAIEMENT-FICTIF-70000001'))].join(','),'true,unavailable,forbidden');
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
  ok(await p.openClaim(r,4n,'Reclamation fictive'));
  test('E-10','Reclamation ouverte par le pelerin : le proprietaire lit le dossier et la preuve (traces) ; l agence voit la date, pas le texte',
   [code(await C(admin).claimReservation(r)),(x=>'ok' in x?x.ok.data.length:code(x))(await C(admin).proof(r)),ok(await k.sellerReservations(sA,{status:[],offer:[]},0n,10n)).items[0].claim[0].text===''].join(','),'ok,1200,true');
  // ----- 6. Mise a jour de Commerce en place (niveau orange apres creation) : donnees conservees -----
  const avant=J(await fiche())+await pl();const b5=await solde(com);
  for(let n=0;;){try{await pic.upgradeCanister({canisterId:com,sender:owner,wasm:COM,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});break}
   catch(e){if(!/CanisterInstallCodeRateLimited/.test(String(e))||++n>40)throw e;for(let i=0;i<20;i++)await pic.tick()}}
  await settle(21_000);
  test('E-11','Mise a jour de Commerce, memoire conservee : reservation, preuve et places identiques',[J(await fiche())+await pl()===avant,(x=>'ok' in x?x.ok.data.length:code(x))(await p.proof(r))].join(','),'true,1200');
  test('E-12','Le pelerin annule sa vente : les places reviennent une seule fois',[code(await p.cancelReservation(r,(await fiche()).version,'Voyage reporte (fictif)')),await pl(),code(await p.cancelReservation(r,(await fiche()).version,'encore'))].join(','),'ok,10/10,invalid');
  // ----- 7. Retrait d'un droit au registre, puis retrait du service -----
  ok(await E.setHold(A,true,ok(await E.agency(A)).version));await settle(61_000);
  test('E-13','Agence suspendue au registre : apres 60 secondes au plus, ses offres ont quitte le catalogue et ses ecritures sont refusees',
   [(x=>'ok' in x?x.ok.total:code(x))(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)),code(await k.createHotel(sA,'hX',hot('Hotel Essai Refuse','makkah',21_419_000n,39_826_206n)))].join(','),'0,suspended');
  ok(await E.setService(com,false));await settle(61_000);
  test('E-14','Service desenregistre par le proprietaire : plus rien n est servi ni ecrit (retour arriere sans suppression)',
   [code(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,10n)),code(await p.reserve('essai-2',d))].join(','),'unavailable,forbidden');
  const b6=await solde(com),b7=await solde(reg);
  console.log('MESURE locale, NON transposable au reseau (PocketIC) — registre : mise a jour R4 '+T(b1-b2)+' ; Commerce : installation et premiere relecture '+T(b3-b4)+', parcours complet '+T(b4-b5)+', mise a jour et fin de sequence '+T(b5-b6)+' ; registre sur toute la sequence '+T(b1-b7));
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
