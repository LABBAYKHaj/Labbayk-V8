'use strict';
// Service Commerce, LOT 3a : suivi apres « Vendu » (contrat gele contrat/Commerce-lot3a.did). Plan de suivi, versements, contre-ecritures, recus,
// pieces, cases, couples, chambres, dossiers par role, boite du pelerin, tableau de bord.
// DEUX canisters reels sous PocketIC : le registre R4 et Commerce. Identites, agences, hotels, offres et voyageurs fictifs.
// node essais/commerce-lot3a.cjs [--wasm=chemin]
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
  const p1=await person(70),p2=await person(80),p3=await person(90),p4=await person(100);
  const OV=async(o=o1)=>ok(await chef.sellerOffers(sA,0n,50n)).items.find(x=>x.id===o).version;
  // Voyageurs fictifs, avec un marqueur par reservation pour les controles de confidentialite.
  const T=(tag,genres)=>genres.split('').map((g,i)=>({name:'MARQUEUR-'+tag+'-'+(i+1),gender:g==='H'?{man:null}:{woman:null}}));
  const dem=async(tag,genres,option,beds,couples=0,offer=o1)=>({offer,option,offerVersion:await OV(offer),beds,travelers:T(tag,genres),couples,contact:'+236 70 00 00 01',note:''});
  const vendre=async(k,key,d,paye)=>{const id=ok(await C(k.key).reserve(key,d));ok(await vente.markSold(id,1n,paye));return id};
  const SF=async(who,id)=>ok(await who.sellerFile(id));const MF=async(k,id)=>ok(await C(k.key).myFile(id));
  const pay=(amount,note='')=>({amountXaf:amount,paidOn:20270105,method:{cash:null},note});
  const blk=x=>x.length?Object.keys(x[0])[0]:'permis';

  // ===== Plan de suivi =====
  test('S-1','Modele public vide au depart ; le regler est refuse a un chef d agence et a un anonyme',[(m=>m.docs.length+'/'+m.steps.length+'/'+m.version+'/'+m.fromModel)(await anonyme.planModel()),code(await chef.setPlanModel(0n,{docs:[],steps:[]})),code(await anonyme.setPlanModel(0n,{docs:[],steps:[]}))].join(' | '),'0/0/0/true | forbidden | filtre');
  const modele={docs:[{id:[],title:'Passeport'},{id:[],title:'Photo d identite'}],steps:[{id:[],title:'Visa obtenu',required:true},{id:[],title:'Valise remise',required:false}]};
  test('S-2','Le proprietaire regle le modele : deux pieces, deux cases, numeros stables',[J(await prop.setPlanModel(0n,modele)),(m=>m.docs.map(d=>d.id).join('+')+'/'+m.steps.map(s=>s.id+(s.required?'!':'')).join('+'))(await anonyme.planModel())].join(' | '),J({ok:1n})+' | 1+2/3!+4');
  test('S-3','Version depassee ; onze pieces ; titre vide ; numero de ligne inconnu',[code(await prop.setPlanModel(0n,modele)),code(await prop.setPlanModel(1n,{docs:Array.from({length:11},(_,i)=>({id:[],title:'P'+i})),steps:[]})),code(await prop.setPlanModel(1n,{docs:[{id:[],title:''}],steps:[]})),code(await prop.setPlanModel(1n,{docs:[{id:[9n],title:'X'}],steps:[]}))].join(','),'stale,limit,invalid,invalid');
  test('S-4','Avant toute vente, le plan de l offre est le modele en vigueur, version 0 ; une autre agence ne le lit pas',[(p=>p.version+'/'+p.fromModel+'/'+p.docs.length)(ok(await compta.offerPlan(o1))),code(await autre.offerPlan(o1))].join(' | '),'0/true/2 | forbidden');

  // ===== Ventes de depart =====
  const r1=await vendre(p1,'r1',await dem('UN','HF',1n,[2],1),200_000n);       // couple possible, chambre de 2, total 1 000 000, 200 000 saisis a « Vendu »
  const rz=await vendre(p2,'rz',await dem('ZERO','H',2n,[]),0n);               // un homme, La Mecque seule, total 200 000, rien saisi a « Vendu »
  ok(await prop.setPlanModel(1n,{docs:[{id:[1n],title:'Passeport'},{id:[2n],title:'Photo d identite'},{id:[],title:'Carnet de vaccination'}],steps:[{id:[3n],title:'Visa obtenu',required:true},{id:[4n],title:'Valise remise',required:false}]}));
  test('S-5','A la premiere vente le modele est copie dans l offre ; le modele change ensuite, le plan de l offre ne bouge pas',(p=>p.version+'/'+p.fromModel+'/'+p.docs.length)(ok(await chef.offerPlan(o1)))+' | '+(await anonyme.planModel()).docs.length,'1/true/2 | 3');
  let F=await SF(vente,r1);
  test('S-6','Montant saisi a « Vendu » repris UNE fois : une ligne atSale, sans date ni moyen inventes, avec son recu',[F.ledger.totalXaf,F.ledger.paidXaf,F.ledger.dueXaf,F.ledger.payments.length,F.ledger.payments[0].atSale,F.ledger.payments[0].paidOn.length,F.ledger.payments[0].method.length,/^LBR-[A-HJ-NP-Z2-9]{12}$/.test(F.ledger.payments[0].receipt),F.ledger.version].join(','),'1000000,200000,800000,1,true,0,0,true,1');
  test('S-6b','Relire le dossier ne reprend pas le montant une seconde fois',(f=>f.ledger.payments.length+'/'+f.ledger.paidXaf+'/'+f.ledger.version)(await SF(vente,r1)),'1/200000/1');
  test('S-6c','Le dossier du vendeur est refuse a une autre agence et au pelerin ; le dossier du pelerin a un autre pelerin et au vendeur',[code(await autre.sellerFile(r1)),code(await C(p1.key).sellerFile(r1)),code(await C(p2.key).myFile(r1)),code(await vente.myFile(r1)),code(await anonyme.sellerFile(r1))].join(','),'forbidden,forbidden,notFound,notFound,filtre');
  test('S-7','Rien saisi a « Vendu » : aucune ligne, aucun recu',(f=>f.ledger.payments.length+'/'+f.ledger.paidXaf+'/'+f.ledger.dueXaf+'/'+f.ledger.version)(await SF(vente,rz)),'0/0/200000/0');

  // ===== Versements =====
  test('S-8','Noter un versement : refuse aux roles Dossiers, Comptable, Logistique, a une autre agence, au pelerin, a l anonyme',[code(await dossiers.addPayment(r1,'x',1n,pay(1000n))),code(await compta.addPayment(r1,'x',1n,pay(1000n))),code(await logi.addPayment(r1,'x',1n,pay(1000n))),code(await autre.addPayment(r1,'x',1n,pay(1000n))),code(await C(p1.key).addPayment(r1,'x',1n,pay(1000n))),code(await anonyme.addPayment(r1,'x',1n,pay(1000n)))].join(','),'forbidden,forbidden,forbidden,forbidden,forbidden,filtre');
  test('S-9','Versement superieur au reste du : refuse, le reste du est rendu, rien n est cree',J(await vente.addPayment(r1,'trop',1n,pay(800_001n)))+' | '+(await SF(vente,r1)).ledger.payments.length,J({err:{overpaid:800_000n}})+' | 1');
  const v1=await vente.addPayment(r1,'k1',1n,pay(300_000n,'NOTE-RECU-FICTIVE'));
  F=await SF(vente,r1);test('S-10','Le commercial note 300 000 : paye et reste du recalcules, un recu de plus',[code(v1),F.ledger.paidXaf,F.ledger.dueXaf,F.ledger.payments.length,F.ledger.version,new Set(F.ledger.payments.map(p=>p.receipt)).size].join(','),'ok,500000,500000,2,2,2');
  test('S-11','Rejeu : meme cle et meme contenu, meme numero, pas de second recu ; contenu different, conflit',[J(await vente.addPayment(r1,'k1',1n,pay(300_000n,'NOTE-RECU-FICTIVE')))===J(v1),code(await vente.addPayment(r1,'k1',2n,pay(1n))),(await SF(vente,r1)).ledger.payments.length].join(','),'true,conflict,2');
  test('S-12','Version depassee ; montant nul ; date impossible',[code(await vente.addPayment(r1,'k2',1n,pay(1000n))),code(await vente.addPayment(r1,'k3',2n,pay(0n))),code(await vente.addPayment(r1,'k4',2n,{...pay(1000n),paidOn:20270230}))].join(','),'stale,invalid,invalid');
  const duo=await Promise.all([vente.addPayment(r1,'d1',2n,pay(500_000n)),chef.addPayment(r1,'d2',2n,pay(500_000n))]);
  F=await SF(vente,r1);test('S-13','Deux versements simultanes sur le meme reste du : un seul passe, l autre recoit stale',[duo.map(code).sort().join('+'),F.ledger.paidXaf,F.ledger.dueXaf,F.ledger.payments.length].join(','),'ok+stale,1000000,0,3');
  test('S-14','Tout est paye : un versement de plus est refuse (reste du 0) ; le dossier l annonce',J(await vente.addPayment(r1,'plus',3n,pay(1n)))+' | '+blk(F.allowed.addPayment)+' | '+F.progress.paymentComplete,J({err:{overpaid:0n}})+' | nothingDue | true');

  // ===== Contre-ecriture et recus =====
  const P2=F.ledger.payments.find(p=>!p.atSale&&p.amountXaf===300_000n);
  test('S-15','Contre-passer : refuse aux Dossiers, au Comptable, a une autre agence ; sans motif ; version depassee ; versement inconnu',[code(await dossiers.reversePayment(r1,P2.id,3n,'erreur')),code(await compta.reversePayment(r1,P2.id,3n,'erreur')),code(await autre.reversePayment(r1,P2.id,3n,'erreur')),code(await chef.reversePayment(r1,P2.id,3n,'')),code(await chef.reversePayment(r1,P2.id,1n,'erreur')),code(await chef.reversePayment(r1,9999n,3n,'erreur'))].join(','),'forbidden,forbidden,forbidden,invalid,stale,notFound');
  test('S-16','Le chef contre-passe avec un motif : la ligne reste, annotee ; elle ne compte plus',J(await chef.reversePayment(r1,P2.id,3n,'MOTIF-FICTIF saisie en double'))+' | '+(f=>[f.ledger.payments.length,f.ledger.paidXaf,f.ledger.dueXaf,f.ledger.payments.find(p=>p.id===P2.id).reverseReason[0],f.progress.paymentComplete].join(','))(await SF(vente,r1)),J({ok:4n})+' | 3,700000,300000,MOTIF-FICTIF saisie en double,false');
  test('S-17','Une contre-ecriture ne se repete pas',code(await chef.reversePayment(r1,P2.id,4n,'encore')),'conflict');
  {const a=await anonyme.verifyReceipt(P2.receipt),b=await anonyme.verifyReceipt(F.ledger.payments[0].receipt);
   test('S-18','Verification publique : recu contre-passe « annule », recu en vigueur valide ; ni nom, ni montant, ni numero de reservation ; inconnu : introuvable',[a.ok.reversed,b.ok.reversed,Object.keys(a.ok).sort().join('+'),J(a).includes('MARQUEUR')||J(a).includes('LBK-'),code(await anonyme.verifyReceipt('LBR-AAAAAAAAAAAA'))].join(','),'true,false,at+receipt+reversed,false,notFound')}
  // Plafonds : reglages du proprietaire.
  const setg=async(k,v)=>ok(await prop.setSetting(k,(await anonyme.settings()).find(x=>x.key===k).version,v));
  await setg('payments.perReservation',2n);
  {const a=ok(await vente.addPayment(rz,'z1',0n,pay(50_000n))),b=code(await vente.addPayment(rz,'z2',1n,pay(50_000n))),c=code(await vente.addPayment(rz,'z3',2n,pay(50_000n)));
   const g=await SF(vente,rz);const d=code(await vente.reversePayment(rz,a,2n,'correction fictive')),f=code(await vente.addPayment(rz,'z3',3n,pay(60_000n)));const h=await SF(vente,rz);
   test('S-19','Plafond de 2 versements non annules : le troisieme est refuse ; une correction reste possible (contre-passer, puis noter la ligne juste)',[b,c,blk(g.allowed.addPayment),g.allowed.paymentsLeft,d,f,h.ledger.paidXaf,h.ledger.payments.length].join(','),'ok,limit,limit,0,ok,ok,110000,3')}
  await setg('payments.reversalsPerReservation',1n);
  {const g=await SF(vente,rz);const id=g.ledger.payments.find(p=>p.reversedAt.length===0).id;
   test('S-20','Plafond de contre-ecritures atteint : refus, et le dossier l annonce',[code(await vente.reversePayment(rz,id,g.ledger.version,'seconde')),blk(g.allowed.reversePayment),g.allowed.reversalsLeft,g.allowed.reversible.length].join(','),'limit,limit,0,0')}
  await setg('payments.perReservation',50n);await setg('payments.reversalsPerReservation',50n);

  // ===== Pieces =====
  test('S-21','Etat d une piece : refuse au Commercial, a la Logistique, au Comptable, a une autre agence ; piece inconnue ; voyageur inconnu ; « a reprendre » sans motif ; motif hors « a reprendre » ; version depassee',[code(await vente.setDocState(r1,0n,0n,1n,{received:null},'')),code(await logi.setDocState(r1,0n,0n,1n,{received:null},'')),code(await compta.setDocState(r1,0n,0n,1n,{received:null},'')),code(await autre.setDocState(r1,0n,0n,1n,{received:null},'')),code(await dossiers.setDocState(r1,0n,0n,9n,{received:null},'')),code(await dossiers.setDocState(r1,0n,5n,1n,{received:null},'')),code(await dossiers.setDocState(r1,0n,0n,1n,{redo:null},'')),code(await dossiers.setDocState(r1,0n,0n,1n,{received:null},'motif')),code(await dossiers.setDocState(r1,7n,0n,1n,{received:null},''))].join(','),'forbidden,forbidden,forbidden,forbidden,notFound,invalid,invalid,invalid,stale');
  test('S-22','Le role Dossiers note : passeport recu, photo a reprendre avec motif',[J(await dossiers.setDocState(r1,0n,0n,1n,{received:null},'')),J(await dossiers.setDocState(r1,1n,0n,2n,{redo:null},'MOTIF-PIECE-FICTIF photo floue'))].join(','),J({ok:1n})+','+J({ok:2n}));
  {const a=await SF(vente,r1),b=await SF(dossiers,r1),c=await MF(p1,r1);
   test('S-23','Sans le droit de lire les dossiers (Commercial) : le champ des pieces est ABSENT, les compteurs restent ; avec ce droit et pour le pelerin : etats et motif',[a.docs.length,J(a).includes('MOTIF-PIECE-FICTIF'),a.progress.docsTotal,b.docs[0].length,J(b).includes('MOTIF-PIECE-FICTIF'),c.docs.length,c.docs.find(d=>d.doc===2n).reason].join(','),'0,false,4,2,true,2,MOTIF-PIECE-FICTIF photo floue')}

  // ===== Cases =====
  test('S-24','Cocher une case : refuse au Commercial, aux Dossiers, a une autre agence ; case inconnue ; version depassee',[code(await vente.setStep(r1,0n,3n,true,'')),code(await dossiers.setStep(r1,0n,3n,true,'')),code(await autre.setStep(r1,0n,3n,true,'')),code(await logi.setStep(r1,0n,1n,true,'')),code(await logi.setStep(r1,4n,3n,true,''))].join(','),'forbidden,forbidden,forbidden,notFound,stale');
  test('S-25','La Logistique coche « Visa obtenu » avec une note interne',J(await logi.setStep(r1,0n,3n,true,'NOTE-INTERNE-FICTIVE')),J({ok:1n}));
  {const a=await SF(logi,r1),c=await MF(p1,r1);
   test('S-26','Le pelerin voit la case cochee, JAMAIS la note interne ; le vendeur la voit',[J(a).includes('NOTE-INTERNE-FICTIVE'),J(c).includes('NOTE-INTERNE-FICTIVE'),Object.keys(c.steps[0]).sort().join('+'),c.steps[0].done,c.progress.stepsDone+'/'+c.progress.stepsRequired].join(','),'true,false,at+done+step,true,1/1')}

  // ===== Couples =====
  test('S-27','Couples : un autre pelerin, deux fois le meme voyageur, deux couples pour un seul annonce, version depassee',[code(await C(p2.key).setCouples(r1,0n,[{a:0n,b:1n}])),code(await C(p1.key).setCouples(r1,0n,[{a:0n,b:0n}])),code(await C(p1.key).setCouples(r1,0n,[{a:0n,b:1n},{a:1n,b:0n}])),code(await C(p1.key).setCouples(r1,3n,[{a:0n,b:1n}])),code(await vente.setCouples(r1,0n,[{a:0n,b:1n}]))].join(','),'notFound,invalid,invalid,stale,notFound');
  test('S-28','Le titulaire designe son couple',J(await C(p1.key).setCouples(r1,0n,[{a:0n,b:1n}]))+' | '+J((await MF(p1,r1)).couples),J({ok:1n})+' | '+J([{a:0n,b:1n}]));

  // ===== Chambres =====
  // Deux autres ventes sur la meme offre : r3 (un homme et une femme NON maries, chambre de 4) et r4 (deux hommes, chambre de 4).
  const r3=await vendre(p3,'r3',await dem('TROIS','HF',1n,[4],1),0n),r4=await vendre(p4,'r4',await dem('QUATRE','HH',1n,[4],0),0n);
  const ch=(hotel,name,beds)=>({hotel,name,beds});
  test('S-29','Creer une chambre : refuse au Commercial, aux Dossiers, a une autre agence ; hotel etranger a l offre ; 9 lits',[code(await vente.createRoom(o1,'c',ch(hM,'X',2))),code(await dossiers.createRoom(o1,'c',ch(hM,'X',2))),code(await autre.createRoom(o1,'c',ch(hM,'X',2))),code(await logi.createRoom(o1,'c',ch(hLibre,'X',2))),code(await logi.createRoom(o1,'c',ch(hM,'X',9)))].join(','),'forbidden,forbidden,forbidden,invalid,invalid');
  const D2=ok(await logi.createRoom(o1,'d2',ch(hM,'Chambre 201',2))),Q1=ok(await logi.createRoom(o1,'q1',ch(hM,'Chambre 401',4))),Q2=ok(await logi.createRoom(o1,'q2',ch(hM,'Chambre 402',4))),D3=ok(await logi.createRoom(o1,'d3',ch(hM,'Chambre 203',2)));
  test('S-30','Rejeu de la creation : meme numero ; contenu different : conflit',[J(await logi.createRoom(o1,'d2',ch(hM,'Chambre 201',2)))===J({ok:D2}),code(await logi.createRoom(o1,'d2',ch(hM,'Chambre 999',2)))].join(','),'true,conflict');
  const lot=async(h=hM)=>ok(await logi.offerRooms(o1,h,0n,50n));const room=async(id,h=hM)=>(await lot(h)).items.find(x=>x.id===id);
  const plc=async(id,t,h=hM)=>(await SF(logi,id)).placements.find(x=>x.traveler===t&&x.hotel===h);
  const put=async(who,roomId,res,t,bed,h=hM)=>who.assignBed(roomId,(await room(roomId,h)).version,res,t,(await plc(res,t,h)).version,bed);
  const liberer0=async(res,t,h=hM)=>logi.unassignBed(res,t,h,(await plc(res,t,h)).version);
  test('S-31','Affecter un lit : refuse au Commercial ; lit hors de la chambre ; version de chambre depassee ; version de placement depassee ; voyageur inconnu',[code(await vente.assignBed(D2,1n,r1,0n,0n,1)),code(await logi.assignBed(D2,1n,r1,0n,0n,3)),code(await logi.assignBed(D2,9n,r1,0n,0n,1)),code(await logi.assignBed(D2,1n,r1,0n,5n,1)),code(await logi.assignBed(D2,1n,r1,7n,0n,1))].join(','),'forbidden,invalid,stale,stale,invalid');
  {const ro2=await vendre(p4,'ro2',await dem('DEUX','H',1n,[4],0,o2),0n);
   test('S-31b','Un lit de cette offre n est jamais attribue a la reservation d une autre offre',code(await logi.assignBed(D2,1n,ro2,0n,0n,1)),'notFound')}
  test('S-32','L homme du couple prend le lit 1 de la chambre de 2 ; sa femme le lit 2 : couple designe, seul en chambre de 2',[code(await put(logi,D2,r1,0n,1)),code(await put(logi,D2,r1,1n,2)),(await room(D2)).occupants.map(o=>o.name+':'+o.bed).join('+')].join(' | '),'ok | ok | MARQUEUR-UN-1:1+MARQUEUR-UN-2:2');
  test('S-33','Lit deja occupe ; troisieme occupant dans la chambre du couple',[code(await put(logi,D2,r4,0n,1)),code(await put(logi,D2,r4,0n,2))].join(','),'bedTaken,bedTaken');
  test('S-34','Chambre plus grande que le type vendu (chambre de 2 achetee, chambre de 4 proposee)',code(await put(logi,Q1,r1,0n,1)),'roomType');
  test('S-35','Homme et femme non maries : ensemble en chambre de 4, refuse ; ensemble en chambre de 2, refuse',[code(await put(logi,Q1,r3,0n,1)),code(await put(logi,Q1,r3,1n,2)),code(await put(logi,D3,r3,1n,1)),code(await put(logi,D3,r4,0n,2))].join(','),'ok,mixedRoom,ok,mixedRoom');
  {const rv=(await room(Q1)).version,pv=(await plc(r4,1n)).version,rv2=(await room(Q2)).version;
   const two=await Promise.all([logi.assignBed(Q1,rv,r4,1n,pv,3),chef.assignBed(Q2,rv2,r4,1n,pv,1)]);
   const ou=[(await room(Q1)).occupants.some(o=>o.reservation===r4&&o.traveler===1n),(await room(Q2)).occupants.some(o=>o.reservation===r4&&o.traveler===1n)];
   test('S-36','Deux destinations simultanees pour un meme voyageur : un succes, un stale ; il n occupe qu un seul lit',two.map(code).sort().join('+')+' | '+ou.filter(Boolean).length,'ok+stale | 1')}
  {ok(await put(logi,Q1,r4,0n,4));const ou=async q=>(await room(q)).occupants.filter(o=>o.reservation===r4&&o.traveler===0n).length;const a=await ou(Q1);ok(await put(logi,Q2,r4,0n,2));
   test('S-37','Deplacer : le lit de depart est libere dans la meme operation',a+'>'+await ou(Q1)+'/'+await ou(Q2),'1>0/1')}
  // Publication
  // T5 (decision du proprietaire, choix A, 1er janvier 2027, annexe A18) : avant publication, rien de ce que recoit le pelerin ne depend des lits attribues.
  {const a=await MF(p3,r3);const va=(await SF(logi,r3)).progress;ok(await liberer0(r3,0n));const b=await MF(p3,r3);const vb=(await SF(logi,r3)).progress;ok(await put(logi,Q1,r3,0n,1));const c=await MF(p3,r3);
   test('S-37b','T5 : chambres non publiees, le dossier du pelerin est IDENTIQUE avant et apres un lit retire puis rendu ; son compteur de lits reste a 0 ; le vendeur garde le compte complet',[J(a)===J(b),J(b)===J(c),a.progress.bedsAssigned+'/'+a.progress.bedsTotal,a.beds.length,va.bedsAssigned+'>'+vb.bedsAssigned].join(','),'true,true,0/4,0,2>1')}
  {const avant=await MF(p1,r1);const perime=(await lot()).setVersion;ok(await logi.createRoom(o1,'q3',ch(hM,'Chambre 403',4)));
   const a=code(await logi.publishRooms(o1,hM,perime,true));const L2=await lot();const b=code(await vente.publishRooms(o1,hM,L2.setVersion,true));const c=await logi.publishRooms(o1,hM,L2.setVersion,true);const apres=await MF(p1,r1);
   test('S-38','Chambre non publiee : invisible du pelerin ; publier un etat modifie depuis la lecture : stale ; refuse au Commercial ; apres relecture : publie, le pelerin voit SA chambre et SON lit',[avant.beds.length,a,b,code(c),apres.beds.map(x=>x.roomName+':'+x.bed).join('+')].join(' | '),'0 | stale | forbidden | ok | Chambre 201:1+Chambre 201:2')}
  test('S-38b','Publier pour un hotel etranger a l offre : refuse, rien n est cree',code(await logi.publishRooms(o1,hLibre,0n,true))+','+code(await logi.publishRooms(o1,999n,0n,true)),'invalid,invalid');
  {const f4=await MF(p4,r4),f3=await MF(p3,r3);
   test('S-39','Le pelerin ne recoit ni le nom ni la presence des occupants d une AUTRE reservation, meme dans la meme chambre ; ni version de chambre',[f4.beds.length,J(f4).includes('MARQUEUR-TROIS'),J(f4).includes('MARQUEUR-UN'),J(f3).includes('MARQUEUR-QUATRE'),'occupants' in f4,'placements' in f4,J(await SF(logi,r4)).includes('MARQUEUR-TROIS')].join(','),'2,false,false,false,false,false,false')}
  {ok(await logi.updateRoom(D2,(await room(D2)).version,'Chambre 201 bis',2));const a=(await MF(p1,r1)).beds.length;ok(await logi.publishRooms(o1,hM,(await lot()).setVersion,true));
   test('S-40','Une chambre modifiee apres publication n est plus montree au pelerin tant qu elle n est pas republiee',a+'>'+(await MF(p1,r1)).beds.length,'0>2')}
  test('S-41','Regler une chambre : plus de lits que le type vendu a un occupant ; moins de lits que le lit occupe ; retirer une chambre occupee ; retirer une chambre vide',[code(await logi.updateRoom(D2,(await room(D2)).version,'X',3)),code(await logi.updateRoom(Q1,(await room(Q1)).version,'X',5)),code(await logi.updateRoom(D2,(await room(D2)).version,'X',1)),code(await logi.removeRoom(D2,(await room(D2)).version)),code(await logi.removeRoom((await lot()).items.find(x=>x.name==='Chambre 403').id,(await lot()).items.find(x=>x.name==='Chambre 403').version)),(await lot()).total].join(','),'roomType,roomType,invalid,invalid,ok,4');
  const liberer=async(res,t,h=hM)=>logi.unassignBed(res,t,h,(await plc(res,t,h)).version);
  {const refus=code(await C(p3.key).setCouples(r3,0n,[{a:0n,b:1n}]));ok(await liberer(r3,0n));ok(await liberer(r3,1n));const a=code(await C(p3.key).setCouples(r3,0n,[{a:0n,b:1n}])),b=code(await put(logi,D3,r3,1n,1)),c=code(await put(logi,D3,r3,0n,2));
   test('S-41b','Couple designe apres coup (chambre de 4 achetee) : refuse tant que l un des deux a un lit ; lits liberes, designe, puis loge seul en chambre de 2 ; passer cette chambre a 3 lits est refuse',[refus,a,b,c,code(await logi.updateRoom(D3,(await room(D3)).version,'X',3))].join(','),'bedAssigned,ok,ok,ok,mixedRoom')}
  // Couples et lits : interrupteur du proprietaire (regle proposee, non decidee)
  test('S-42','Decision du proprietaire : un couple ne se modifie plus tant qu un de ses membres a un lit (ici les deux partagent une chambre de 2)',code(await C(p1.key).setCouples(r1,1n,[]))+' | '+J((await MF(p1,r1)).couples),'bedAssigned | '+J([{a:0n,b:1n}]));
  await setg('couples.lockOnBed',0n);
  test('S-43','Interrupteur du proprietaire a 0 : la separation reste gardee, retirer le couple qui partage une chambre de 2 est refuse (mixedRoom)',code(await C(p1.key).setCouples(r1,1n,[])),'mixedRoom');
  await setg('couples.lockOnBed',1n);
  // Liberer
  {const pv=(await plc(r1,1n)).version;
   test('S-44','Liberer un lit : refuse au Commercial ; version depassee ; puis libere, la version du placement avance',[code(await vente.unassignBed(r1,1n,hM,pv)),code(await logi.unassignBed(r1,1n,hM,pv+5n)),J(await logi.unassignBed(r1,1n,hM,pv)),(await plc(r1,1n)).spot.length,code(await logi.unassignBed(r1,1n,hM,pv+1n))].join(','),'forbidden,stale,'+J({ok:pv+1n})+',0,notFound')}
  test('S-45','Un seul membre encore loge : le couple ne se modifie pas ; dernier lit libere : il se retire ; non designes, ils ne partagent plus la chambre ; designes de nouveau puis loges, si',[code(await C(p1.key).setCouples(r1,1n,[])),code(await liberer(r1,0n)),code(await C(p1.key).setCouples(r1,1n,[])),code(await put(logi,D2,r1,0n,1)),code(await put(logi,D2,r1,1n,2)),code(await liberer(r1,0n)),code(await C(p1.key).setCouples(r1,2n,[{a:1n,b:0n}])),code(await put(logi,D2,r1,0n,1)),code(await put(logi,D2,r1,1n,2))].join(','),'bedAssigned,ok,ok,ok,mixedRoom,ok,ok,ok,ok');

  // ===== Pret au depart =====
  {ok(await logi.createRoom(o1,'m1',ch(hD,'Medine 21',2)));const M=(await lot(hD)).items[0].id;ok(await put(logi,M,r1,0n,1,hD));ok(await put(logi,M,r1,1n,2,hD));
   let dv=(await SF(dossiers,r1)).versions.docs;for(const t of [0n,1n])for(const d of [1n,2n])dv=ok(await dossiers.setDocState(r1,dv,t,d,{validated:null},''));
   const a=(await SF(vente,r1)).progress;const g=await SF(vente,r1);ok(await vente.addPayment(r1,'solde',g.ledger.version,pay(g.ledger.dueXaf)));const b=await SF(vente,r1);
   {const m0=(await MF(p1,r1)).progress;ok(await logi.publishRooms(o1,hM,(await lot()).setVersion,true));const m1=(await MF(p1,r1)).progress;ok(await logi.publishRooms(o1,hD,(await lot(hD)).setVersion,true));const m2=(await MF(p1,r1)).progress;
    test('S-46b','T5 : tout est complet pour le vendeur, chambres non publiees : le pelerin ne recoit ni compteur ni « pret » ; un hotel publie : ses lits seulement ; les deux : le calcul complet',[b.progress.ready,m0.bedsAssigned+'/'+m0.bedsTotal+':'+m0.ready,m1.bedsAssigned+'/'+m1.bedsTotal+':'+m1.ready,m2.bedsAssigned+'/'+m2.bedsTotal+':'+m2.ready].join(','),'true,0/4:false,2/4:false,4/4:true')}
   const last=b.ledger.payments.at(-1).id;ok(await chef.reversePayment(r1,last,b.ledger.version,'correction fictive'));const c=(await MF(p1,r1)).progress;
   test('S-46','« Pret au depart » est calcule : faux tant que le paiement manque, vrai quand tout est complet, retire par une contre-ecriture',[a.ready,a.docsValidated+'/'+a.docsTotal,a.bedsAssigned+'/'+a.bedsTotal,b.progress.ready,c.ready,c.paymentComplete].join(','),'false,4/4,4/4,true,false,false')}

  // ===== Boite du pelerin =====
  {const bx=ok(await C(p1.key).myBox(0n,50n)),b2=ok(await C(p2.key).myBox(0n,50n));const k=x=>Object.keys(x.kind)[0];
   test('S-47','Boite du pelerin : bon, confirmation et recus de SES reservations ; un recu contre-passe y est marque annule',[bx.items.filter(x=>k(x)==='voucher').length,bx.items.filter(x=>k(x)==='confirmation').length,bx.items.filter(x=>k(x)==='receipt').length,bx.items.filter(x=>k(x)==='receipt'&&x.void).length,bx.items.every(x=>x.reservation===r1),b2.items.every(x=>x.reservation===rz),code(await anonyme.myBox(0n,10n)),code(await C(P(99)).myBox(0n,10n))].join(','),'1,1,4,2,true,true,filtre,forbidden')}

  // ===== Tableau de bord =====
  {const d=ok(await compta.dashboard(sA));const st=ok(await compta.sellerStock(sA,0n,50n));const l=st.items.find(x=>x.offer===o1&&x.option===1n),off=ok(await chef.sellerOffers(sA,0n,50n)).items.find(x=>x.id===o1);
   const pm=off.places.find(x=>x.hotel===hM).places,pd=off.places.find(x=>x.hotel===hD).places;
   test('S-48','Tableau de bord : ventes actives, voyageurs, montants nets des contre-ecritures ; refuse a une autre agence et au pelerin',[d.activeSales,d.travelersSold,d.receivedXaf,d.dueXaf,d.readyFiles,d.incompleteFiles,d.departuresSoon,d.soonDays,code(await autre.dashboard(sA)),code(await C(p1.key).dashboard(sA))].join(','),'5,8,810000,1890000,0,5,0,30,forbidden,forbidden');
   test('S-49','Stock d une option a deux hotels : le plus petit des deux, jamais leur somme',[l.available[0]===(pm<pd?pm:pd),l.available[0]!==pm+pd,st.items.length].join(','),'true,true,4')}
  await setg('dashboard.soonDays',60n);
  test('S-50','Fenetre des departs proches : reglage du proprietaire (60 jours : les 5 ventes du 1er mars y entrent)',(d=>d.departuresSoon+'/'+d.soonDays)(ok(await compta.dashboard(sA))),'5/60');
  test('S-51','Etat du suivi : proprietaire seulement',[code(await chef.trackStatus()),(s=>[s.payments,s.rooms,s.plans,s.events>0n,s.eventsMax,s.unlogged].join('/'))(ok(await prop.trackStatus()))].join(' | '),'forbidden | 7/5/2/true/40000/0');

  // ===== Plan regle par le vendeur =====
  {const p=ok(await chef.offerPlan(o1));
   test('S-52','Le vendeur regle le plan de son offre : refuse a la Logistique ; une piece retiree disparait des dossiers, les numeros restants ne changent pas',[code(await logi.setOfferPlan(o1,p.version,{docs:[],steps:[]})),J(await vente.setOfferPlan(o1,p.version,{docs:[{id:[1n],title:'Passeport'}],steps:[{id:[3n],title:'Visa obtenu',required:true},{id:[],title:'Badge remis',required:true}]})),(f=>f.plan.docs.map(d=>d.id).join('+')+'/'+f.plan.steps.map(s=>s.id).join('+')+'/'+f.plan.fromModel+'/'+f.docs.length+'/'+f.progress.docsTotal+'/'+f.progress.stepsDone+'sur'+f.progress.stepsRequired)(await MF(p1,r1))].join(' | '),'forbidden | '+J({ok:2n})+' | 1/3+5/false/2/2/1sur2')}

  // ===== Couples : les autres paires restent modifiables =====
  {const r5=await vendre(p2,'r5',await dem('CINQ-COUPLES','HFHF',1n,[2],2),0n);const D5=ok(await logi.createRoom(o1,'d5',ch(hD,'Medine 22',2)));
   const a=code(await C(p2.key).setCouples(r5,0n,[{a:0n,b:1n},{a:2n,b:3n}]));ok(await put(logi,D5,r5,1n,1,hD));   // seule la femme du premier couple a un lit, a Medine seulement
   const vus=(await MF(p2,r5)).beds.length;   // T5b : ce lit n'est pas publie, le pelerin ne le voit pas, et pourtant le refus ci-dessous le lui apprend
   const g=[code(await C(p2.key).setCouples(r5,1n,[{a:2n,b:3n}])),code(await C(p2.key).setCouples(r5,1n,[{a:0n,b:3n},{a:2n,b:1n}])),code(await C(p2.key).setCouples(r5,1n,[{a:0n,b:1n}])),code(await C(p2.key).setCouples(r5,2n,[{a:0n,b:1n},{a:3n,b:2n}]))];
   ok(await liberer(r5,1n,hD));const h=code(await C(p2.key).setCouples(r5,3n,[{a:2n,b:3n}]));
   test('S-52b','Deux couples, un seul membre loge, dans un seul des deux hotels : sa paire ne se retire ni ne s echange ; l AUTRE paire se retire et se remet ; le lit libere, la premiere se retire ; au moment du refus, le lit (non publie) est absent du dossier du pelerin',[a,...g,h,vus].join(','),'ok,bedAssigned,bedAssigned,ok,ok,ok,0')}
  // ===== Vente annulee =====
  {const x=ok(await C(p4.key).myReservation(r4));ok(await C(p4.key).cancelReservation(r4,x.version,'Voyage reporte (fictif)'));
   const f=await SF(chef,r4),m=await MF(p4,r4);const encore=(await lot()).items.flatMap(r=>r.occupants).filter(o=>o.reservation===r4).length;
   test('S-53','Vente annulee : ses voyageurs quittent leurs chambres, « pret » tombe, le dossier reste lisible',[encore,f.placements.filter(p=>p.spot.length).length,f.progress.ready,Object.keys(m.status)[0],blk(f.allowed.addPayment),blk(f.allowed.assignBed),blk(m.allowed.setCouples)].join(','),'0,0,false,cancelled,cancelled,cancelled,cancelled');
   test('S-54','Plus aucune ecriture de suivi sur une vente annulee',[code(await vente.addPayment(r4,'a',f.ledger.version,pay(1000n))),code(await dossiers.setDocState(r4,f.versions.docs,0n,1n,{received:null},'')),code(await logi.setStep(r4,f.versions.steps,3n,true,'')),code(await logi.assignBed(Q2,(await room(Q2)).version,r4,0n,(await plc(r4,0n)).version,1)),code(await C(p4.key).setCouples(r4,0n,[]))].join(','),'notSold,notSold,notSold,notSold,notSold')}
  {const id=ok(await C(p4.key).reserve('attente',await dem('CINQ','H',2n,[])));
   test('S-55','Simple demande « Reserve » : aucune ecriture de suivi, le dossier l annonce',[code(await vente.addPayment(id,'a',0n,pay(1000n))),code(await logi.setStep(id,0n,3n,true,'')),blk((await SF(vente,id)).allowed.addPayment)].join(','),'notSold,notSold,notSold')}

  // ===== Prestataire, agence suspendue, registre arrete =====
  ok(await prop.setProvider(prov.account,0n,'Prestataire Fictif',[{visa:null}],true));
  const visa=ok(await C(prov.key).createOffer(sP,'visa',{kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa Essai',about:'fictif',departure:[],return:[],depositXaf:[],options:[opt('Visa',[],[prix(null,100_000n)])]}));const vv=ok(await C(prov.key).publishOffer(visa,1n));await settle(21_000);
  const rp=ok(await C(p3.key).reserve('visa',{offer:visa,option:1n,offerVersion:vv,beds:[],travelers:T('VISA','H'),couples:0,contact:'+236 70 00 00 09',note:''}));ok(await C(prov.key).markSold(rp,1n,0n));
  {const a=code(await C(prov.key).addPayment(rp,'p',0n,pay(40_000n))),f=await SF(C(prov.key),rp);
   ok(await prop.setProvider(prov.account,1n,'Prestataire Fictif',[{visa:null}],false));
   test('S-56','Prestataire sans equipe : il note lui-meme, lit son dossier avec les pieces ; desactive : tout est refuse ; une agence ne lit pas son dossier',[a,f.docs.length,f.ledger.paidXaf,code(await C(prov.key).addPayment(rp,'q',1n,pay(1000n))),code(await C(prov.key).sellerFile(rp)),code(await chef.sellerFile(rp))].join(','),'ok,1,40000,suspended,suspended,forbidden')}
  ok(await e.setHold(A,true,ok(await e.agency(A)).version));
  {const g=[code(await vente.addPayment(r1,'s',0n,pay(1000n))),code(await chef.reversePayment(r1,1n,0n,'x')),code(await dossiers.setDocState(r1,0n,0n,1n,{received:null},'')),code(await logi.setStep(r1,0n,3n,true,'')),code(await logi.createRoom(o1,'s',ch(hM,'S',2))),code(await logi.assignBed(D2,1n,r1,0n,0n,1)),code(await vente.sellerFile(r1)),code(await compta.dashboard(sA)),code(await C(p1.key).myFile(r1))];
   test('S-57','Agence suspendue : toutes les ecritures et lectures de suivi du vendeur sont refusees ; le pelerin lit toujours son dossier',g.join(','),'suspended,suspended,suspended,suspended,suspended,suspended,suspended,suspended,ok')}
  ok(await e.setHold(A,false,ok(await e.agency(A)).version));
  {const g=await SF(vente,r1);await pic.stopCanister({canisterId:reg,sender:owner});
   const r=[code(await vente.addPayment(r1,'panne',g.ledger.version,pay(1000n))),code(await vente.sellerFile(r1)),code(await C(p1.key).myFile(r1)),code(await logi.assignBed(D2,1n,r1,0n,0n,1)),code(await anonyme.verifyReceipt(g.ledger.payments[0].receipt))];
   await pic.startCanister({canisterId:reg,sender:owner});await settle(21_000);const h=await SF(vente,r1);
   test('S-58','Registre arrete : droits inverifiables, rien n est ecrit ni rendu ; la verification publique d un recu repond toujours ; au retour, le dossier est intact et la meme cle aboutit',[r.join('+'),h.ledger.version===g.ledger.version,h.ledger.payments.length===g.ledger.payments.length,code(await vente.addPayment(r1,'panne',h.ledger.version,pay(1000n)))].join(' | '),'registry+registry+registry+registry+ok | true | true | ok')}

  // ===== Mise a jour du service, donnees conservees =====
  {const a=J(await SF(chef,r1))+J(await MF(p1,r1))+J(await lot())+J(ok(await C(p1.key).myBox(0n,50n)));for(let i=0;i<6;i++)await pic.tick();
   await pic.upgradeCanister({canisterId:com,sender:owner,wasm:comW,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});await settle(21_000);
   const b=J(await SF(chef,r1))+J(await MF(p1,r1))+J(await lot())+J(ok(await C(p1.key).myBox(0n,50n)));
   test('S-59','Mise a jour du service : dossiers, versements, recus, chambres et boite conserves a l identique',a===b,true)}
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
