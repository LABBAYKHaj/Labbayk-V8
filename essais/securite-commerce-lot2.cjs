'use strict';
// Service Commerce, LOT 2 : essais de la REVUE DE SECURITE de l'auteur (docs/SECURITE-COMMERCE-LOT2.md).
// Ces essais ne verifient pas que le service fonctionne : ils montrent ce qu'un inscrit peut faire AUJOURD'HUI pour encombrer,
// epuiser ou priver de trace, et ils mesurent. Chaque ligne « PASS » veut dire : le constat decrit est bien observe sur ce code.
// Quand un constat est corrige, son essai est retourne (le comportement observe avant doit alors etre refuse) et marque « CORRIGE ».
// Corriges le 1er janvier 2027 : R5 (borne du filtre de reserve), R7 (compte lu avant le tirage). Leurs controles de non-regression sont dans
// « npm test » (L-53 a L-54 de commerce-lot2.cjs) ; R2 partie interne et R8 sont dans commerce-lot2-journal.cjs (J-9 a J-15).
// Toujours OUVERTS, en attente d'une decision sur la regle visible : R1, R2 (plafond des appuis), R3, R4, R6.
// Ce fichier n'est PAS dans « npm test » : il decrit surtout des faiblesses ouvertes, pas une garantie.
// DEUX canisters reels sous PocketIC : le registre R4 et Commerce. Identites, agence, hotel et offres fictifs. Aucun reseau.
// node essais/securite-commerce-lot2.cjs [--lot1=chemin/Commerce-lot1.wasm]
//   --lot1 : module du lot 1 (revision a07eae2) pour l'essai de mise a jour lot 1 -> lot 2. Sans cet argument, le script tente de le
//   compiler depuis l'historique git (git show a07eae2:backend/Commerce/src/Commerce.mo). Dans les deux cas l'empreinte du module doit etre celle
//   enregistree pour le lot 1 (backend/EMPREINTES.json a la revision 9d666ca de develop). Sans module de reference conforme, l'essai U est
//   NON CONCLUANT : le script le dit et sort avec le code 3, jamais 0. Avec le module seul, sans la source du lot 1 (pas d'historique git),
//   U-6 et U-7 ne peuvent pas etre joues : le bilan est PARTIEL, le script le dit et sort aussi avec le code 3. Code 0 : bilan COMPLET seulement.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),cp=require('node:child_process');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const racine=path.resolve(__dirname,'..'),B=path.join(racine,'backend');
const regW=path.join(B,'Entreprise/build/Entreprise.wasm'),comW=path.join(B,'Commerce/build/Commerce.wasm');
const regIdl=require(path.join(B,'Entreprise/build/Entreprise.idl.cjs')).idlFactory,comIdl=require(path.join(B,'Commerce/build/Commerce.idl.cjs')).idlFactory;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'securite-lot2-'));
const compiler=(source,dossier)=>{fs.mkdirSync(dossier,{recursive:true});fs.writeFileSync(path.join(dossier,'Commerce.mo'),source);cp.execFileSync(process.execPath,[path.join(B,'build.cjs'),'Commerce',path.join(dossier,'Commerce.mo'),dossier],{encoding:'utf8'});return path.join(dossier,'Commerce.wasm')};
const P=n=>{const b=new Uint8Array(32);b[0]=n;b[3]=6;return Principal.selfAuthenticating(b)};
const admin=P(2),owner=P(1),t0=Date.parse('2027-01-01T00:00:00Z'),day=86400000;
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?v+'n':v);
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];
const ok=r=>{if(!(r&&'ok' in r))throw new Error('preparation : '+J(r));return r.ok};
let pass=0,fail=0,nonConcluant=false,partiel=false;const test=(id,label,value,expected)=>{const g=String(value)===String(expected);g?pass++:fail++;console.log((g?'PASS ':'FAIL ')+id+' '+label+' → '+String(value)+(g?'':' (attendu '+expected+')'))};
const note=t=>console.log('MESURE '+t);
const image=n=>{const b=new Uint8Array(n).fill(5);b.set([0xFF,0xD8,0xFF]);return b};

