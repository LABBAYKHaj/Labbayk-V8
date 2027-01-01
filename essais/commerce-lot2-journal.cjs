'use strict';
// Service Commerce, LOT 2 : journal plein (decision du proprietaire du 31 decembre 2026, 23 h 57). Une action qui exige une trace est REFUSEE
// si la trace ne peut pas etre ecrite. Le journal a quatre budgets separes : evenements ordinaires, actes du proprietaire, moyens de paiement (lot 1, S2),
// et LECTURES du proprietaire (lot 2, constat R8). Le service est compile ici avec 150 evenements ordinaires (au lieu de 20 000), 6 actes du proprietaire
// (au lieu de 5 000) et 5 lectures (au lieu de 20 000). La copie recoit aussi un lecteur d'essai de l'auteur des ventes et des annulations (constat R2).
// DEUX canisters reels sous PocketIC : le registre R4 et Commerce. Identites, agences, hotels et offres fictifs.
// node essais/commerce-lot2-journal.cjs
const path=require('node:path');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const fsJ=require('node:fs'),osJ=require('node:os'),cpJ=require('node:child_process');
// --src=chemin : rejouer sur une autre source du service (copie fautive de commerce-lot2-fautif.cjs).
const srcJ=fsJ.readFileSync(process.argv.find(x=>x.startsWith('--src='))?.slice(6)||path.join(B,'Commerce/src/Commerce.mo'),'utf8');const SUBJ=[['transient let MAX_EVENTS : Nat = 20_000;','transient let MAX_EVENTS : Nat = 150;'],['transient let MAX_SENSITIVE : Nat = 5_000;','transient let MAX_SENSITIVE : Nat = 6;'],['transient let MAX_READS : Nat = 20_000;','transient let MAX_READS : Nat = 5;'],
 // Lecteur d'ESSAI, ajoute a la copie compilee ici seulement : il rend l'auteur de la vente et de l'annulation, que le contrat ne rend jamais.
 // Le service du depot n'a pas cette methode ; la copie ne differe de lui que par ces remplacements.
 ['msg : {#reserve : Any;','msg : {#essaiActes : Any; #essaiOrdinaire : Any; #reserve : Any;'],
 ['  // ----- Verification publique d\'un numero : rien de personnel -----','  public query func essaiActes(id : Nat) : async ?Acts { Map.get(acts, Nat.compare, id) };\n  public query func essaiOrdinaire() : async Nat { ordinaryEvents };\n  // ----- Verification publique d\'un numero : rien de personnel -----']];
