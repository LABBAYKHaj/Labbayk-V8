'use strict';
// Service Commerce, LOT 3b (contrat gele contrat/Commerce-lot3b.did) — parties 2 a 4 : cloture des reclamations, versements lus sous reclamation,
// reclamation du vendeur, agrement Hajj, compteurs du proprietaire.
// DEUX canisters reels sous PocketIC : le registre R4 et Commerce. Identites, agences, hotels, offres, voyageurs, reclamations et agrements fictifs.
// node essais/commerce-lot3b-dossiers.cjs [--wasm=chemin]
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
  const ps=[];for(let i=0;i<7;i++)ps.push(await person(70+10*i));const [p1,p2,p3,p4,p5,p6,p7]=ps;
  const OV=async(o=o1,who=chef,s=sA)=>ok(await who.sellerOffers(s,0n,50n)).items.find(x=>x.id===o).version;
  const T=(tag,genres)=>genres.split('').map((g,i)=>({name:'MARQUEUR-'+tag+'-'+(i+1),gender:g==='H'?{man:null}:{woman:null}}));
  const dem=async(tag,offer=o1,option=2n,who=chef,s=sA)=>({offer,option,offerVersion:await OV(offer,who,s),beds:[],travelers:T(tag,'H'),couples:0,contact:'+236 70 00 00 01',note:''});
  const reserver=async(k,key,offer=o1,option=2n,who=chef,s=sA)=>ok(await C(k.key).reserve(key,await dem(key.toUpperCase(),offer,option,who,s)));
  const RV=async(k,id)=>ok(await C(k.key).myReservation(id));
  const ns=ms=>BigInt(ms)*1000000n;const cles=x=>Object.keys(x).sort().join(',');
  const droit=async(k,id)=>{const r=await C(k.key).claimRight(id);if(!('ok' in r))return code(r);return (r.ok.open.length?Object.keys(r.ok.open[0])[0]:'permis')+'/'+(r.ok.until.length?'echeance':'sans')};
  const jpg=(b=>{b.set([0xFF,0xD8,0xFF]);return b})(new Uint8Array(600));
  const SECRET='TEXTE-SECRET-DU-PELERIN',SECRETV='TEXTE-SECRET-DU-VENDEUR';

  const r1=await reserver(p1,'r1');ok(await vente.markSold(r1,1n,50_000n));const r2=await reserver(p2,'r2');const r3=await reserver(p3,'r3');ok(await vente.markSold(r3,1n,0n));const r4=await reserver(p4,'r4');ok(await vente.markSold(r4,1n,0n));

  // ===== Reclamation du pelerin : droit, cloture, vues par destinataire =====
  test('R-1','Droit de reclamer avant toute reclamation : permis, sans echeance ; la reservation d un autre est introuvable ; anonyme arrete au filtre',
   [await droit(p1,r1),await droit(p2,r1),code(await anonyme.claimRight(r1))].join(' | '),'permis/sans | notFound | filtre');
  test('R-2','Sans reclamation ouverte : cloture refusee (noClaim), versements refuses au proprietaire (noClaim) ; un chef d agence ne clot ni ne lit ; conclusion vide refusee ; reservation inconnue introuvable',
   [code(await prop.closeClaim(r1,2n,'Conclusion')),code(await prop.claimLedger(r1)),code(await chef.closeClaim(r1,2n,'Conclusion')),code(await chef.claimLedger(r1)),code(await prop.closeClaim(r1,2n,'')),code(await prop.closeClaim(9999n,1n,'Conclusion')),code(await prop.claimLedger(9999n))].join(','),'noClaim,noClaim,forbidden,forbidden,invalid,notFound,notFound');
  ok(await C(p1.key).openClaim(r1,(await RV(p1,r1)).version,SECRET));
  {const l=ok(await prop.claimLedger(r1));
   test('R-3','Reclamation ouverte : le droit lu dit « deja ouverte » ; le proprietaire lit les versements de CETTE reservation (total, paye, la ligne saisie a « Vendu ») ; pas ceux d une reservation sans reclamation',
    [await droit(p1,r1),l.totalXaf,l.paidXaf,l.dueXaf,l.payments.length,l.payments[0].atSale,code(await prop.claimLedger(r3))].join(' | '),'alreadyOpen/sans | 200000 | 50000 | 150000 | 1 | true | noClaim')}
  const v1=(await RV(p1,r1)).version;
  test('R-4','Cloture : version perimee refusee ; conclusion de 1 001 signes refusee ; cloture acceptee, la version de la reservation avance ; la refaire est refusee (closed), quelle que soit la version',
   [code(await prop.closeClaim(r1,v1-1n,'Conclusion')),code(await prop.closeClaim(r1,v1,'x'.repeat(1001))),J(await prop.closeClaim(r1,v1,'Acompte confirme par l agence (fictif)')),code(await prop.closeClaim(r1,v1+1n,'Encore')),code(await prop.closeClaim(r1,v1,'Encore'))].join(' | '),'stale | invalid | '+J({ok:v1+1n})+' | closed | closed');
  test('R-5','Apres la cloture, la lecture exceptionnelle du proprietaire cesse : dossier, versements et liste des reclamations ouvertes ; la reservation du pelerin n a plus de reclamation ouverte',
   [code(await prop.claimReservation(r1)),code(await prop.claimLedger(r1)),ok(await prop.claims(0n,50n)).total,(await RV(p1,r1)).claim.length].join(','),'forbidden,noClaim,0,0');
  {const m=ok(await C(p1.key).myClosedClaims(r1,0n,50n)),s=ok(await vente.sellerClosedClaims(sA,0n,50n)),a=ok(await prop.closedClaims(0n,50n));
   test('R-6','Dossier clos, trois vues : le pelerin relit son texte et la conclusion ; l agence et le proprietaire lisent la conclusion SANS le texte du pelerin',
    [m.total+'/'+s.total+'/'+a.total,m.items[0].text===SECRET,m.items[0].conclusion,cles(s.items[0]),cles(a.items[0]),J(s).includes(SECRET),J(a).includes(SECRET),s.items[0].conclusion===a.items[0].conclusion].join(' | '),
    '1/1/1 | true | Acompte confirme par l agence (fictif) | closedAt,code,conclusion,id,openedAt,reservation | closedAt,code,conclusion,id,openedAt,reservation,seller | false | false | true')}
  test('R-7','Dossiers clos : un autre pelerin, une autre agence, un chef (liste du proprietaire) et un anonyme ne lisent rien',
   [code(await C(p2.key).myClosedClaims(r1,0n,50n)),code(await autre.sellerClosedClaims(sA,0n,50n)),code(await chef.closedClaims(0n,50n)),code(await anonyme.myClosedClaims(r1,0n,50n))].join(','),'notFound,forbidden,forbidden,filtre');
  {const c=ok(await C(p1.key).claimRight(r1));const m=ok(await C(p1.key).myClosedClaims(r1,0n,50n)).items[0];
   test('R-8','Apres une cloture : nouvelle reclamation permise, echeance = cloture + 30 jours',[c.open.length,c.until[0]-m.closedAt===ns(30*day)].join(','),'0,true')}
  ok(await C(p1.key).openClaim(r1,(await RV(p1,r1)).version,'Seconde reclamation (fictive)'));
  ok(await prop.closeClaim(r1,(await RV(p1,r1)).version,'Seconde conclusion (fictive)'));
  test('R-9','Une reclamation close ne se rouvre pas : la seconde est un nouveau dossier ; le pelerin lit les deux, le plus recent d abord',
   (m=>m.total+'/'+m.items.map(x=>x.conclusion).join('+')+'/'+(m.items[0].id!==m.items[1].id))(ok(await C(p1.key).myClosedClaims(r1,0n,50n))),'2/Seconde conclusion (fictive)+Acompte confirme par l agence (fictif)/true');
  // Verrou de la preuve : pose par la reclamation, leve par la cloture (demande jamais vendue).
  ok(await C(p2.key).setProof(r2,(await RV(p2,r2)).version,'image/jpeg',jpg));ok(await C(p2.key).openClaim(r2,(await RV(p2,r2)).version,'Reclamation sur demande (fictive)'));
  {const bloque=code(await C(p2.key).removeProof(r2,(await RV(p2,r2)).version));const lu=code(await prop.proof(r2));
   ok(await prop.closeClaim(r2,(await RV(p2,r2)).version,'Conclusion sur demande (fictive)'));
   test('R-10','Preuve de paiement : figee et lisible du proprietaire pendant la reclamation ; apres la cloture il ne la lit plus, et le pelerin peut la retirer',
    [bloque,lu,code(await prop.proof(r2)),code(await C(p2.key).removeProof(r2,(await RV(p2,r2)).version))].join(','),'invalid,ok,forbidden,ok')}

  // ===== Reclamation du vendeur =====
  test('K-1','Ouvrir : le Chef seul pour l agence — Commercial refuse, autre agence refusee, reservation inconnue refusee de la meme facon ; texte vide et cle vide refuses ; anonyme arrete au filtre',
   [code(await vente.openSellerCase(r3,'k1',SECRETV)),code(await autre.openSellerCase(r3,'k1',SECRETV)),code(await chef.openSellerCase(9999n,'k1',SECRETV)),code(await chef.openSellerCase(r3,'k1','')),code(await chef.openSellerCase(r3,'',SECRETV)),code(await anonyme.openSellerCase(r3,'k1',SECRETV))].join(','),'forbidden,forbidden,forbidden,invalid,invalid,filtre');
  const k1=ok(await chef.openSellerCase(r3,'k1',SECRETV));
  test('K-2','Rejeu : meme cle et meme contenu, meme dossier ; meme cle, autre texte, conflit ; un seul dossier existe',
   [ok(await chef.openSellerCase(r3,'k1',SECRETV))===k1,code(await chef.openSellerCase(r3,'k1','Autre texte')),ok(await chef.mySellerCases(sA,0n,50n)).total].join(','),'true,conflict,1');
  const avis0=J(ok(await C(p3.key).caseNotices(r3)));
  test('K-3','Le pelerin concerne ne recoit qu une date par dossier : ni numero, ni etat, ni texte ; un autre pelerin et un anonyme, rien',
   [(n=>n.length+'/'+cles(n[0]))(ok(await C(p3.key).caseNotices(r3))),avis0.includes(SECRETV),ok(await C(p1.key).caseNotices(r1)).length,code(await C(p1.key).caseNotices(r3)),code(await anonyme.caseNotices(r3))].join(' | '),'1/at | false | 0 | notFound | filtre');
  {const l=ok(await chef.mySellerCases(sA,0n,50n));
   test('K-4','Le Chef relit son dossier (texte, version, ouvert) ; Commercial et autre agence refuses',
    [cles(l.items[0]),l.items[0].text===SECRETV,l.items[0].version,l.items[0].closedAt.length,code(await vente.mySellerCases(sA,0n,50n)),code(await autre.mySellerCases(sA,0n,50n))].join(' | '),'at,closedAt,code,conclusion,id,reservation,text,version | true | 1 | 0 | forbidden | forbidden')}
  {const l=ok(await prop.sellerCases(true,0n,50n));const t=J(l);
   test('K-5','Le proprietaire lit le dossier du vendeur : texte, vendeur, etat de la reservation ; ni voyageur, ni contact ; la liste des dossiers clos est vide ; un chef ne lit pas cette liste',
    [l.total,cles(l.items[0]),Object.keys(l.items[0].status)[0],/MARQUEUR|\+236/.test(t),ok(await prop.sellerCases(false,0n,50n)).total,code(await chef.sellerCases(true,0n,50n))].join(' | '),'1 | at,closedAt,code,conclusion,id,reservation,seller,status,text,version | sold | false | 0 | forbidden')}
  {const l0=ok(await prop.sellerCases(true,0n,50n));const r6=await reserver(p2,'rk6');ok(await chef.openSellerCase(r6,'k6','Dossier sur une demande (fictif)'));const l1=ok(await prop.sellerCases(true,0n,50n));
   ok(await C(p2.key).cancelReservation(r6,1n,'Annulation fictive'));const l2=ok(await prop.sellerCases(true,0n,50n));const st=l=>Object.keys(l.items.find(x=>x.reservation===r6).status)[0];
   ok(await prop.closeSellerCase(l2.items.find(x=>x.reservation===r6).id,1n,'Conclu (fictif)'));
   test('K-5b','Dossiers des vendeurs : l etat affiche suit la reservation (demande puis annulee), et le repere de la liste change avec lui, sans nouveau dossier',[st(l1),st(l2),l2.total===l1.total,l2.anchor!==l1.anchor,l1.anchor!==l0.anchor].join(','),'reserved,cancelled,true,true,true')}
  test('K-6','Une reclamation du vendeur n ouvre RIEN au proprietaire : ni le dossier de la reservation, ni la preuve, ni les versements ; le pelerin garde son droit de reclamer, sans echeance',
   [code(await prop.claimReservation(r3)),code(await prop.proof(r3)),code(await prop.claimLedger(r3)),await droit(p3,r3)].join(','),'forbidden,forbidden,noClaim,permis/sans');
  test('K-7','Clore : chef refuse ; conclusion vide refusee ; dossier inconnu introuvable ; version perimee refusee ; cloture acceptee (version 2) ; la refaire est refusee (closed)',
   [code(await chef.closeSellerCase(k1,1n,'Conclusion')),code(await prop.closeSellerCase(k1,1n,'')),code(await prop.closeSellerCase(9999n,1n,'Conclusion')),code(await prop.closeSellerCase(k1,9n,'Conclusion')),J(await prop.closeSellerCase(k1,1n,'Dossier vendeur conclu (fictif)')),code(await prop.closeSellerCase(k1,2n,'Encore'))].join(' | '),'forbidden | invalid | notFound | stale | '+J({ok:2n})+' | closed');
  test('K-8','Apres la cloture : la vue du pelerin est IDENTIQUE a celle d avant ; le Chef lit la conclusion ; le dossier passe de la liste ouverte a la liste close du proprietaire',
   [J(ok(await C(p3.key).caseNotices(r3)))===avis0,ok(await chef.mySellerCases(sA,0n,50n)).items.find(x=>x.id===k1).conclusion[0],ok(await prop.sellerCases(true,0n,50n)).total+'/'+ok(await prop.sellerCases(false,0n,50n)).total].join(' | '),'true | Dossier vendeur conclu (fictif) | 0/2');
  {const k='sellerCases.openPerSeller';const v=(await anonyme.settings()).find(x=>x.key===k);ok(await prop.setSetting(k,v.version,1n));
   const k2=ok(await chef.openSellerCase(r4,'k2','Second dossier (fictif)'));
   test('K-9','Nombre de dossiers ouverts par vendeur (reglage a 1) : un second dossier ouvert est refuse (limit) ; apres la cloture du premier, il passe',
    [code(await chef.openSellerCase(r1,'k3','Troisieme dossier (fictif)')),await prop.closeSellerCase(k2,1n,'Conclu (fictif)').then(async()=>code(await chef.openSellerCase(r1,'k3','Troisieme dossier (fictif)')))].join(','),'limit,ok');
   ok(await prop.setSetting(k,v.version+1n,20n))}
  // Prestataire : il agit pour lui-meme.
  ok(await prop.setProvider(prov.account,0n,'Prestataire Fictif',[{visa:null}],true));const pr=C(prov.key);
  const oV=ok(await pr.createOffer(sP,'visa',{kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa Essai',about:'fictif',departure:[],return:[],depositXaf:[],options:[opt('Visa seul',[],[prix(null,50_000n)])]}));ok(await pr.publishOffer(oV,1n));await settle(21_000);
  const r5=await reserver(p5,'r5',oV,1n,pr,sP);
  test('K-10','Le prestataire ouvre son propre dossier et le relit ; le chef d une agence ne peut ni l ouvrir ni le lire a sa place',
   [code(await pr.openSellerCase(r5,'kp','Dossier du prestataire (fictif)')),ok(await pr.mySellerCases(sP,0n,50n)).total,code(await chef.openSellerCase(r5,'kc','x')),code(await chef.mySellerCases(sP,0n,50n)),ok(await C(p5.key).caseNotices(r5)).length].join(','),'ok,1,forbidden,forbidden,1');

  // ===== Agrement Hajj =====
  const AGR={country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231};
  const etat=async(who=chef)=>{const r=await who.sellerHajjApproval(A);if(!('ok' in r))return code(r);return 'v'+r.ok.version+'/'+(r.ok.approval.length?(r.ok.approval[0].expired?'echu':'en cours')+' '+r.ok.approval[0].validUntil:'aucun')};
  const publicH=async()=>{const r=await anonyme.hajjApproval(A);return 'ok' in r?(r.ok.length?cles(r.ok[0]):'aucun'):code(r)};
  const profilH=async()=>ok(await chef.sellerSheet(sA)).profile.hajjApproved;
  const catalogue=async()=>ok(await anonyme.publicOffers({kind:[],rubric:[],seller:[],city:[]},0n,50n)).items.map(x=>Object.keys(x.kind)[0]).sort().join('+');
  test('H-1','L ancienne voie n accorde plus rien : setHajjApproved(…, vrai) rend « invalid » au proprietaire, sans effet ; version toujours 0, aucun agrement',
   [J(await prop.setHajjApproved(A,0n,true)),await etat(),await etat(prop),await publicH(),await profilH()].join(' | '),J({err:{invalid:'approval'}})+' | v0/aucun | v0/aucun | aucun | false');
  test('H-2','Saisie refusee : pays en minuscules, pays de trois lettres, autorite vide, numero vide, saison 1300, date impossible, echeance deja passee',
   (await Promise.all([{country:'cf'},{country:'CAF'},{authority:''},{number:''},{season:1300},{validUntil:20270230},{validUntil:20261231}].map(async x=>code(await prop.setHajjApproval(A,0n,{...AGR,...x}))))).join(','),'invalid,invalid,invalid,invalid,invalid,invalid,invalid');
  test('H-3','Accorder : refuse a un chef et a un anonyme ; agence inconnue introuvable ; version perimee refusee ; octroi accepte, version 1',
   [code(await chef.setHajjApproval(A,0n,AGR)),code(await anonyme.setHajjApproval(A,0n,AGR)),code(await prop.setHajjApproval(9999n,0n,AGR)),code(await prop.setHajjApproval(A,5n,AGR)),J(await prop.setHajjApproval(A,0n,AGR))].join(' | '),'forbidden | filtre | notFound | stale | '+J({ok:1n}));
  test('H-4','Agrement en cours : lu par l agence et par le proprietaire, refuse a une autre agence ; vue publique sans date d enregistrement ni numero d agence ; le profil dit « agreee »',
   [await etat(),await etat(prop),await etat(autre),await publicH(),await profilH(),ok(await chef.sellerSheet(sA)).hajjVersion].join(' | '),'v1/en cours 20281231 | v1/en cours 20281231 | forbidden | authority,country,number,season,validUntil | true | 1');
  const hajj={kind:{hajj:null},rubric:{package:null},tier:[{vip:null}],title:'Hajj Essai VIP',about:'fictif',departure:[20270520],return:[20270615],depositXaf:[],options:[{id:[],optionLabel:'Paire',hotels:[hM,hD],prices:[prix(null,4_000_000n)],bedsMax:[4]}]};
  const oH=ok(await vente.createOffer(sA,'hajj',hajj));ok(await vente.setPlaces(oH,hM,1n,10n));ok(await vente.setPlaces(oH,hD,1n,10n));ok(await vente.publishOffer(oH,1n));await settle(21_000);
  const rh1=await reserver(p6,'rh1',oH,1n),rh2=await reserver(p7,'rh2',oH,1n),rh0=await reserver(p4,'rh0',oH,1n);ok(await vente.markSold(rh0,1n,0n));
  test('H-5','Offre Hajj publiee et au catalogue ; une vente Hajj est faite',[await catalogue(),Object.keys((await RV(p4,rh0)).status)[0]].join(' | '),'hajj+omra+omra+omra | sold');
  test('H-6','Retrait par l ancienne voie, jamais empeche : version 2, detail efface, plus de vue publique, profil « non agreee », offre Hajj sortie du catalogue ; l Omra n est pas touchee',
   [J(await prop.setHajjApproved(A,1n,false)),await etat(),await publicH(),await profilH(),await settle(21_000).then(catalogue)].join(' | '),J({ok:2n})+' | v2/aucun | aucun | false | omra+omra+omra');
  test('H-7','A18 : agrement retire, la demande Hajj en attente est gardee ; « Vendu » est refuse (hajjNotApproved) ; la vente Hajj deja faite n est pas touchee ; une vente Omra passe',
   [code(await vente.markSold(rh1,1n,0n)),Object.keys((await RV(p6,rh1)).status)[0],Object.keys((await RV(p4,rh0)).status)[0],code(await vente.markSold(r2,(await RV(p2,r2)).version,0n))].join(','),'hajjNotApproved,reserved,sold,ok');
  const hajjMaj=x=>({...hajj,...x,options:[{...hajj.options[0],id:[1n]}]});
  test('H-7b','Le vendeur change le genre de l offre en Omra : la demande reservee comme Hajj reste refusee a « Vendu » (le bon fige fait foi), et reste une demande',
   [code(await vente.updateOffer(oH,await OV(oH),hajjMaj({kind:{omra:null},rubric:{lodging:null},tier:[]}))),code(await vente.markSold(rh1,1n,0n)),Object.keys((await RV(p6,rh1)).status)[0]].join(','),'ok,hajjNotApproved,reserved');
  test('H-8','Nouvelle attribution apres retrait : la version se lit dans la reponse vide (2) ; une version perimee est refusee par les deux methodes ; octroi accepte (3) ; « Vendu » repasse',
   [code(await prop.setHajjApproval(A,1n,AGR)),code(await prop.setHajjApproved(A,1n,false)),J(await prop.setHajjApproval(A,2n,AGR)),await etat(),await vente.updateOffer(oH,await OV(oH),hajjMaj({})).then(async u=>code(u)+'/'+code(await vente.markSold(rh1,1n,0n)))].join(' | '),'stale | stale | '+J({ok:3n})+' | v3/en cours 20281231 | ok/ok');
  test('H-9','Renouvellement par la meme voie : le compteur avance (4), l echeance change ; le retrait reste possible ensuite avec cette version',
   [J(await prop.setHajjApproval(A,3n,{...AGR,number:'AGR-FICTIF-002',validUntil:20270110})),await etat()].join(' | '),J({ok:4n})+' | v4/en cours 20270110');
  {const toutes=ok(await chef.sellerOffers(sA,0n,50n)).items.filter(x=>'published' in x.status);for(const x of toutes)ok(await vente.suspendOffer(x.id,x.version));
   const ferme=[await publicH(),code(await anonyme.sellerProfile(sA))].join('/');
   for(const x of toutes)ok(await vente.resumeOffer(x.id,await OV(x.id)));const rouvert=[await publicH(),code(await anonyme.sellerProfile(sA))].join('/');await settle(21_000);
   test('H-9b','Agence agreee sans aucune offre publiee : l agrement public se ferme avec le profil, tout de suite ; offre remise, il revient avec lui',[ferme,rouvert].join(' | '),'aucun/notFound | authority,country,number,season,validUntil/ok')}
  test('H-10','Prestataire : jamais d agrement Hajj ; la lecture publique ne rend rien pour un numero qui n est pas une agence agreee',[(r=>'ok' in r?r.ok.length:code(r))(await anonyme.hajjApproval(Bg))].join(','),'0');

  // ===== Echeances : 31 jours plus tard =====
  {const avant=J(ok(await C(p4.key).myReservation(rh0)));await settle(31*day);await settle(21_000);
   test('H-11','Agrement echu (dernier jour valide : 10 janvier) : l agence et le proprietaire le lisent « echu », version inchangee ; plus de vue publique ; profil « non agreee » ; offre Hajj sortie du catalogue',
    [await etat(),await etat(prop),await publicH(),await profilH(),await catalogue()].join(' | '),'v4/echu 20270110 | v4/echu 20270110 | aucun | false | omra+omra+omra');
   test('H-12','Agrement echu : « Vendu » refuse sur la demande Hajj en attente, qui reste annulable par le pelerin ; la vente Hajj deja faite est inchangee',
    [code(await vente.markSold(rh2,1n,0n)),code(await C(p7.key).cancelReservation(rh2,1n,'Agrement echu (fictif)')),J(ok(await C(p4.key).myReservation(rh0)))===avant].join(','),'hajjNotApproved,ok,true')}
  test('R-11','Plus de 30 jours apres la derniere cloture : le droit lu dit « trop tard » avec l echeance ; openClaim est refuse (forbidden) ; une reservation jamais reclamee garde son droit sans echeance',
   [await droit(p1,r1),code(await C(p1.key).openClaim(r1,(await RV(p1,r1)).version,'Trop tard (fictif)')),await droit(p3,r3),code(await C(p3.key).openClaim(r3,(await RV(p3,r3)).version,'Premiere reclamation (fictive)'))].join(' | '),'tooLate/echeance | forbidden | permis/sans | ok');

  // ===== Compteurs du proprietaire =====
  test('Z-1','Compteurs : refuses a un chef et a un anonyme ; le proprietaire lit des nombres, aucune donnee personnelle',
   [code(await chef.careStatus()),code(await anonyme.careStatus()),(s=>[s.reviews,s.hiddenReviews,s.reviewReports,s.openClaims,s.closedClaims,s.openSellerCases,s.closedSellerCases,s.hajjApprovals,s.hajjExpired].join('/'))(ok(await prop.careStatus()))].join(' | '),'forbidden | filtre | 0/0/0/1/3/2/3/0/1');

  // ===== Mise a jour du service, donnees conservees =====
  {const lire=async()=>J(ok(await C(p1.key).myClosedClaims(r1,0n,50n)))+J(ok(await prop.closedClaims(0n,50n)))+J(ok(await prop.sellerCases(true,0n,50n)))+J(ok(await prop.sellerCases(false,0n,50n)))+J(ok(await chef.mySellerCases(sA,0n,50n)))+J(ok(await C(p3.key).caseNotices(r3)))+await etat()+J(ok(await prop.careStatus()))+await droit(p1,r1);
   const a=await lire();for(let i=0;i<6;i++)await pic.tick();
   await pic.upgradeCanister({canisterId:com,sender:owner,wasm:comW,arg:IDL.encode([IDL.Principal],[reg]),upgradeModeOptions:{wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]}});await settle(21_000);
   test('Z-2','Mise a jour du service : dossiers clos, dossiers du vendeur, agrement, compteurs et droits conserves a l identique ; le rejeu d une ouverture rend toujours le meme dossier',[a===await lire(),ok(await chef.openSellerCase(r3,'k1',SECRETV))===k1].join(','),'true,true')}
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