// Un monde fictif : registre R4, Commerce (module donne), une agence active avec un commercial, un hotel, une offre publiee de 10 places.
async function monde(server,wasm){
 const pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
 const reg=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:reg,wasm:regW,arg:IDL.encode([IDL.Principal],[admin])});
 const com=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:com,wasm,arg:IDL.encode([IDL.Principal],[reg])});
 const R=p=>{const a=pic.createActor({canisterId:reg,idlFactory:regIdl});a.setPrincipal(p);return a};
 const filtre=a=>new Proxy(a,{get:(t,m)=>typeof t[m]!=='function'||m==='setPrincipal'?t[m]:async(...x)=>{try{return await t[m](...x)}catch(e){if(String(e&&e.message).includes('canister_inspect_message'))return {err:{filtre:null}};throw e}}});
 const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return filtre(a)};
 const settle=async(ms=0)=>{if(ms)await pic.advanceTime(ms);for(let i=0;i<10;i++)await pic.tick()};
 const e=R(admin);
 const person=async n=>{const a=R(P(n));const account=ok(await a.register());ok(await a.setRecovery(P(n+1)));return {key:P(n),account}};
 const chief=await person(10),sales=await person(30);
 const A=ok(await e.registerAgency({name:'Agence Alpha',country:'CF',city:'Bangui',reference:'R-A',key:'A',validUntil:BigInt(t0+200*day)*1000000n}));
 ok(await e.activate(A,ok(await e.agency(A)).version));ok(await R(chief.key).acceptChief(ok(await e.proposeChief(A,chief.account,'n-A'))));
 ok(await R(chief.key).setMember(A,sales.account,{sales:null},0n));
 const charte=ok(await e.publishPolicy('Charte fictive','empreinte-fictive-1'));ok(await R(chief.key).acceptPolicy(A,charte));
 ok(await e.setService(com,true));await settle(21_000);
 const sA={agency:A};
 const hM=ok(await C(sales.key).createHotel(sA,'hM',{name:'Hotel Essai La Mecque',city:{makkah:null},gps:[{latE6:21_419_000n,lonE6:39_826_206n}],declaredDistanceM:[],about:'fictif'}));
 ok(await C(chief.key).setPaymentInfo(sA,0n,'PAIEMENT-FICTIF-70000001'));
 const o1=ok(await C(sales.key).createOffer(sA,'sej',{kind:{omra:null},rubric:{lodging:null},tier:[],title:'Sejour Essai',about:'offre fictive',departure:[20270301],return:[20270315],depositXaf:[100_000n],
  options:[{id:[],optionLabel:'La Mecque seule',hotels:[hM],prices:[{beds:[],priceXaf:200_000n,breakdown:[]}],bedsMax:[]}]}));
 ok(await C(sales.key).setPlaces(o1,hM,1n,10n));ok(await C(sales.key).publishOffer(o1,1n));await settle(21_000);
 const offre=async()=>ok(await C(chief.key).sellerOffers(sA,0n,50n)).items.find(x=>x.id===o1);
 const placesM=async()=>(await offre()).places.find(l=>l.hotel===hM);
 const regler=async(cle,valeur)=>{const s=(await C(admin).settings()).find(x=>x.key===cle);return C(admin).setSetting(cle,s.version,valeur)};
 return {pic,reg,com,R,C,settle,person,chief,sales,sA,hM,o1,offre,placesM,regler};
}

