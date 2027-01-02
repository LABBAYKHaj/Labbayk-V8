'use strict';
// Service Commerce, lot 1 : journal a deux quotas (constat S2 de la revue de securite). MEME code que le service, compile ici dans une
// copie d'essai jamais livree (trois bancs) : capacites reduites (5 evenements ordinaires, 4 de l'administration, 3 des moyens de paiement) et une lecture d'essai du journal, absente du service.
// Registre factice. Identites et donnees fictives. node essais/commerce-lot1-journal.cjs [--src=chemin/Commerce.mo]
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const srcP=process.argv.find(x=>x.startsWith('--src='))?.slice(6)||path.join(B,'Commerce/src/Commerce.mo');
const comIdl=require(path.join(B,'Commerce/build/Commerce.idl.cjs')).idlFactory;
const SUB=[
 ['MAX_EVENTS : Nat = 20_000;','MAX_EVENTS : Nat = 5;'],['MAX_SENSITIVE : Nat = 5_000;','MAX_SENSITIVE : Nat = 4;'],['MAX_PAYMENT : Nat = 20_000;','MAX_PAYMENT : Nat = 3;'],
 ['MAX_READS : Nat = 20_000;','MAX_READS : Nat = 0;'],   // budget des lectures du proprietaire (lot 2) : hors de ce banc du lot 1, mis a zero pour que la capacite affichee reste 5 + 4 + 3
 ['#addHotelPhoto : Any;','#essaiJournal : Any; #addHotelPhoto : Any;'],['#settings _ or #hello _','#essaiJournal _ or #settings _ or #hello _'],
 ['      {key = d.0; value; min = d.1; max = d.2; default = d.3; version} }) };\n','      {key = d.0; value; min = d.1; max = d.2; default = d.3; version} }) };\n'+
  '  public query func essaiJournal() : async {lines : [{who : Principal; what : Text; subject : Nat; sensitive : Bool}]; ordinary : Nat; sensitive : Nat; payment : Nat; authors : [{seller : Text; by : ?Principal; version : Nat; dated : Bool; at : Int}]; days : [(Text, Int, Nat)]} {\n'+
  '    {lines = Array.map<Event, {who : Principal; what : Text; subject : Nat; sensitive : Bool}>(Iter.toArray(Map.values(journal)), func(e : Event) : {who : Principal; what : Text; subject : Nat; sensitive : Bool} { {who = e.who; what = e.what; subject = e.subject; sensitive = e.sensitive} });\n'+
  '     ordinary = ordinaryEvents; sensitive = sensitiveEvents; payment = paymentEvents;\n'+
  '     authors = Array.map<(Text, SellerRow), {seller : Text; by : ?Principal; version : Nat; dated : Bool; at : Int}>(Iter.toArray(Map.entries(sellers)), func(x : (Text, SellerRow)) : {seller : Text; by : ?Principal; version : Nat; dated : Bool; at : Int} { {seller = x.0; by = x.1.paymentBy; version = x.1.version; dated = x.1.paymentAt > 0; at = x.1.paymentAt} });\n'+
  '     days = Array.map<(Text, (Int, Nat)), (Text, Int, Nat)>(Iter.toArray(Map.entries(payDays)), func(x : (Text, (Int, Nat))) : (Text, Int, Nat) { (x.0, x.1.0, x.1.1) })} };\n'],
];
const etat=IDL.Variant({active:IDL.Null,closed:IDL.Null,expired:IDL.Null,pending:IDL.Null,suspended:IDL.Null});
const facIdl=({IDL})=>IDL.Service({setState:IDL.Func([etat],[],[]),holdNext:IDL.Func([],[],[]),holdNextAccount:IDL.Func([],[],[]),release:IDL.Func([],[],[]),isHolding:IDL.Func([],[IDL.Bool],['query'])});
const lecIdl=({IDL})=>IDL.Service({essaiJournal:IDL.Func([],[IDL.Record({lines:IDL.Vec(IDL.Record({who:IDL.Principal,what:IDL.Text,subject:IDL.Nat,sensitive:IDL.Bool})),ordinary:IDL.Nat,sensitive:IDL.Nat,payment:IDL.Nat,
 authors:IDL.Vec(IDL.Record({seller:IDL.Text,by:IDL.Opt(IDL.Principal),version:IDL.Nat,dated:IDL.Bool,at:IDL.Int})),days:IDL.Vec(IDL.Tuple(IDL.Text,IDL.Int,IDL.Nat))})],['query'])});
