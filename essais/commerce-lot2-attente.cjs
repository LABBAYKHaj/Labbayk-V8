'use strict';
// Service Commerce, LOT 2 : ce qui se croise PENDANT l'attente du registre. Commerce reel, REGISTRE FACTICE
// (essais/registre-factice/RegistreFactice.mo, compile ici, jamais livre). L'ordre est IMPOSE : le registre factice retient la reponse
// de la premiere ecriture, la seconde aboutit entierement, puis la premiere est relachee. Contre-essais demandes par ChatGPT (n° 34).
// Identites et donnees fictives. node essais/commerce-lot2-attente.cjs [--wasm=chemin]
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const comW=process.argv.find(x=>x.startsWith('--wasm='))?.slice(7)||path.join(B,'Commerce/build/Commerce.wasm');
const comIdl=require(path.join(B,'Commerce/build/Commerce.idl.cjs')).idlFactory;
const facIdl=({IDL})=>IDL.Service({holdNext:IDL.Func([],[],[]),holdNextAccount:IDL.Func([],[],[]),holdNextAdmin:IDL.Func([],[],[]),setState:IDL.Func([IDL.Variant({active:IDL.Null,closed:IDL.Null,expired:IDL.Null,pending:IDL.Null,suspended:IDL.Null})],[],[]),release:IDL.Func([],[],[]),isHolding:IDL.Func([],[IDL.Bool],['query']),setAccount:IDL.Func([IDL.Principal,IDL.Nat],[],[]),setNoAccount:IDL.Func([IDL.Principal,IDL.Bool],[],[]),setValidFor:IDL.Func([IDL.Int],[],[])});
const P=n=>{const b=new Uint8Array(32);b[0]=n;b[3]=6;return Principal.selfAuthenticating(b)};
const admin=P(2),owner=P(1),chef=P(10),t0=Date.parse('2027-01-01T00:00:00Z');
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?v+'n':v);
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];
const ok=r=>{if(!(r&&'ok' in r))throw new Error('preparation : '+J(r));return r.ok};
let pass=0,fail=0;const test=(id,label,value,expected)=>{const g=String(value)===String(expected);g?pass++:fail++;console.log((g?'PASS ':'FAIL ')+id+' '+label+' → '+String(value)+(g?'':' (attendu '+expected+')'))};
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'registre-factice-'));
 cp.execFileSync(process.execPath,[path.join(B,'build.cjs'),'RegistreFactice',path.join(__dirname,'registre-factice/RegistreFactice.mo'),tmp],{stdio:['ignore','ignore','inherit']});
 const server=await PocketIcServer.start();let pic;
 try{
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  const reg=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:reg,wasm:path.join(tmp,'RegistreFactice.wasm'),arg:IDL.encode([IDL.Principal],[admin])});
  const com=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:com,wasm:comW,arg:IDL.encode([IDL.Principal],[reg])});
  const F=pic.createActor({canisterId:reg,idlFactory:facIdl});F.setPrincipal(owner);
  const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return a};
  const settle=async(ms=0)=>{if(ms)await pic.advanceTime(ms);for(let i=0;i<10;i++)await pic.tick()};
  await settle();
  // Le vendeur (chef de l'agence 1) a le compte 1 ; chaque pelerin recoit un compte distinct, pour ne jamais etre pris pour le vendeur.
  const sA={agency:1n},k=C(chef);let np=0;
  const pelerin=async()=>{const p=P(100+(++np));await F.setAccount(p,BigInt(100+np));return p};
  const hot=(name,city,lat,lon)=>({name,city:{[city]:null},gps:[{latE6:lat,lonE6:lon}],declaredDistanceM:[],about:'fictif'});
  const hM=ok(await k.createHotel(sA,'hM',hot('Hotel Essai La Mecque','makkah',21_419_000n,39_826_206n)));
  const hD=ok(await k.createHotel(sA,'hD',hot('Hotel Essai Medine','madinah',24_470_000n,39_611_100n)));
  ok(await k.setPaymentInfo(sA,0n,'PAIEMENT-FICTIF-70000001'));
  const sej={kind:{omra:null},rubric:{lodging:null},tier:[],title:'Sejour Essai',about:'offre fictive',departure:[20270301],return:[20270315],depositXaf:[100_000n],
   options:[{id:[],optionLabel:'La Mecque et Medine',hotels:[hM,hD],prices:[{beds:[2],priceXaf:500_000n,breakdown:[]}],bedsMax:[]}]};
  const o1=ok(await k.createOffer(sA,'sej',sej));ok(await k.setPlaces(o1,hM,1n,20n));ok(await k.setPlaces(o1,hD,1n,20n));ok(await k.publishOffer(o1,1n));await settle(21_000);
  const mine=async()=>ok(await k.sellerOffers(sA,0n,50n)).items.find(x=>x.id===o1);
  const pl=async()=>(await mine()).places.map(l=>(l.hotel===hM?'Mecque':'Medine')+':'+l.places).join(' ');
  const lv=async h=>(await mine()).places.find(l=>l.hotel===h).version;
  const regler=async(m,d)=>{ok(await k.setPlaces(o1,hM,await lv(hM),m));ok(await k.setPlaces(o1,hD,await lv(hD),d))};
  let nr=0;const demande=async(p,n=2)=>ok(await C(p).reserve('r'+(++nr),{offer:o1,option:1n,offerVersion:(await mine()).version,beds:[2],
   travelers:Array.from({length:n},(_,i)=>({name:'Voyageur Fictif '+(i+1),gender:i%2?{woman:null}:{man:null}})),couples:0,contact:'+236 70 00 00 01',note:''}));
  const vue=async(p,id)=>{const r=ok(await C(p).myReservation(id));return Object.keys(r.status)[0]+':v'+r.version+':signal='+(r.placeAlertAt.length?'oui':'non')+':verifier='+(r.placesCheckAt.length?'oui':'non')};
  const champs=new Map(comIdl({IDL})._fields);
  const envoi=async(qui,methode,args)=>{const f=champs.get(methode);const appel=await pic.submitCall({canisterId:com,sender:qui,method:methode,arg:IDL.encode(f.argTypes,args)});
   return async()=>IDL.decode(f.retTypes,await pic.awaitCall(appel))[0]};   // envoye maintenant, lu plus tard
  const croise=async(premiere,seconde)=>{await F.holdNext();const fin=await envoi(...premiere);let n=0;
   do{if(++n>50)throw new Error('la premiere ecriture n a jamais atteint le registre');await pic.tick()}while(!(await F.isHolding()));
   const s=await seconde();await F.release();return [code(await fin()),code(s)].join(',')};

  // ----- 1. « Vendu » retenu, l'annulation du pelerin passe d'abord -----
  { await regler(20n,20n);const p=await pelerin(),id=await demande(p);
    test('W-1','« Vendu » en attente du registre, le pelerin annule entre-temps : la vente est refusee (perimee), l annulation tient',await croise([chef,'markSold',[id,1n,0n]],()=>C(p).cancelReservation(id,1n,'essai')),'stale,ok');
    test('W-2','Aucune place retiree, la demande est Annulee, sans signal',[await pl(),await vue(p,id)].join(' | '),'Mecque:20 Medine:20 | cancelled:v2:signal=non:verifier=non') }
  // ----- 2. Ordre inverse : l'annulation du vendeur retenue, « Vendu » passe d'abord -----
  { const p=await pelerin(),id=await demande(p);
    test('W-3','Annulation du vendeur en attente, « Vendu » aboutit entre-temps : l annulation perimee est refusee, la vente tient',await croise([chef,'cancelReservation',[id,1n,'essai']],()=>k.markSold(id,1n,0n)),'stale,ok');
    test('W-4','Les places de la vente restent retirees (2 sur chaque hotel), rien n est rendu',[await pl(),await vue(p,id)].join(' | '),'Mecque:18 Medine:18 | sold:v2:signal=non:verifier=non') }
  // ----- 3. « Vendu » retenu, le deuxieme hotel passe sous l'effectif -----
  { await regler(20n,20n);const p=await pelerin(),id=await demande(p,3);
    test('W-5','« Vendu » de 3 voyageurs en attente, Medine est ramene a 2 entre-temps : Complet',await croise([chef,'markSold',[id,1n,0n]],async()=>k.setPlaces(o1,hD,await lv(hD),2n)),'full,ok');
    const a=ok(await C(p).myReservation(id)).placeAlertAt[0];
    test('W-6','Aucun debit partiel : La Mecque garde ses 20 places ; la demande reste Reservee, meme version, avec un signal date',[await pl(),await vue(p,id)].join(' | '),'Mecque:20 Medine:2 | reserved:v1:signal=oui:verifier=non');
    await settle(5_000);
    test('W-7','Repetition : encore Complet, le signal garde sa premiere date (un seul signal)',[code(await k.markSold(id,1n,0n)),ok(await C(p).myReservation(id)).placeAlertAt[0]===a].join(','),'full,true');
    ok(await C(p).cancelReservation(id,1n,'fin')) }
  // ----- 4. Ordre inverse : la baisse des places retenue, « Vendu » passe d'abord -----
  { await regler(20n,20n);const p=await pelerin(),id=await demande(p,3);const v=await lv(hD);
    test('W-8','Baisse de Medine en attente, « Vendu » de 3 aboutit entre-temps : le reglage perime est refuse',await croise([chef,'setPlaces',[o1,hD,v,2n]],()=>k.markSold(id,1n,0n)),'stale,ok');
    test('W-9','Le compteur est celui de la vente (17), jamais ecrase par le reglage perime',[await pl(),await vue(p,id)].join(' | '),'Mecque:17 Medine:17 | sold:v2:signal=non:verifier=non') }
  // ----- 5. Deux annulations d'une meme vente : une seule restitution -----
  { await regler(20n,20n);const p=await pelerin(),id=await demande(p);ok(await k.markSold(id,1n,0n));
    test('W-10','Temoin : la vente a retire 2 places sur chaque hotel',await pl(),'Mecque:18 Medine:18');
    test('W-11','Annulation du vendeur en attente, celle du pelerin aboutit entre-temps : une seule est acceptee',await croise([chef,'cancelReservation',[id,2n,'vendeur']],()=>C(p).cancelReservation(id,2n,'pelerin')),'stale,ok');
    test('W-12','Les places sont rendues UNE fois (20, pas 22)',[await pl(),await vue(p,id)].join(' | '),'Mecque:20 Medine:20 | cancelled:v3:signal=non:verifier=non');
    test('W-13','Troisieme annulation, apres coup : refusee, compteurs inchanges',[code(await k.cancelReservation(id,3n,'encore')),await pl()].join(' | '),'invalid | Mecque:20 Medine:20') }
  // ----- 6. Deux « Vendu » de la meme demande : un seul debit -----
  { await regler(20n,20n);const p=await pelerin(),id=await demande(p);
    test('W-14','Deux « Vendu » de la meme demande, le premier en attente : un seul reussit',await croise([chef,'markSold',[id,1n,0n]],()=>k.markSold(id,1n,0n)),'stale,ok');
    test('W-15','Un seul debit (18, pas 16)',await pl(),'Mecque:18 Medine:18') }
  // ----- 6b. reserve : la cle et l'offre sont verifiees APRES la derniere attente (compte lu au registre, puis tirage du numero) -----
  { const p=await pelerin();const d={offer:o1,option:1n,offerVersion:(await mine()).version,beds:[2],travelers:[{name:'Voyageur Fictif',gender:{man:null}}],couples:0,contact:'+236 70 00 00 01',note:''};
    const croiseCompte=async(premiere,seconde)=>{await F.holdNextAccount();const fin=await envoi(...premiere);let n=0;
     do{if(++n>50)throw new Error('la premiere demande n a jamais atteint le registre');await pic.tick()}while(!(await F.isHolding()));
     const s=await seconde();await F.release();return [await fin(),s]};
    const [a,b]=await croiseCompte([p,'reserve',['double',d]],()=>C(p).reserve('double',d));
    test('W-18','Deux reserve de meme cle et de meme contenu, le premier en attente du registre : les deux recoivent le MEME numero',[code(a),code(b),a.ok===b.ok].join(','),'ok,ok,true');
    test('W-19','Une seule reservation a ete creee',ok(await C(p).myReservations(0n,50n)).total,1);
    const q=await pelerin();const [c,s]=await croiseCompte([q,'reserve',['retiree',d]],async()=>k.suspendOffer(o1,(await mine()).version));
    test('W-20','reserve en attente du registre, l offre est retiree de la vente entre-temps : la demande est refusee (introuvable)',[code(c),code(s)].join(','),'notFound,ok');
    test('W-21','Aucune reservation n a ete creee pour ce pelerin',ok(await C(q).myReservations(0n,50n)).total,0);
    ok(await k.resumeOffer(o1,(await mine()).version));await settle(21_000) }
  // ----- 7. « Vendu » retenu, l'offre est retiree de la vente entre-temps -----
  { await regler(20n,20n);const p=await pelerin(),id=await demande(p);
    test('W-16','« Vendu » en attente, l offre est suspendue entre-temps : pas de vente',await croise([chef,'markSold',[id,1n,0n]],async()=>k.suspendOffer(o1,(await mine()).version)),'invalid,ok');
    test('W-17','Aucun debit, la demande reste Reservee',[await pl(),await vue(p,id)].join(' | '),'Mecque:20 Medine:20 | reserved:v1:signal=non:verifier=non') }
  // ----- 8. Autorisation individuelle arrivee trop tard (annexes A1 et A2 ; contre-lecture de ChatGPT du 1er janvier, point 3). Les reponses de
  // accountOf et de isAdmin ne portent pas d'echeance : le service compte 60 secondes depuis le DEPART de la verification. Le registre factice
  // retient la reponse, l'horloge avance par pas de 20 secondes (le catalogue continue d'etre relu et reste frais), puis la reponse est relachee. -----
  { const anonyme=C(Principal.anonymous()),A=C(admin);
    const tardif=async(retenue,appel,ms)=>{await F[retenue]();const fin=await envoi(...appel);let n=0;
     do{if(++n>50)throw new Error('l appel n a jamais atteint le registre');await pic.tick()}while(!(await F.isHolding()));
     for(let r=ms;r>0;r-=20_000){await pic.advanceTime(Math.min(r,20_000));for(let i=0;i<6;i++)await pic.tick()}
     const catalogue=code(await anonyme.publicOffer(o1));await F.release();return [await fin(),catalogue]};
    ok(await k.resumeOffer(o1,(await mine()).version));await settle(21_000);   // l'essai 7 a laisse l'offre retiree de la vente
    await regler(20n,20n);const p=await pelerin();const d={offer:o1,option:1n,offerVersion:(await mine()).version,beds:[2],travelers:[{name:'Voyageur Fictif',gender:{man:null}}],couples:0,contact:'+236 70 00 00 01',note:''};
    const [a,ca]=await tardif('holdNextAccount',[p,'reserve',['tard',d]],61_000);
    test('W-22','reserve : le compte a ete lu il y a 61 secondes, le catalogue est encore frais — refuse (registry)',[code(a),ca].join(','),'registry,ok');
    test('W-23','Rien n a ete cree sur ce droit perime',ok(await C(p).myReservations(0n,50n)).total,0);
    const id=ok(await C(p).reserve('tard',d));const [b,cb]=await tardif('holdNextAccount',[p,'reserve',['tard',d]],61_000);const encore=await C(p).reserve('tard',d);
    test('W-24','La meme cle aboutit ensuite ; son REJEU sur un compte lu il y a 61 secondes ne rend pas le numero (registry) ; rejoue a temps, il rend le meme numero, une seule reservation',[code(b),cb,encore.ok===id,ok(await C(p).myReservations(0n,50n)).total].join(','),'registry,ok,true,1');
    const [t,ct]=await tardif('holdNextAccount',[p,'reserve',['temoin',d]],55_000);
    test('W-25','Temoin : une reponse arrivee apres 55 secondes est encore acceptee',[code(t),ct].join(','),'ok,ok');
    const [m,cm]=await tardif('holdNextAccount',[p,'myReservation',[id]],61_000);
    test('W-26','Lecture de sa reservation sur un compte lu il y a 61 secondes : refusee, aucune donnee rendue ; a temps, elle est servie',[code(m),cm,code(await C(p).myReservation(id))].join(','),'registry,ok,ok');
    // Proprietaire : dossier de reclamation et preuve. Aucune ligne du budget des lectures n'est prise par un refus.
    const png=new Uint8Array([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,1,2,3,4]);
    ok(await C(p).setProof(id,1n,'image/png',png));ok(await C(p).openClaim(id,2n,'reclamation fictive'));
    const ev=async()=>ok(await A.status()).events;const e0=await ev();
    const [c1,cc1]=await tardif('holdNextAdmin',[admin,'claimReservation',[id]],61_000);const e1=await ev();
    const [c2,cc2]=await tardif('holdNextAdmin',[admin,'proof',[id]],61_000);const e2=await ev();
    test('W-27','Proprietaire, droit lu il y a 61 secondes : ni le dossier de reclamation ni la preuve ne sont rendus (registry), et aucune ligne de journal n est prise',[code(c1),cc1,code(c2),cc2,e1-e0,e2-e0].join(','),'registry,ok,registry,ok,0,0');
    test('W-28','A temps, le proprietaire lit le dossier et la preuve, chaque lecture tracee',[code(await A.claimReservation(id)),code(await A.proof(id)),await ev()-e0].join(','),'ok,ok,2');
    const [h,ch]=await tardif('holdNextAdmin',[admin,'setHajjApproval',[1n,0n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231}]],61_000);
    test('W-29','Agrement Hajj sur un droit du proprietaire lu il y a 61 secondes : refuse, rien n est ecrit (la version 0 est encore celle attendue ensuite)',[code(h),ch,code(await A.setHajjApproval(1n,0n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231}))].join(','),'registry,ok,ok');
    {const [hw,chw]=await tardif('holdNextAdmin',[admin,'setHajjApproved',[1n,1n,false]],61_000);
     test('W-29b','Retrait d agrement Hajj sur un droit du proprietaire lu il y a 61 secondes : refuse, rien n est ecrit (agrement toujours en cours, version 1)',[code(hw),chw,(s=>s.version+'/'+s.approval.length)(ok(await A.sellerHajjApproval(1n)))].join(','),'registry,ok,1/1')}
    // Prestataire : son droit repose sur accountOf, sans echeance.
    ok(await A.setProvider(1n,0n,'Prestataire Factice',[{visa:null}],true));const sP={provider:1n},f={status:[],offer:[]};
    const [s1,cs1]=await tardif('holdNextAccount',[chef,'sellerReservations',[sP,f,0n,10n]],61_000);
    test('W-30','Prestataire, compte lu il y a 61 secondes : la liste de ses demandes n est pas rendue (registry) ; a temps, elle l est',[code(s1),cs1,code(await k.sellerReservations(sP,f,0n,10n))].join(','),'registry,ok,ok') }
  // ----- 9. hello() : meme regle (contre-lecture de ChatGPT du 1er janvier, 06 h 45 UTC, point 3). Une reponse du registre arrivee 60 secondes
  // ou plus apres le depart n'est ni retenue ni rendue ; une reponse lente ne remplace jamais une reconnaissance plus recente du meme appelant. -----
  { const anonyme=C(Principal.anonymous());const S=1_000_000_000n;
    const pas=async ms=>{for(let r=ms;r>0;r-=20_000){await pic.advanceTime(Math.min(r,20_000));for(let i=0;i<6;i++)await pic.tick()}};
    const retenu=async p=>{await F.holdNextAccount();const fin=await envoi(p,'hello',[]);let n=0;
     do{if(++n>50)throw new Error('hello n a jamais atteint le registre');await pic.tick()}while(!(await F.isHolding()));return fin};
    const p1=await pelerin();const f1=await retenu(p1);await pas(61_000);const c1=code(await anonyme.publicOffer(o1));await F.release();
    test('W-31','hello : le registre repond 61 secondes apres le depart, le catalogue est encore frais — refuse (registry), pas de reponse deja echue',[code(await f1()),c1].join(','),'registry,ok');
    const p2=await pelerin();const f2=await retenu(p2);await pas(55_000);await F.release();const t2=await f2();const m2=await C(p2).hello();await pas(6_000);const n2=await C(p2).hello();
    test('W-32','Temoin : a 55 secondes la reponse est acceptee et retenue (echeance : 60 secondes apres le DEPART). Relue aussitot, a 5 secondes de l echeance, le registre est redemande : nouvelle echeance, 55 secondes plus tard ; 6 secondes apres, elle est rendue inchangee',
     [code(t2),m2.ok.validUntil-t2.ok.validUntil>=55n*S&&m2.ok.validUntil-t2.ok.validUntil<56n*S,n2.ok.validUntil===m2.ok.validUntil].join(','),'ok,true,true');
    const p3=await pelerin();const f3=await retenu(p3);await pas(40_000);const b3=await C(p3).hello();await pas(21_000);const c3=code(await anonyme.publicOffer(o1));await F.release();const a3=await f3();const r3=await C(p3).hello();
    test('W-33','Retour tardif (61 s) apres une reconnaissance plus recente du meme appelant : refuse (registry), et la reconnaissance recente n est pas ecrasee (meme echeance relue)',[code(a3),c3,code(b3),r3.ok.validUntil===b3.ok.validUntil].join(','),'registry,ok,ok,true');
    const p4=await pelerin();const f4=await retenu(p4);await pas(20_000);const b4=await C(p4).hello();await F.release();const a4=await f4();const r4=await C(p4).hello();
    test('W-34','Retour a temps (20 s) mais parti AVANT une reponse deja traitee du meme appelant : il est ecarte (registry) ; la reconnaissance plus recente reste en place',[code(a4),r4.ok.validUntil===b4.ok.validUntil].join(','),'registry,true');
    // Reponses DIFFERENTES (demande de ChatGPT, 08 h 45 UTC) : le registre retire le compte pendant qu'une reponse favorable, plus ancienne, attend.
    const p5=await pelerin();const f5=await retenu(p5);await pas(5_000);await F.setNoAccount(p5,true);const b5=await C(p5).hello();await F.release();const a5=await f5();const r5=await C(p5).hello();
    test('W-35','Le registre ne reconnait plus l appelant (reponse recente : aucun compte) ; la reponse favorable partie avant revient ensuite, dans les 60 secondes : ecartee (registry), elle ne retablit rien',
     [code(b5),b5.ok.account.length,code(a5),r5.ok.account.length].join(','),'ok,0,registry,0');
    const p6=await pelerin();await F.setNoAccount(p6,true);const f6=await retenu(p6);await pas(5_000);await F.setNoAccount(p6,false);const b6=await C(p6).hello();await F.release();const a6=await f6();const r6=await C(p6).hello();
    test('W-36','Ordre inverse : la reponse ancienne dit « aucun compte », la recente reconnait l appelant : l ancienne est ecartee, la reconnaissance recente tient (meme echeance relue)',
     [code(b6),b6.ok.account.length,code(a6),r6.ok.account.length,r6.ok.validUntil===b6.ok.validUntil].join(','),'ok,1,registry,1,true');
    const p7=await pelerin();const b7=await C(p7).hello();await pas(61_000);await F.setNoAccount(p7,true);const c7=await C(p7).hello();await F.setNoAccount(p7,false);
    test('W-37','Sans croisement : reconnu, puis le compte est retire ; a l echeance la nouvelle reponse (aucun compte) est rendue et rien n est garde',[b7.ok.account.length,code(c7),c7.ok.account.length].join(','),'1,ok,0');
    const p8=await pelerin();const g1=await retenu(p8);const h8=await C(p8).hello();await F.release();const a8=await g1();const again=await C(p8).hello();
    test('W-38','Le suivi des appels en vol ne garde rien : apres deux appels croises du meme appelant, un nouvel appel est servi normalement',[code(h8),code(a8),code(again)].join(','),'ok,registry,ok');
    // ----- Renouvellement anticipe de hello() (anomalie n° 1 de l'essai sur telephone, ticket n° 19) -----
    // Une reconnaissance vaut 60 secondes depuis le depart de la question au registre. Dans ses 20 dernieres secondes, hello() REDEMANDE le registre :
    // l'ecran peut ainsi renouveler avant l'echeance. Rien n'est jamais prolonge sans une nouvelle reponse du registre.
    const entre=(x,a,b)=>x>=BigInt(a)*S&&x<BigInt(b)*S;
    const p9=await pelerin();const b9=await C(p9).hello();await pas(30_000);const m9=await C(p9).hello();
    test('W-41','Reconnu ; 30 secondes plus tard (30 restantes) : la reconnaissance en place est rendue, meme echeance — le registre n est pas redemande avant la fenetre',[code(m9),m9.ok.validUntil===b9.ok.validUntil].join(','),'ok,true');
    await pas(15_000);const r9=await C(p9).hello();await pas(16_000);const s9=await C(p9).hello();
    test('W-42','45 secondes apres (15 restantes) : le registre est redemande, nouvelle echeance 60 secondes apres CE depart (45 de plus) ; passe l ancienne echeance, la reconnaissance renouvelee tient, inchangee',
     [code(r9),entre(r9.ok.validUntil-b9.ok.validUntil,45,46),r9.ok.account.length,s9.ok?.validUntil===r9.ok.validUntil].join(','),'ok,true,1,true');
    const p10=await pelerin();const b10=await C(p10).hello();await pas(45_000);await F.setNoAccount(p10,true);const r10=await C(p10).hello();await F.setNoAccount(p10,false);await F.holdNextAccount();const f10=await envoi(p10,'hello',[]);let n10=0;
    do{if(++n10>50)break;await pic.tick()}while(!(await F.isHolding()));const h10=await F.isHolding();await F.release();const a10=await f10();
    test('W-43','Retrait vu des le renouvellement : dans la fenetre, le registre ne reconnait plus l appelant ; la reponse le dit et la reconnaissance en place est retiree AUSSITOT, avant son echeance (l appel suivant doit redemander le registre)',
     [b10.ok.account.length,code(r10),r10.ok.account.length,h10,code(a10)].join(','),'1,ok,0,true,ok');
    const p11=await pelerin();const b11=await C(p11).hello();await pas(45_000);const f11=await retenu(p11);await pas(5_000);const c11=await C(p11).hello();await F.release();const a11=await f11();
    test('W-44','Renouvellement double par un autre, parti plus tard et revenu plus tot : le premier est ecarte et rend la reconnaissance en place, celle du second (jamais une reponse plus ancienne)',
     [code(c11),entre(c11.ok.validUntil-b11.ok.validUntil,50,51),code(a11),a11.ok?.validUntil===c11.ok.validUntil].join(','),'ok,true,ok,true');
    const p12=await pelerin();await C(p12).hello();await pas(45_000);const f12=await retenu(p12);await pas(61_000);await F.release();const a12=await f12();
    test('W-45','Renouvellement dont la reponse arrive 61 secondes apres son depart : la reconnaissance en place est echue entre-temps, rien n est rendu ni retenu (registry)',code(a12),'registry');
    const p13=await pelerin();const b13=await C(p13).hello();await pas(45_000);await pic.stopCanister({canisterId:reg,sender:owner});const c13=await C(p13).hello();await pas(16_000);const d13=await C(p13).hello();
    await pic.startCanister({canisterId:reg,sender:owner});await pas(20_000);const e13=await C(p13).hello();
    test('W-46','Registre en panne pendant la fenetre : le renouvellement n aboutit pas, la reconnaissance en place est rendue avec son echeance d ORIGINE (rien n est prolonge) ; passe cette echeance : registry ; registre revenu : reconnu de nouveau',
     [code(c13),c13.ok?.validUntil===b13.ok.validUntil,code(d13),code(e13),e13.ok?.account.length].join(','),'ok,true,registry,ok,1');
    // Le menage des reconnaissances echues suit la relecture du registre (toutes les 20 secondes). Pour que la reconnaissance echue soit ENCORE en table
    // quand le renouvellement echoue, l'essai se cale sur ce rythme, au pas de 5 secondes : premiere reconnaissance 12,5 secondes apres une relecture ; les
    // relectures suivantes tombent alors 10, 30, 50 et 70 secondes apres elle. Elle echoit a 60 secondes et l'echec arrive a 65 : entre deux relectures.
    const depuis=async()=>{const a=await anonyme.hello();return Number((BigInt(Math.round(await pic.getTime()))*1_000_000n-(a.ok.validUntil-60n*S))/1_000_000n)%20_000};
    for(let i=0;i<40;i++){const d=await depuis();if(d>=11_000&&d<=14_000)break;await pic.advanceTime(2_500);for(let j=0;j<4;j++)await pic.tick()}const cale=await depuis();
    const fin=async ms=>{for(let r=ms;r>0;r-=5_000){await pic.advanceTime(Math.min(r,5_000));for(let i=0;i<4;i++)await pic.tick()}};   // pas de 5 secondes : les relectures tombent a leur heure
    const p14=await pelerin();await C(p14).hello();await fin(45_000);const f14=await retenu(p14);await fin(20_000);await pic.stopCanister({canisterId:reg,sender:owner});const a14=await f14();
    await pic.startCanister({canisterId:reg,sender:owner});await F.release();await pas(20_000);
    test('W-47','Renouvellement parti dans la fenetre, qui echoue 20 secondes plus tard (registre en panne), apres l echeance de la reconnaissance en place : elle n est PAS rendue (registry)',[cale>=11_000&&cale<=14_000,code(a14)].join(','),'true,registry') }
  // ----- Accord du registre pour un vendeur, deja echu a l'arrivee (demande de ChatGPT) : « verification indisponible » (registry), pas « interdit » -----
  { await regler(20n,20n);const p=await pelerin(),id=await demande(p);const avant=await pl();
    await F.setValidFor(0n);const z=code(await k.markSold(id,1n,0n));await F.setValidFor(-5_000_000_000n);const neg=code(await k.markSold(id,1n,0n)),lec=code(await k.sellerReservations({agency:1n},{status:[],offer:[]},0n,10n));await F.setValidFor(60_000_000_000n);
    test('W-39','Accord favorable dont l echeance est l instant meme de la decision, puis depassee de 5 secondes : « Vendu » et la lecture du vendeur rendent registry ; rien n est vendu, places et version intactes',
     [z,neg,lec,await pl()===avant,await vue(p,id)].join(','),'registry,registry,registry,true,reserved:v1:signal=non:verifier=non');
    await F.setState({suspended:null});const ref=code(await k.markSold(id,1n,0n));await F.setState({active:null});
    test('W-40','Un vrai refus garde son motif (agence suspendue : suspended) ; accord encore valide : la vente aboutit',[ref,code(await k.markSold(id,1n,0n))].join(','),'suspended,ok') }
  console.log(`\nTOTAL ${pass+fail} — reussis ${pass}, echecs ${fail}`);process.exitCode=fail?1:0;
 }finally{if(pic)await pic.tearDown();await server.stop();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