(async()=>{
 const server=await PocketIcServer.start();const mondes=[];
 try{
  // =====================================================================================================================
  // Monde 1 : module du depot, tel qu'il est compile.
  // =====================================================================================================================
  const m=await monde(server,comW);mondes.push(m);const {C,sA,hM,o1}=m;
  const p1=await m.person(70),p2=await m.person(80);
  const OV=async()=>(await m.offre()).version;
  const dem=async(n=1,extra={})=>({offer:o1,option:1n,offerVersion:await OV(),beds:[],travelers:Array.from({length:n},(_,i)=>({name:'Voyageur Fictif '+(i+1),gender:i%2?{woman:null}:{man:null}})),couples:0,contact:'+236 70 00 00 01',note:'',...extra});
  const etat=async()=>ok(await C(admin).status());

  // ----- R1, CORRIGE (decision du proprietaire, 1er janvier 2027, 09 h 15) : 10 demandes creees par personne et par jour -----
  const avant=await etat();const TOURS=12;let faits=0,refus='aucun';
  for(let i=0;i<TOURS;i++){const r=await C(p1.key).reserve('boucle-'+i,await dem());if(code(r)!=='ok'){refus=code(r);break}
   ok(await C(p1.key).openClaim(r.ok,1n,'Reclamation fictive '+i));ok(await C(p1.key).cancelReservation(r.ok,2n,'Essai de revue'));faits++}
  const apres=await etat();
  test('R1-a',`CORRIGE — le meme inscrit reserve, reclame et annule en boucle : 10 tours acceptes, le onzieme est refuse (limit)`,[faits,refus].join(','),'10,limit');
  test('R1-b','CORRIGE — ses reservations gardees s arretent au plafond du jour',ok(await C(p1.key).myReservations(0n,50n)).total,10);
  test('R1-c','CORRIGE — le proprietaire ne recoit pas plus de reclamations que ce plafond',ok(await C(admin).claims(0n,50n)).total,10);
  test('R1-d','CORRIGE — le journal ordinaire ne prend que 3 lignes par tour accepte (30), rien pour le refus',apres.events-avant.events,30n);
  await m.settle(86_400_000);   // le lendemain : le compteur du jour de p1 repart, pour la suite de la revue

  // ----- R3, CORRIGE : part de stockage par personne (reglage, 10 Mo au depart ; ici 400 Ko pour un essai court) -----
  ok(await m.regler('proofBytes.total',1_000_000n));ok(await m.regler('proofBytes.perAccount',400_000n));
  let poses=0;for(let i=0;i<3;i++){const r=ok(await C(p1.key).reserve('preuve-'+i,await dem()));if(code(await C(p1.key).setProof(r,1n,'image/jpeg',image(300_000)))==='ok')poses++;ok(await C(p1.key).cancelReservation(r,poses&&i===0?2n:1n,'Essai de revue'))}
  const rp2=ok(await C(p2.key).reserve('p2',await dem()));
  test('R3-a','CORRIGE — un inscrit tente 3 preuves de 300 Ko sur des demandes qu il annule : une seule tient dans sa part, les deux autres sont refusees',[poses,ok(await C(p1.key).myReservations(0n,50n)).items.filter(x=>x.hasProof&&'cancelled' in x.status).length].join(','),'1,1');
  test('R3-b','CORRIGE — il ne peut plus remplir le plafond total a lui seul : un AUTRE pelerin depose sa preuve (200 Ko)',code(await C(p2.key).setProof(rp2,1n,'image/jpeg',image(200_000))),'ok');
  ok(await m.regler('proofBytes.total',500_000_000n));ok(await m.regler('proofBytes.perAccount',10_000_000n));

  // ----- R4, CORRIGE : la preuve est figee a « Vendu » -----
  ok(await C(p2.key).setProof(rp2,2n,'image/jpeg',image(1_200)));ok(await C(m.sales.key).markSold(rp2,3n,200_000n));
  const avantV=ok(await C(m.sales.key).proof(rp2)).data.length;
  const remplace=code(await C(p2.key).setProof(rp2,4n,'image/jpeg',image(2_400)));const apresV=ok(await C(m.sales.key).proof(rp2)).data.length;
  const retire=code(await C(p2.key).removeProof(rp2,4n));
  test('R4','CORRIGE — apres « Vendu », le pelerin ne peut ni remplacer ni retirer sa preuve : le vendeur retrouve la piece sur laquelle il a vendu',[avantV,remplace,apresV,retire,ok(await C(m.sales.key).proof(rp2)).data.length].join(','),'1200,invalid,1200,invalid,1200');

  // ----- R6, CORRIGE : l'annulation d'une vente ne porte plus une ligne au-dela du reglage « places.max » -----
  const max=(await C(admin).settings()).find(x=>x.key==='places.max').value;
  ok(await C(m.sales.key).setPlaces(o1,hM,(await m.placesM()).version,max));
  ok(await C(p2.key).cancelReservation(rp2,4n,'Essai de revue'));
  test('R6','CORRIGE — vente de 1, ligne reglee au maximum par le vendeur, vente annulee : la ligne reste au maximum, et la demande porte « places a verifier »',[(await m.placesM()).places-max,ok(await C(p2.key).myReservation(rp2)).placesCheckAt.length].join(','),'0,1');
  ok(await C(m.sales.key).setPlaces(o1,hM,(await m.placesM()).version,10n));

  // ----- R5 : le filtre d'entree compte des octets, les limites de texte comptent des signes -----
  ok(await m.regler('travelers.max',50n));ok(await C(m.sales.key).setPlaces(o1,hM,(await m.placesM()).version,60n));
  const groupe=(nom)=>Array.from({length:50},(_,i)=>({name:nom.repeat(80).slice(0,78)+String(i).padStart(2,'0'),gender:{man:null}}));
  const latin=await C(p2.key).reserve('latin',await dem(1,{travelers:groupe('a'),note:'n'.repeat(500)}));
  const arabe=await C(p2.key).reserve('arabe',await dem(1,{travelers:groupe('\u0639'),note:'\u0646'.repeat(500)}));
  test('R5','CORRIGE — groupe de 50, noms de 80 signes, note de 500 signes : accepte en lettres latines ET en lettres arabes (2 octets par signe)',[code(latin),code(arabe)].join(','),'ok,ok');
  ok(await m.regler('travelers.max',10n));

  // ----- R7 : cout des appels refuses (mesure) -----
  {const inconnu=C(P(99));const d7=await dem();   // la demande est preparee AVANT la mesure : sa preparation lit l'offre, ce qui coute aussi au service
   const b0=await m.pic.getCyclesBalance(m.com);for(let i=0;i<5;i++)await inconnu.reserve('x'+i,d7);const b1=await m.pic.getCyclesBalance(m.com);
   const b2=await m.pic.getCyclesBalance(m.com);for(let i=0;i<5;i++)await inconnu.myReservations(0n,10n);const b3=await m.pic.getCyclesBalance(m.com);
   const r=(Number(b0)-Number(b1))/5,l=(Number(b2)-Number(b3))/5;
   note(`R7 cle sans compte : reserve() refuse coute ${Math.round(r/1e6)} millions de cycles par appel (compte lu AVANT le tirage du numero) ; myReservations() refuse ${Math.round(l/1e6)} millions`);
   test('R7','CORRIGE — un reserve() refuse a une cle sans compte ne paie plus de tirage au hasard : son cout reste voisin de celui d une lecture refusee (moins de 1,2 fois)',r<1.2*l,true)}

  // =====================================================================================================================
  // Monde 2 : meme code, journal ordinaire reduit a 150 lignes (au lieu de 20 000), pour montrer le remplissage.
  // =====================================================================================================================
  const src=fs.readFileSync(path.join(B,'Commerce/src/Commerce.mo'),'utf8');const cst='transient let MAX_EVENTS : Nat = 20_000;';if(src.split(cst).length!==2)throw new Error('constante du journal introuvable');
  const j=await monde(server,compiler(src.replace(cst,'transient let MAX_EVENTS : Nat = 150;'),path.join(tmp,'journal')));mondes.push(j);
  {const q1=await j.person(70),q2=await j.person(80);const v=(await j.offre()).version;
   const d={offer:j.o1,option:1n,offerVersion:v,beds:[],travelers:[{name:'Voyageur Fictif',gender:{man:null}}],couples:0,contact:'+236 70 00 00 02',note:''};
   const a=ok(await j.C(q1.key).reserve('a',d)),b=ok(await j.C(q2.key).reserve('b',d));
   const st=async()=>ok(await j.C(admin).status());
   const e0=(await st()).events;let acceptes=0;for(let i=0;i<200;i++){if(code(await j.C(q1.key).declarePaid(a,i?2n:1n,[]))==='ok')acceptes++}
   const refs=[];for(let i=0;i<7;i++){const X=ok(await j.C(q1.key).myReservation(a));refs.push(code(await j.C(q1.key).declarePaid(a,X.version,['REF-'+i])))}
   const plein=await st();
   test('R2-a','CORRIGE — un pelerin repete 200 fois « J ai paye » sur SA demande : chaque appui est servi, un seul prend une ligne ; 7 references differentes ensuite : 5 corrections, puis refus ; le journal (copie d essai a 150 lignes) n est pas rempli',[acceptes,refs.join('+'),plein.events-e0,plein.unlogged].join(','),'200,ok+ok+ok+ok+ok+limit+limit,6,0');
   const vente=code(await j.C(j.sales.key).markSold(b,1n,200_000n));const apresVente=await st();
   test('R2-b','CORRIGE — la vente d un AUTRE pelerin garde ses deux lignes au journal : « Vendu » et le retrait des places',[vente,apresVente.events-plein.events,apresVente.unlogged].join(','),'ok,2,0');
   const annule=code(await j.C(j.sales.key).cancelReservation(b,2n,'Essai de revue'));const apresAnnule=await st();
   const X=ok(await j.C(q2.key).myReservation(b));
   test('R2-c','CORRIGE — son annulation par l agence aussi (retour des places et annulation) ; la vente sans trace possible est refusee : J-16 a J-19 du banc du journal',[annule,apresAnnule.events-apresVente.events,X.cancelledBySeller[0],X.cancelledAt.length].join(','),'ok,2,true,1');
   note('R2 corrige : 200 appuis identiques ne prennent qu une ligne ; 5 corrections au plus par reservation')}

  // =====================================================================================================================
  // Monde 3 : mise a jour du module du lot 1 (a07eae2) vers le module du lot 2, donnees conservees.
  // =====================================================================================================================
  const REF_LOT1='0505dbce4e734125f138125aa8fc3ad4c2b1f333d9456fca1f68599471ef650d';   // backend/Commerce/build/Commerce.wasm dans backend/EMPREINTES.json, develop a 9d666ca
  const sha=f=>require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  let lot1=process.argv.find(x=>x.startsWith('--lot1='))?.slice(7),srcLot1=null;
  // La SOURCE du lot 1 (historique git) sert aux copies reduites de U-6 et U-7, meme quand le module est fourni par --lot1.
  // --sans-historique : ne pas lire l'historique (pour essayer le cas « module conforme seul »).
  if(!process.argv.includes('--sans-historique')){try{srcLot1=cp.execFileSync('git',['show','a07eae2fbb0b92422d94b74a322f00e1fdcc9e94:backend/Commerce/src/Commerce.mo'],{cwd:racine,encoding:'utf8',maxBuffer:1<<26,stdio:['ignore','pipe','ignore']})}catch(_){srcLot1=null}}
  if(!lot1){try{lot1=srcLot1?compiler(srcLot1,path.join(tmp,'lot1')):null}catch(_){lot1=null}}
  if(lot1&&fs.existsSync(lot1)){const h=sha(lot1);test('U-0','Le module de reference du lot 1 (revision a07eae2) a l empreinte enregistree pour le lot 1',h,REF_LOT1);if(h!==REF_LOT1)lot1=null}else lot1=null;
  if(!lot1){nonConcluant=true;console.log('NON CONCLUANT U : pas de module de reference du lot 1 conforme (ni --lot1, ni historique git). La mise a jour lot 1 -> lot 2 n est PAS prouvee par ce passage.')}
  else{const u=await monde(server,lot1);mondes.push(u);
   ok(await u.regler('places.max',500n));
   const visa=ok(await u.C(u.sales.key).createOffer(u.sA,'visa',{kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa Essai',about:'fictif',departure:[],return:[],depositXaf:[],options:[{id:[],optionLabel:'Visa',hotels:[],prices:[{beds:[],priceXaf:100_000n,breakdown:[]}],bedsMax:[]}]}));
   const lire=async()=>J([await u.offre(),ok(await u.C(u.chief.key).sellerOffers(u.sA,0n,50n)).items.map(x=>[x.id,x.version,x.title]),ok(await u.C(u.chief.key).sellerSheet(u.sA)),ok(await u.C(u.chief.key).sellerHotels(u.sA,0n,50n)),(await u.C(admin).settings()).filter(x=>x.key==='places.max'||x.key==='payment.changesPerDay')]);
   const a=await lire(),sa=ok(await u.C(admin).status());
   const maj=async(w,wasm)=>{try{await w.pic.upgradeCanister({canisterId:w.com,sender:owner,wasm,arg:IDL.encode([IDL.Principal],[w.reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});await w.settle(21_000);return ''}catch(e){return String(e&&e.message).slice(0,300)}};
   const erreur=await maj(u,comW);
   test('U-1','Le module du lot 2 s installe par mise a jour sur le module du lot 1, sans effacement',erreur,'');
   if(!erreur){const b=await lire(),sb=ok(await u.C(admin).status());
    test('U-2','Offres (numeros, versions, titres), places, fiche du vendeur et ses moyens de paiement, hotel, reglage change par le proprietaire : identiques apres la mise a jour',a===b,true);
    test('U-3','Journal et compteurs conserves (nombre de lignes, omissions, hotels, offres) ; la capacite totale du journal passe de 45 000 a 65 000 (budget des lectures)',[J([sa.events,sa.unlogged,sa.hotels,sa.offers])===J([sb.events,sb.unlogged,sb.hotels,sb.offers]),sa.eventsMax,sb.eventsMax].join(','),'true,45000,65000');
    const q=await u.person(70);const r=await u.C(q.key).reserve('k',{offer:u.o1,option:1n,offerVersion:(await u.offre()).version,beds:[],travelers:[{name:'Voyageur Fictif',gender:{man:null}}],couples:0,contact:'+236 70 00 00 03',note:''});
    test('U-4','Apres la mise a jour, un pelerin reserve sur l offre creee au lot 1, et l agence la marque « Vendu » : 10 places deviennent 9',[code(r),code(await u.C(u.sales.key).markSold(r.ok,1n,0n)),(await u.placesM()).places].join(','),'ok,ok,9');
    const h2=ok(await u.C(u.sales.key).createHotel(u.sA,'h2',{name:'Hotel Essai Medine',city:{madinah:null},gps:[{latE6:24_470_000n,lonE6:39_611_100n}],declaredDistanceM:[],about:'fictif'}));
    const o3=ok(await u.C(u.sales.key).createOffer(u.sA,'visa2',{kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa Essai 2',about:'fictif',departure:[],return:[],depositXaf:[],options:[{id:[],optionLabel:'Visa',hotels:[],prices:[{beds:[],priceXaf:100_000n,breakdown:[]}],bedsMax:[]}]}));
    test('U-5','Les numeros ne resservent pas apres la mise a jour : nouvel hotel et nouvelle offre au-dela des numeros du lot 1 ; la meme cle de creation rend l offre du lot 1',[h2>u.hM,o3>visa&&visa>u.o1,ok(await u.C(u.sales.key).createOffer(u.sA,'visa',{kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa Essai',about:'fictif',departure:[],return:[],depositXaf:[],options:[{id:[],optionLabel:'Visa',hotels:[],prices:[{beds:[],priceXaf:100_000n,breakdown:[]}],bedsMax:[]}]}))===visa].join(','),'true,true,true')}
   // ----- Budgets separes du journal a travers la mise a jour : copies reduites des DEUX modules (6 actes du proprietaire ; 5 lectures au lot 2) -----
   if(srcLot1){const reduit=(source,dossier,lectures)=>{let t=source;for(const [x,y] of [['transient let MAX_SENSITIVE : Nat = 5_000;','transient let MAX_SENSITIVE : Nat = 6;']].concat(lectures?[['transient let MAX_READS : Nat = 20_000;','transient let MAX_READS : Nat = 5;']]:[])){if(t.split(x).length!==2)throw new Error('constante introuvable : '+x);t=t.replace(x,y)}return compiler(t,path.join(tmp,dossier))};
    const w=await monde(server,reduit(srcLot1,'lot1-reduit',false));mondes.push(w);
    const av=[];for(let i=0;i<4;i++)av.push(code(await w.regler('places.max',BigInt(500+i))));
    const e2=await maj(w,reduit(src,'lot2-reduit',true));
    if(e2)test('U-6','Mise a jour des copies reduites',e2,'');
    else{const ap=[];for(let i=0;i<3;i++)ap.push(code(await w.regler('places.max',BigInt(600+i))));
     test('U-6','Budget de l administration conserve a travers la mise a jour : 4 actes au lot 1, puis 2 acceptes et le 3e refuse au lot 2 (budget de 6)',[av.join('+'),ap.join('+')].join(' | '),'ok+ok+ok+ok | ok+ok+unavailable');
     const L=[];for(let i=0;i<6;i++)L.push(code(await w.C(admin).claims(0n,10n)));
     test('U-7','Budget des lectures, nouveau au lot 2 : il part de zero apres la mise a jour et reste separe (5 lectures servies, la 6e refusee), alors que le budget de l administration est plein',L.join('+'),'ok+ok+ok+ok+ok+unavailable')}}
   else{partiel=true;console.log('SAUTE U-6, U-7 : ces controles demandent la source du lot 1 (historique git), pas seulement son module. Le bilan de la mise a jour est PARTIEL.')}}

  console.log(`\nRevue de securite du lot 2 : ${pass} controles conformes au constat decrit, ${fail} non conformes`);
  // Trois bilans, jamais confondus : COMPLET (U-0 a U-7 joues, code 0 si tout est conforme) ; PARTIEL (module conforme mais sans la source du lot 1 :
  // U-6 et U-7 non joues, code 3) ; NON CONCLUANT (pas de module de reference conforme : aucune mise a jour prouvee, code 3).
  console.log('BILAN DE LA MISE A JOUR lot 1 -> lot 2 : '+(nonConcluant?'NON CONCLUANT (aucun module de reference conforme)':partiel?'PARTIEL (U-0 a U-5 joues ; U-6 et U-7 NON joues)':'COMPLET (U-0 a U-7 joues)'));
 }finally{for(const x of mondes){try{await x.pic.tearDown()}catch(_){}}await server.stop();fs.rmSync(tmp,{recursive:true,force:true})}
 process.exit(fail?1:(nonConcluant||partiel)?3:0);
})().catch(e=>{console.error(e);process.exit(2)});