const P=n=>{const b=new Uint8Array(32);b[0]=n;b[3]=6;return Principal.selfAuthenticating(b)};
const admin=P(2),owner=P(1),chef=P(10),prest=P(11),t0=Date.parse('2027-01-01T00:00:00Z');
const NOM=new Map([[admin.toText(),'proprietaire'],[chef.toText(),'chef'],[prest.toText(),'prestataire']]);
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?v+'n':v);
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];
const ok=r=>{if(!(r&&'ok' in r))throw new Error('preparation : '+J(r));return r.ok};
let pass=0,fail=0;const test=(id,label,value,expected)=>{const g=String(value)===String(expected);g?pass++:fail++;console.log((g?'PASS ':'FAIL ')+id+' '+label+' → '+String(value)+(g?'':' (attendu '+expected+')'))};
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'commerce-journal-'));
 let v=fs.readFileSync(srcP,'utf8');for(const [a,b] of SUB){if(v.split(a).length!==2)throw new Error('texte de la copie d essai introuvable ou multiple : '+a);v=v.replace(a,b)}
 fs.writeFileSync(path.join(tmp,'Commerce.mo'),v);
 cp.execFileSync(process.execPath,[path.join(B,'build.cjs'),'Commerce',path.join(tmp,'Commerce.mo'),tmp],{stdio:['ignore','ignore','inherit']});
 // REGISTRE_FACTICE_WASM : module du registre factice deja compile (rejeu des fautes) ; sinon il est compile ici.
 if(!process.env.REGISTRE_FACTICE_WASM)cp.execFileSync(process.execPath,[path.join(B,'build.cjs'),'RegistreFactice',path.join(__dirname,'registre-factice/RegistreFactice.mo'),tmp],{stdio:['ignore','ignore','inherit']});
 const server=await PocketIcServer.start();let pic;
 try{
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  const reg=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:reg,wasm:process.env.REGISTRE_FACTICE_WASM||path.join(tmp,'RegistreFactice.wasm'),arg:IDL.encode([IDL.Principal],[admin])});
  const poser=async()=>{const c=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:c,wasm:path.join(tmp,'Commerce.wasm'),arg:IDL.encode([IDL.Principal],[reg])});return c};
  const F=pic.createActor({canisterId:reg,idlFactory:facIdl});F.setPrincipal(owner);
  const champs=new Map(comIdl({IDL})._fields),f=champs.get('setPaymentInfo');
  const banc=async()=>{const com=await poser();for(let i=0;i<10;i++)await pic.tick();
   const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return a};const L=pic.createActor({canisterId:com,idlFactory:lecIdl});
   const A=C(admin),k=C(chef),p=C(prest);
   const st=async()=>(s=>s.events+'/'+s.eventsMax+' omis '+s.unlogged)(ok(await A.status()));
   const jr=async()=>{const j=await L.essaiJournal();return {...j,txt:j.lines.map(l=>l.what+' par '+(NOM.get(l.who.toText())||'?')+' sujet '+l.subject+(l.sensitive?' sensible':'')),cpt:j.ordinary+'+'+j.sensitive+'+'+j.payment,exact:v=>(a=>a.at+'@v'+a.version)(j.authors.find(a=>a.seller===v))+' jour='+(d=>d[2]+'/'+d[1])(j.days.find(d=>d[0]===v)||[0,0n,0n]),
    auteurs:j.authors.map(a=>a.seller+':v'+a.version+':'+(a.by.length?NOM.get(a.by[0].toText())||'?':'personne')+(a.dated?':date':':sans date')).sort().join(' ')}};
   // Deux changements de paiement qui se croisent : le premier est retenu par le registre factice, le second aboutit, puis le premier est relache.
   const croise=async(retenir,qui,args,second)=>{await retenir();const appel=await pic.submitCall({canisterId:com,sender:qui,method:'setPaymentInfo',arg:IDL.encode(f.argTypes,args)});
    let n=0;do{if(++n>50)throw new Error('la premiere ecriture n a jamais atteint le registre');await pic.tick()}while(!(await F.isHolding()));
    const s=J(await second());await F.release();return [J(IDL.decode(f.retTypes,await pic.awaitCall(appel))[0]),s]};
   return {A,k,p,st,jr,croise}};
  const sA={agency:1n},sP={provider:1n};
  const offre={kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa Essai',about:'',departure:[],return:[],depositXaf:[],options:[{id:[],optionLabel:'',hotels:[],prices:[{beds:[],priceXaf:85_000n,breakdown:[]}],bedsMax:[]}]};
  const pay=async(x,s)=>ok(await x.sellerSheet(s)).paymentInfo;const anc=async x=>ok(await x.sellerOffers(sA,0n,1n)).anchor;
  const REFUS=J({err:{unavailable:null}});
 {const {A,k,p,st,jr,croise}=await banc();
  test('J-0','Temoin : journal vide, capacite de la copie d essai 5 ordinaires + 4 administration + 3 paiement',await st(),'0/12 omis 0');
  // ----- Quota ordinaire : cinq evenements, le dernier emplacement compris -----
  const o=ok(await k.createOffer(sA,'o',offre));ok(await k.publishOffer(o,1n));ok(await k.suspendOffer(o,2n));ok(await k.resumeOffer(o,3n));
  const h=ok(await k.createHotel(sA,'h',{name:'Hotel Factice',city:{makkah:null},gps:[],declaredDistanceM:[1200n],about:'fictif'}));
  test('J-1','Le cinquieme evenement ordinaire prend le dernier emplacement ordinaire : cinq lignes, aucune omission',[await st(),(await jr()).ordinary].join(' | '),'5/12 omis 0 | 5');
  test('J-2','Quota ordinaire plein : un retrait d offre reste possible, il n entre pas au journal, l omission est comptee, les reserves ne sont pas entamees',[code(await k.suspendOffer(o,4n)),await st(),(await jr()).cpt].join(' | '),'ok | 5/12 omis 1 | 5+0+0');
  // ----- Budget des moyens de paiement : trace avec auteur et version, jamais le texte -----
  const r3=J(await k.setPaymentInfo(sA,0n,'PAIEMENT-FICTIF-70000001'));const j3=await jr();
  test('J-3','Quota ordinaire plein : le changement des moyens de paiement est trace dans son budget, avec vendeur, version et auteur ; jamais le texte',
   [r3,await st(),j3.txt[j3.txt.length-1],j3.txt.some(t=>t.includes('PAIEMENT'))||J(j3.lines).includes('PAIEMENT'),j3.auteurs].join(' | '),J({ok:1n})+' | 6/12 omis 1 | seller.paymentInfo.a1 par chef sujet 1 sensible | false | a1:v1:chef:date');
  ok(await A.setProvider(1n,0n,'Prestataire Factice',[{visa:null}],true));const pv=(await A.settings()).find(x=>x.key==='places.max').version;ok(await A.setSetting('places.max',pv,500n));ok(await A.blockOffer(o,5n,'Essai de blocage'));ok(await A.unblockOffer(o,6n));
  test('J-4','Agrement d un prestataire, reglage, blocage et deblocage par le proprietaire : traces dans le budget de l administration, maintenant plein',[await st(),(await jr()).cpt,(j=>j.txt.slice(-4).map(t=>t.replace(' par proprietaire','')).join(' ; '))(await jr())].join(' | '),'10/12 omis 1 | 5+4+1 | provider.set sujet 1 sensible ; setting.places.max sujet 500 sensible ; offer.blocked sujet '+o+' sensible ; offer.unblocked sujet '+o+' sensible');
  // ----- Budget de l'administration plein : ce qui EXIGE une trace est refuse, rien ne change ; le budget des paiements n'est pas touche -----
  const v5=(await A.settings()).find(x=>x.key==='places.max');
  const r5=[J(await A.setSetting('places.max',v5.version,600n)),J(await A.setHajjApproval(1n,0n,{country:'CF',authority:'Autorite fictive du Hajj',number:'AGR-FICTIF-001',season:1448,validUntil:20281231})),J(await A.setProvider(1n,1n,'Autre Nom',[{visa:null}],false)),J(await A.setProvider(1n,1n,'Prestataire Factice',[{visa:null},{ticket:null}],true))];
  const e5=[(await A.settings()).find(x=>x.key==='places.max').value,ok(await k.sellerSheet(sA)).profile.hajjApproved,(x=>x.name+':v'+x.version+':'+x.rubrics.length+':'+x.active)(ok(await A.providers(0n,10n)).items[0])];
  test('J-5','Budget de l administration plein : reglage, agrement Hajj, changement de nom et de rubriques d un prestataire sont REFUSES',r5.join(','),[REFUS,REFUS,REFUS,REFUS].join(','));
  test('J-5b','Rien n a change : reglage a 500, pas d agrement Hajj, prestataire intact ; quatre refus comptes pour l alerte, aucune ligne ajoutee',[e5.join(','),await st(),(await jr()).cpt].join(' | '),'500,false,Prestataire Factice:v1:1:true | 10/12 omis 5 | 5+4+1');
  test('J-5c','Le budget des paiements est separe : le chef change encore ses moyens de paiement, trace',[J(await k.setPaymentInfo(sA,1n,'PAIEMENT-FICTIF-70000002')),await st(),(await jr()).cpt].join(' | '),J({ok:2n})+' | 11/12 omis 5 | 5+4+2');
  // ----- Deux changements de paiement pour la DERNIERE place du budget. Le chef est retenu, le prestataire ecrit le premier. -----
  const x6=(await jr()).exact('a1');await pic.advanceTime(7_000);await pic.tick();   // l'heure avance : une ecriture du perdant changerait sa date
  const a6=await anc(k);const [premier,second]=await croise(()=>F.holdNext(),chef,[sA,2n,'PAIEMENT-FICTIF-70000003'],()=>p.setPaymentInfo(sP,0n,'PAIEMENT-FICTIF-70000004'));const j6=await jr();
  test('J-6','Deux changements pour la derniere place : celui qui ecrit le premier (le prestataire) est trace ; le second est REFUSE',[second,premier,await st(),j6.txt[j6.txt.length-1],j6.cpt].join(' | '),J({ok:1n})+' | '+REFUS+' | 12/12 omis 6 | seller.paymentInfo.p1 par prestataire sujet 1 sensible | 5+4+3');
  test('J-6b','Pour le perdant rien n a change : valeur, version, auteur, date ; le compteur de changements n a avance que d une unite (le gagnant) ; un refus de plus, compte une seule fois',
   [await pay(k,sA),j6.auteurs,await anc(k)-a6,J(await k.setPaymentInfo(sA,2n,'PAIEMENT-FICTIF-70000005')),await pay(k,sA),await st()].join(' | '),'PAIEMENT-FICTIF-70000002 | a1:v2:chef:date p1:v1:prestataire:date | 1 | '+REFUS+' | PAIEMENT-FICTIF-70000002 | 12/12 omis 7');
  await pic.advanceTime(3_000);await pic.tick();const y6=(await jr()).exact('a1');
  test('J-6c','Preuve exacte pour le perdant, l heure ayant avance entre les ecritures : date a la nanoseconde, version et compteur du jour identiques avant et apres les deux refus',[y6===x6,/^\d{19}@v2 jour=2\/\d+$/.test(y6)].join(','),'true,true');
  // ----- Journal entierement plein : les retraits de surete passent toujours -----
  const r7=[code(await A.blockOffer(o,7n,'Essai de blocage')),code(await A.setProvider(1n,1n,'Prestataire Factice',[{visa:null}],false)),code(await k.setHotelActive(h,1n,false)),code(await A.setHajjApproved(1n,0n,false))];
  const j7=await jr();
  test('J-7','Journal entierement plein : blocage d une offre, desactivation d un prestataire, d un hotel et retrait d agrement aboutissent ; rien n est ajoute, chaque omission est comptee',
   [r7.join(','),await st(),j7.lines.length,j7.cpt].join(' | '),'ok,ok,ok,ok | 12/12 omis 11 | 12 | 5+4+3');
  const o7=ok(await A.adminOffers({status:[],seller:[]},0n,10n)).items[0],h7=ok(await k.sellerHotels(sA,0n,10n)).items[0];
  test('J-7b','Etats relus apres les retraits : offre bloquee, prestataire inactif, hotel inactif, agrement retire',[Object.keys(o7.status)[0],(x=>x.active+':v'+x.version)(ok(await A.providers(0n,10n)).items[0]),h7.active,ok(await k.sellerSheet(sA)).profile.hajjApproved].join(','),'blocked,false:v2,false,false');
  test('J-7c','Une offre bloquee ne peut pas etre debloquee sans trace : refus, elle reste bloquee',[J(await A.unblockOffer(o,o7.version)),Object.keys(ok(await A.adminOffers({status:[],seller:[]},0n,10n)).items[0].status)[0]].join(','),REFUS+',blocked');
  test('J-8','Ordre et contenu du journal, dans l ordre des ecritures',j7.txt.map(t=>t.split(' par ')[0]).join(','),
   'offer.created,offer.published,offer.suspended,offer.resumed,hotel.created,seller.paymentInfo.a1,provider.set,setting.places.max,offer.blocked,offer.unblocked,seller.paymentInfo.a1,seller.paymentInfo.p1')}
 // ===== Second banc, journal neuf : plafond par vendeur, ordre inverse, quota ordinaire libre =====
 {const {A,k,p,st,jr,croise}=await banc();
  ok(await A.setProvider(1n,0n,'Prestataire Factice',[{visa:null}],true));const d=(await A.settings()).find(x=>x.key==='payment.changesPerDay');ok(await A.setSetting('payment.changesPerDay',d.version,1n));
  const r=[J(await k.setPaymentInfo(sA,0n,'PAIEMENT-FICTIF-70000011')),J(await k.setPaymentInfo(sA,1n,'PAIEMENT-FICTIF-70000012'))];const s1=await st();
  r.push(J(await p.setPaymentInfo(sP,0n,'PAIEMENT-FICTIF-70000013')),code(await A.setSetting('places.max',(await A.settings()).find(x=>x.key==='places.max').version,700n)));
  test('K-1','Plafond par vendeur (reglage du proprietaire, ici 1 par jour) : le chef au plafond est refuse (limit), sans trace ni alerte ; le prestataire et le proprietaire ne sont pas genes',
   [r.join(','),s1,await pay(k,sA),await st(),(await jr()).cpt].join(' | '),[J({ok:1n}),J({err:{limit:null}}),J({ok:1n}),'ok'].join(',')+' | 3/12 omis 0 | PAIEMENT-FICTIF-70000011 | 5/12 omis 0 | 0+3+2');
  await pic.advanceTime(86_400_000);for(let i=0;i<10;i++)await pic.tick();
  const xk=(await jr()).exact('p1');await pic.advanceTime(7_000);await pic.tick();
  // Ordre INVERSE du premier banc : le prestataire est retenu, le chef ecrit le premier et prend la derniere place.
  const [premier,second]=await croise(()=>F.holdNextAccount(),prest,[sP,1n,'PAIEMENT-FICTIF-70000014'],()=>k.setPaymentInfo(sA,1n,'PAIEMENT-FICTIF-70000015'));const j2=await jr();
  test('K-2','Le lendemain le plafond du chef est rouvert. Ordre inverse pour la derniere place : le chef ecrit le premier et gagne, le prestataire retenu est REFUSE',
   [second,premier,j2.txt[j2.txt.length-1],j2.cpt].join(' | '),J({ok:2n})+' | '+REFUS+' | seller.paymentInfo.a1 par chef sujet 2 sensible | 0+3+3');
  test('K-3','Pour le prestataire perdant rien n a change : valeur, version, auteur ; un seul refus compte',[await pay(p,sP),j2.auteurs,await st()].join(' | '),'PAIEMENT-FICTIF-70000013 | a1:v2:chef:date p1:v1:prestataire:date | 6/12 omis 1');
  test('K-3b','Preuve exacte pour le prestataire perdant : date a la nanoseconde, version et compteur du jour identiques avant et apres le refus',[(await jr()).exact('p1')===xk,/^\d{19}@v1 jour=1\/\d+$/.test(xk)].join(','),'true,true');
  const o=await k.createOffer(sA,'o',offre);
  test('K-4','Budget des paiements plein, quota ordinaire libre : une offre se cree et entre au journal ; une action tracee du proprietaire reste possible',
   [code(o)+','+code(await A.blockOffer(ok(o),1n,'Essai')),await st(),(await jr()).cpt].join(' | '),'ok,ok | 8/12 omis 1 | 1+4+3')}
 // ===== Troisieme banc, journal neuf : budget des paiements plein, vendeur NEUF, lendemain, retraits =====
 {const {A,k,p,st,jr}=await banc();
  ok(await A.setProvider(1n,0n,'Prestataire Factice',[{visa:null}],true));
  const o=ok(await k.createOffer(sA,'o',offre));ok(await k.publishOffer(o,1n));
  for(let i=0n;i<3n;i++)ok(await k.setPaymentInfo(sA,i,'PAIEMENT-FICTIF-7000002'+i));
  test('M-1','Le budget des paiements est commun : rempli par une agence (3 changements, sous son plafond de 5), il refuse un vendeur NEUF qui n a jamais rien ecrit',[(await jr()).cpt,J(await p.setPaymentInfo(sP,0n,'PAIEMENT-FICTIF-70000030')),await pay(p,sP)===''].join(' | '),'2+1+3 | '+REFUS+' | true');
  await pic.advanceTime(86_400_000);for(let i=0;i<10;i++)await pic.tick();
  test('M-2','Le lendemain rien n est rendu : le budget ne se renouvelle pas (limite connue, archivage a prevoir) ; refus pour le vendeur neuf comme pour l agence',[J(await p.setPaymentInfo(sP,0n,'PAIEMENT-FICTIF-70000031')),J(await k.setPaymentInfo(sA,3n,'PAIEMENT-FICTIF-70000032')),await st()].join(' | '),REFUS+' | '+REFUS+' | 6/12 omis 3');
  test('M-3','Les retraits restent disponibles : l agence retire son offre, le proprietaire la bloque et desactive le prestataire ; les reglages traces du proprietaire aussi',
   [code(await k.suspendOffer(o,2n)),code(await A.blockOffer(o,3n,'Essai')),code(await A.setProvider(1n,1n,'Prestataire Factice',[{visa:null}],false)),code(await A.setSetting('places.max',(await A.settings()).find(x=>x.key==='places.max').version,800n)),(await jr()).cpt].join(','),'ok,ok,ok,ok,3+4+3')}
 }finally{if(pic)await pic.tearDown();await server.stop();fs.rmSync(tmp,{recursive:true,force:true})}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
