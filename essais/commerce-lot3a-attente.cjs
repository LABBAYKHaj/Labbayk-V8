'use strict';
// Service Commerce, LOT 3a : ce qui se croise PENDANT l'attente du registre, et les echeances des accords. Commerce reel, REGISTRE FACTICE
// (essais/registre-factice/RegistreFactice.mo, compile ici, jamais livre) : il retient la reponse d'une operation, impose l'echeance d'un accord,
// refuse une operation. Contre-essais demandes par ChatGPT (demande n° 44). Identites et donnees fictives.
// node essais/commerce-lot3a-attente.cjs [--wasm=chemin]
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const comW=process.argv.find(x=>x.startsWith('--wasm='))?.slice(7)||path.join(B,'Commerce/build/Commerce.wasm');
const comIdl=require(path.join(B,'Commerce/build/Commerce.idl.cjs')).idlFactory;
const facIdl=({IDL})=>{const OP=IDL.Variant(Object.fromEntries(['createDraft','editOffer','publishOffer','suspendOffer','resumeOffer','readOffers','safetyRead','manageTeam','readRequests','decideRequest','cancelRequest','readFiles','verifyDoc','manageTasks'].map(n=>[n,IDL.Null])));return IDL.Service({holdNext:IDL.Func([],[],[]),holdNextAccount:IDL.Func([],[],[]),holdNextAdmin:IDL.Func([],[],[]),setState:IDL.Func([IDL.Variant({active:IDL.Null,closed:IDL.Null,expired:IDL.Null,pending:IDL.Null,suspended:IDL.Null})],[],[]),release:IDL.Func([],[],[]),isHolding:IDL.Func([],[IDL.Bool],['query']),setAccount:IDL.Func([IDL.Principal,IDL.Nat],[],[]),setNoAccount:IDL.Func([IDL.Principal,IDL.Bool],[],[]),setValidFor:IDL.Func([IDL.Int],[],[]),setOpUntil:IDL.Func([IDL.Opt(IDL.Tuple(OP,IDL.Int))],[],[]),holdOp:IDL.Func([OP],[],[]),denyOp:IDL.Func([IDL.Opt(OP)],[],[])})};
const P=n=>{const b=new Uint8Array(32);b[0]=n;b[3]=6;return Principal.selfAuthenticating(b)};
const admin=P(2),owner=P(1),chef=P(10),t0=Date.parse('2027-01-01T00:00:00Z');
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?v+'n':v);
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];const blk=x=>x.length?Object.keys(x[0])[0]:'permis';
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

  const pay=(amount)=>({amountXaf:amount,paidOn:20270105,method:{cash:null},note:''});
  const vendu=async(n=2)=>{const p=await pelerin(),id=await demande(p,n);ok(await k.markSold(id,1n,0n));return [p,id]};
  const ns=async()=>BigInt(await pic.getTime())*1_000_000n;
  const attendre=async()=>{let n=0;do{if(++n>50)throw new Error('la lecture n a jamais atteint le registre');await pic.tick()}while(!(await F.isHolding()))};
  const [p1,r1]=await vendu();ok(await k.setDocState(r1,0n,0n,0n,{received:null},'').then(x=>x.err&&x.err.notFound!==undefined?{ok:0n}:x));

  // ----- 1. Dossier du vendeur : cinq accords du registre, juges au meme instant apres la derniere attente -----
  { const f=ok(await k.sellerFile(r1));
    test('W3-1','Temoin : tous les accords valides, le dossier est rendu avec le champ des pieces',[f.docs.length,blk(f.allowed.addPayment)].join(','),'1,permis');
    await F.denyOp([{readFiles:null}]);const g=ok(await k.sellerFile(r1));await F.denyOp([]);
    test('W3-2','Refus normal du droit de lire les dossiers : le dossier est rendu SANS le champ des pieces',g.docs.length,0) }
  { // L'accord readFiles echoit 5 s apres ; la reponse readRequests est retenue ; 10 s passent ; elle arrive, encore valide.
    await F.setOpUntil([[{readFiles:null},await ns()+5_000_000_000n]]);await F.holdOp({readRequests:null});
    const fin=await envoi(chef,'sellerFile',[r1]);await attendre();await pic.advanceTime(10_000);await pic.tick();await F.release();const r=await fin();
    test('W3-3','Accord de lire les dossiers ECHU pendant l attente de la derniere reponse, encore valide : droits inverifiables (registry), aucun dossier, aucune piece',code(r)+','+('ok' in r),'registry,false');
    await F.setOpUntil([[{decideRequest:null},await ns()+5_000_000_000n]]);await F.holdOp({readRequests:null});
    const fin2=await envoi(chef,'sellerFile',[r1]);await attendre();await pic.advanceTime(10_000);await pic.tick();await F.release();
    test('W3-4','De meme pour un autre des cinq accords (noter un versement) : registry, pas un dossier aux droits reduits',code(await fin2()),'registry');
    await F.setOpUntil([]);
    test('W3-5','Accords de nouveau valides : le dossier est rendu',code(await k.sellerFile(r1)),'ok') }
  { // Au plus pres de l'echeance. L'heure du banc est posee exactement a T juste avant de relacher la derniere reponse ; le jugement a lieu
    // quelques tours plus tard, donc a T plus quelques nanosecondes (PocketIC avance d'une nanoseconde par tour). Echeance T : deja atteinte, refus.
    // Echeance T + 1 ms : pas encore atteinte, accepte. L'egalite a la nanoseconde pres n'est pas reglable d'ici : elle est lue dans le code (« > » strict).
    const res=[];for(const plus of [0n,1_000_000n]){const T=Math.floor(await pic.getTime())+5_000;
     await F.setOpUntil([[{readFiles:null},BigInt(T)*1_000_000n+plus]]);await F.holdOp({readRequests:null});const fin=await envoi(chef,'sellerFile',[r1]);await attendre();
     await pic.setTime(T);await F.release();res.push(code(await fin()));await F.setOpUntil([])}
    test('W3-6','Echeance atteinte depuis quelques nanosecondes au moment du jugement : refuse (registry) ; echeance une milliseconde plus tard : accepte',res.join(','),'registry,ok') }

  // ----- 2. Ecritures croisees -----
  { const [p,id]=await vendu();
    test('W3-7','Versement en attente du registre, le pelerin annule la vente entre-temps : le versement est refuse (notSold), rien n est note',[await croise([chef,'addPayment',[id,'v',0n,pay(1000n)]],async()=>C(p).cancelReservation(id,2n,'essai')),ok(await k.sellerFile(id)).ledger.payments.length].join(' | '),'notSold,ok | 0') }
  { const [p,id]=await vendu();const room=ok(await k.createRoom(o1,'c'+id,{hotel:hM,name:'Chambre '+id,beds:2}));
    const occ=async()=>ok(await k.offerRooms(o1,hM,0n,50n)).items.find(x=>x.id===room).occupants.length;
    test('W3-8','Affectation d un lit en attente du registre, la vente est annulee entre-temps : refus (notSold), la chambre reste vide',[await croise([chef,'assignBed',[room,1n,id,0n,0n,1]],async()=>C(p).cancelReservation(id,2n,'essai')),await occ()].join(' | '),'notSold,ok | 0') }
  { const [p,id]=await vendu();const a=ok(await k.addPayment(id,'a',0n,pay(1000n)));
    test('W3-9','Deux contre-ecritures du meme versement, la premiere en attente : une seule est inscrite',[await croise([chef,'reversePayment',[id,a,1n,'premiere']],async()=>k.reversePayment(id,a,1n,'seconde')),ok(await k.sellerFile(id)).ledger.payments[0].reverseReason[0]].join(' | '),'stale,ok | seconde') }
  { const [p,id]=await vendu();
    test('W3-10','Deux versements du meme reste du, le premier en attente : un seul passe',[await croise([chef,'addPayment',[id,'x',0n,pay(1_000_000n)]],async()=>k.addPayment(id,'y',0n,pay(1_000_000n))),ok(await k.sellerFile(id)).ledger.paidXaf].join(' | '),'stale,ok | 1000000') }
  console.log(`\nTOTAL ${pass+fail} — reussis ${pass}, echecs ${fail}`);process.exitCode=fail?1:0;
 }finally{if(pic)await pic.tearDown();await server.stop();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