for(const [x] of SUBJ)if(srcJ.split(x).length!==2)throw new Error('constante du journal introuvable : '+x);
const tmpJ=fsJ.mkdtempSync(path.join(osJ.tmpdir(),'commerce-journal-'));fsJ.writeFileSync(path.join(tmpJ,'Commerce.mo'),SUBJ.reduce((v,[x,y])=>v.replace(x,y),srcJ));
cpJ.execFileSync(process.execPath,[path.join(B,'build.cjs'),'Commerce',path.join(tmpJ,'Commerce.mo'),tmpJ],{encoding:'utf8'});
const regW=path.join(B,'Entreprise/build/Entreprise.wasm'),comW=path.join(tmpJ,'Commerce.wasm');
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
  const lecteur=pic.createActor({canisterId:com,idlFactory:({IDL})=>IDL.Service({essaiOrdinaire:IDL.Func([],[IDL.Nat],['query']),essaiActes:IDL.Func([IDL.Nat],[IDL.Opt(IDL.Record({soldBy:IDL.Opt(IDL.Principal),cancelledBy:IDL.Opt(IDL.Principal)}))],['query'])})});
  const actes=id=>lecteur.essaiActes(id);
  const cle=(a,champ)=>a.length&&a[0][champ].length?a[0][champ][0].toText():'aucune';   // cle gardee, en texte, ou « aucune »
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


  const r1=ok(await C(p1.key).reserve('k1',dem(1)));ok(await C(p1.key).setProof(r1,1n,'image/jpeg',jpg));ok(await C(p1.key).openClaim(r1,2n,'Reclamation fictive'));
  const ev=async()=>ok(await C(admin).status()).events,omis=async()=>ok(await C(admin).status()).unlogged;
  const reglage=async(valeur)=>{const x=(await C(admin).settings()).find(y=>y.key==='travelers.max');return C(admin).setSetting('travelers.max',x.version,valeur)};
  test('J-1','Journal non plein : le proprietaire lit le dossier et la preuve, chaque lecture laisse une trace',[code(await C(admin).claimReservation(r1)),code(await C(admin).proof(r1))].join(','),'ok,ok');
  {const e0=await ev();const L=await C(admin).claims(0n,10n);
   test('J-1b','Journal non plein : la liste des reclamations est servie au proprietaire, avec une trace',[code(L),L.ok&&L.ok.total,await ev()-e0].join(','),'ok,1,1')}
  // Piece absente (constat R8) : une reclamation sans preuve. Le proprietaire recoit « introuvable » et aucune ligne du budget des lectures n'est prise.
  const r3=ok(await C(p3.key).reserve('k3',dem(1)));ok(await C(p3.key).openClaim(r3,1n,'Reclamation fictive sans piece'));
  {const e0=await ev(),u0=await omis();const r=[];for(let i=0;i<8;i++)r.push(code(await C(admin).proof(r3)));
   test('J-15','Preuve absente : huit demandes du proprietaire, toutes « introuvable », aucune ligne prise (le budget des lectures de cette copie n en a que 5), aucun refus compte',[[...new Set(r)].join('+'),await ev()-e0,await omis()-u0].join(','),'notFound,0,0')}
  // ----- Decision du proprietaire du 1er janvier, 09 h 15 (R2) : « Vendu » exige sa trace ; sinon refus, rien ne change. -----
  // Demandes creees tant que le journal a de la place : r0 est vendue tout de suite (son auteur servira a J-11b), rA (avec hotels) et rV, rV2 (visa, sans hotel) attendent.
  const r0=ok(await C(p2.key).reserve('k0',dem(1)));ok(await C(salesA.key).markSold(r0,1n,0n));
  const demV=async()=>({offer:visa,option:1n,offerVersion:await ov(visa),beds:[],travelers:trav(1),couples:0,contact:'+236 70 00 00 09',note:''});
  const rA=ok(await C(p2.key).reserve('kA',dem(1))),rV=ok(await C(p3.key).reserve('kV',await demV())),rV2=ok(await C(p3.key).reserve('kV2',await demV()));
  let v=(await mine(chiefA.key,sA,o1)).places.find(l=>l.hotel===hM).version,n=0;
  while(await lecteur.essaiOrdinaire()<149n&&n<400){ok(await C(salesA.key).setPlaces(o1,hM,v,9n));v++;n++}   // 9 : le chiffre laisse par la vente de r0
  {const e0=await ev(),u0=await omis(),p0=await pl();const h=code(await C(salesA.key).markSold(rA,1n,0n));const X=await res(p2.key,rA);
   test('J-16','UNE ligne libre au journal ordinaire : « Vendu » avec hotels (il faut deux lignes) est REFUSE ; demande, places, version, auteur inchanges ; aucune ligne partielle ; un refus compte',
    [await lecteur.essaiOrdinaire(),h,st(X)+':v'+X.version,await pl()===p0,await ev()-e0,await omis()-u0,(await actes(rA)).length].join(','),'149,unavailable,reserved:v1,true,0,1,0');
   const e1=await ev();const w=code(await C(salesA.key).markSold(rV,1n,0n));
   test('J-17','Une ligne libre : « Vendu » sans hotel (une seule ligne) aboutit et prend la derniere place',[w,await ev()-e1,await lecteur.essaiOrdinaire(),st(await res(p3.key,rV))].join(','),'ok,1,150,sold');
   const e2=await ev(),u2=await omis();const w2=code(await C(salesA.key).markSold(rV2,1n,0n)),h2=code(await C(salesA.key).markSold(rA,1n,0n));
   test('J-18','ZERO ligne libre : « Vendu » refuse avec et sans hotel ; rien n est ecrit ; deux refus comptes',[w2,h2,st(await res(p3.key,rV2)),st(await res(p2.key,rA)),await pl()===p0,await ev()-e2,await omis()-u2].join(','),'unavailable,unavailable,reserved,reserved,true,0,2');
   const a=code(await C(p3.key).cancelReservation(rV2,1n,'Essai'));
   test('J-19','L annulation, elle, passe toujours journal plein (retrait) ; l omission est comptee',[a,st(await res(p3.key,rV2)),await ev()-e2,await omis()-u2].join(','),'ok,cancelled,0,3')}
  while(ok(await C(admin).status()).unlogged===0n&&n<400){ok(await C(salesA.key).setPlaces(o1,hM,v,10n));v++;n++}
  const sOrd=ok(await C(admin).status());
  test('J-2','Le quota ordinaire est plein : des evenements ordinaires ne sont plus consignes, et le proprietaire le voit',[n<400,sOrd.unlogged>0n].join(','),'true,true');
  {const L=await C(admin).claims(0n,10n);
   test('J-2b','Budgets separes : quota ordinaire plein, la lecture du proprietaire est encore servie ET tracee (budget des lectures)',[code(L),await ev()-sOrd.events].join(','),'ok,1')}
  // ----- Constat R2, partie interne : l'auteur de la vente et de l'annulation est garde avec la reservation, meme journal ordinaire plein -----
  {const r2=ok(await C(p2.key).reserve('k2',dem(1))),e0=await ev();
   const vente=code(await C(salesA.key).markSold(r2,1n,0n));const a1=await actes(r0);
   test('J-11','Journal ordinaire plein : une nouvelle vente est refusee ; pour la vente faite avant (r0), la cle du vendeur qui a vendu est gardee avec la reservation',[vente,await ev()-e0,(await actes(r2)).length,cle(a1,'soldBy')===salesA.key.toText(),cle(a1,'cancelledBy')].join(','),'unavailable,0,0,true,aucune');
   const annul=code(await C(chiefA.key).cancelReservation(r0,2n,'Essai'));const a2=await actes(r0);
   test('J-12','L annulation par un autre membre de l agence : sa cle est gardee, celle de la vente n est pas effacee',[annul,await ev()-e0,cle(a2,'soldBy')===salesA.key.toText(),cle(a2,'cancelledBy')===chiefA.key.toText()].join(','),'ok,0,true,true');
   const r4=ok(await C(p2.key).reserve('k4',dem(1)));ok(await C(p2.key).cancelReservation(r4,1n,'Essai'));const a4=await actes(r4);
   test('J-12b','Annulation d une simple demande par le pelerin : sa cle est gardee, aucune vente n est notee',[cle(a4,'soldBy'),cle(a4,'cancelledBy')===p2.key.toText()].join(','),'aucune,true');
   await pic.upgradeCanister({canisterId:com,sender:owner,wasm:comW,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});await settle(21_000);
   const a3=await actes(r0);
   test('J-13','Ces deux cles sont conservees apres une mise a jour du service',[cle(a3,'soldBy')===salesA.key.toText(),cle(a3,'cancelledBy')===chiefA.key.toText()].join(','),'true,true');
   test('J-13b','Aucune methode du contrat ne rend ces cles : la reservation lue par le pelerin et par le vendeur ne les contient pas',[J(ok(await C(p2.key).myReservation(r0))).includes(salesA.key.toText()),J(ok(await C(salesA.key).sellerReservations(sA,{status:[],offer:[]},0n,50n))).includes(chiefA.key.toText())].join(','),'false,false');
   // Independamment du decodeur : le Candid GENERE par le compilateur pour la copie d'essai ne differe du contrat gele que par le lecteur d'essai.
   // Le service du depot (la copie sans ces remplacements) n'expose donc ni le lecteur ni les champs internes.
   const lignes=f=>fsJ.readFileSync(f,'utf8').split('\n').map(x=>x.trim()).filter(Boolean);
   const gele=lignes(path.join(B,'../contrat/Commerce-lot3a.did')),reste=gele.slice();
   const enPlus=lignes(path.join(tmpJ,'Commerce.did')).filter(l=>{const i=reste.indexOf(l);if(i<0)return true;reste.splice(i,1);return false}).sort();
   test('J-13c','Candid genere de la copie d essai : en plus du contrat gele, seulement le lecteur d essai et son type ; rien en moins ; le contrat gele ne nomme ni le lecteur ni les champs internes',[enPlus.join(' '),reste.length,/\b(essaiActes|essaiOrdinaire|soldBy|cancelledBy|Acts)\b/.test(gele.join('\n'))].join(' | '),'cancelledBy: opt principal; essaiActes: (id: nat) -> (opt Acts) query; essaiOrdinaire: () -> (nat) query; record { soldBy: opt principal; type Acts = }; | 0 | false')}
  // Le budget des lectures (5 dans cette copie) : 3 lectures en J-1 et J-1b, 1 en J-2b, encore 1 pour le remplir.
  test('J-2c','La derniere place du budget des lectures est prise par une lecture tracee',code(await C(admin).claimReservation(r1)),'ok');
  const s1=ok(await C(admin).status());
  test('J-3','Budget des lectures plein : la lecture d un dossier de reclamation par le proprietaire est REFUSEE, pas servie sans trace',code(await C(admin).claimReservation(r1)),'unavailable');
  test('J-4','Budget des lectures plein : la lecture de la preuve par le proprietaire est refusee aussi',code(await C(admin).proof(r1)),'unavailable');
  test('J-4b','Budget des lectures plein : la LISTE des reclamations est refusee aussi au proprietaire, elle n est pas servie sans trace',code(await C(admin).claims(0n,10n)),'unavailable');
  test('J-5','Le pelerin et le vendeur, qui n ont pas besoin de trace pour leur propre dossier, lisent toujours',[code(await C(p1.key).proof(r1)),code(await C(salesA.key).proof(r1)),code(await C(p1.key).myReservation(r1))].join(','),'ok,ok,ok');
  test('J-6','Aucune trace de lecture n a ete ajoutee apres le refus : le journal n a pas grandi',await ev(),s1.events);
  test('J-7','Alerte du proprietaire sans place libre au journal : chacun des trois refus est compte dans « unlogged » de status',await omis()-s1.unlogged,3);
  // ----- Sens 1 : lire ne prive pas le proprietaire de ses actes -----
  {const e0=await ev();const r=await reglage(9n);
   test('J-9','Budget des lectures plein : le proprietaire change encore un reglage, avec sa trace (budget de l administration intact)',[code(r),await ev()-e0].join(','),'ok,1')}
  // Le budget de l'administration (6 dans cette copie) : 1 pris en J-9, encore 5 pour le remplir.
  {const r=[];for(let i=0;i<5;i++)r.push(code(await reglage(BigInt(10+i))));const e0=await ev();
   test('J-10','Le budget de l administration se remplit a son tour : le reglage suivant est refuse, rien n est ecrit',[r.join('+'),code(await reglage(20n)),await ev()-e0,(await C(admin).settings()).find(y=>y.key==='travelers.max').value].join(','),'ok+ok+ok+ok+ok,unavailable,0,14')}
  {const o=await mine(chiefA.key,sA,o1),u0=await omis();const r=await C(admin).blockOffer(o1,o.version,'Essai de surete');
   test('J-10b','Retrait de surete : tous les budgets du proprietaire pleins, il bloque encore une offre ; l omission est comptee',[code(r),(await mine(chiefA.key,sA,o1)).status&&Object.keys((await mine(chiefA.key,sA,o1)).status)[0],await omis()-u0>0n].join(','),'ok,blocked,true')}
  {const e1=await ev();const r=await C(chiefA.key).setPaymentInfo(sA,1n,'PAIEMENT-FICTIF-70000002');
   test('J-8','Budget des paiements independant : quota ordinaire, budget de l administration et budget des lectures pleins, l agence change encore ses moyens de paiement, avec sa trace',[code(r),await ev()-e1].join(','),'ok,1')}
  // ----- Sens 2, sur un service neuf : les actes du proprietaire ne le privent pas de lire -----
  {const pic2=await PocketIc.create(server.getUrl());
   try{await pic2.setTime(t0);await pic2.tick();
    const reg2=await pic2.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic2.installCode({sender:owner,canisterId:reg2,wasm:regW,arg:IDL.encode([IDL.Principal],[admin])});
    const com2=await pic2.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic2.installCode({sender:owner,canisterId:com2,wasm:comW,arg:IDL.encode([IDL.Principal],[reg2])});
    const e2=pic2.createActor({canisterId:reg2,idlFactory:regIdl});e2.setPrincipal(admin);ok(await e2.setService(com2,true));await pic2.advanceTime(21_000);for(let i=0;i<10;i++)await pic2.tick();
    const A2=pic2.createActor({canisterId:com2,idlFactory:comIdl});A2.setPrincipal(admin);
    const reg=async valeur=>{const x=(await A2.settings()).find(y=>y.key==='travelers.max');return A2.setSetting('travelers.max',x.version,valeur)};
    const r=[];for(let i=0;i<7;i++)r.push(code(await reg(BigInt(9+i))));const e0=ok(await A2.status()).events;
    test('J-14a','Service neuf : six reglages remplissent le budget de l administration, le septieme est refuse',r.join('+'),'ok+ok+ok+ok+ok+ok+unavailable');
    const L=[];for(let i=0;i<5;i++)L.push(code(await A2.claims(0n,10n)));
    test('J-14','Budget de l administration plein : le proprietaire lit encore la liste des reclamations, cinq fois, chaque lecture tracee (budget des lectures intact)',[L.join('+'),ok(await A2.status()).events-e0].join(','),'ok+ok+ok+ok+ok,5');
    test('J-14b','Puis le budget des lectures est plein a son tour : la lecture suivante est refusee',code(await A2.claims(0n,10n)),'unavailable');
   }finally{await pic2.tearDown()}}
 }finally{if(pic)await pic.tearDown();await server.stop();fsJ.rmSync(tmpJ,{recursive:true,force:true})}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
