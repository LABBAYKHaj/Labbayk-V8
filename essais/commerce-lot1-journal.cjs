'use strict';
// Service Commerce, lot 1 : journal a deux quotas (constat S2 de la revue de securite). MEME code que le service, compile ici dans une
// copie d'essai jamais livree : capacites reduites (5 evenements ordinaires, 6 sensibles) et une lecture d'essai du journal, absente du service.
// Registre factice. Identites et donnees fictives. node essais/commerce-lot1-journal.cjs [--src=chemin/Commerce.mo]
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const srcP=process.argv.find(x=>x.startsWith('--src='))?.slice(6)||path.join(B,'Commerce/src/Commerce.mo');
const comIdl=require(path.join(B,'Commerce/build/Commerce.idl.cjs')).idlFactory;
const SUB=[
 ['MAX_EVENTS : Nat = 20_000;','MAX_EVENTS : Nat = 5;'],['MAX_SENSITIVE : Nat = 5_000;','MAX_SENSITIVE : Nat = 6;'],
 ['msg : {#addHotelPhoto : Any;','msg : {#essaiJournal : Any; #addHotelPhoto : Any;'],['#settings _ or #hello _)','#settings _ or #hello _ or #essaiJournal _)'],
 ['      {key = d.0; value; min = d.1; max = d.2; default = d.3; version} }) };\n};','      {key = d.0; value; min = d.1; max = d.2; default = d.3; version} }) };\n'+
  '  public query func essaiJournal() : async {lines : [{who : Principal; what : Text; subject : Nat; sensitive : Bool}]; ordinary : Nat; sensitive : Nat; authors : [{seller : Text; by : ?Principal; version : Nat; dated : Bool}]} {\n'+
  '    {lines = Array.map<Event, {who : Principal; what : Text; subject : Nat; sensitive : Bool}>(Iter.toArray(Map.values(journal)), func(e : Event) : {who : Principal; what : Text; subject : Nat; sensitive : Bool} { {who = e.who; what = e.what; subject = e.subject; sensitive = e.sensitive} });\n'+
  '     ordinary = ordinaryEvents; sensitive = sensitiveEvents;\n'+
  '     authors = Array.map<(Text, SellerRow), {seller : Text; by : ?Principal; version : Nat; dated : Bool}>(Iter.toArray(Map.entries(sellers)), func(x : (Text, SellerRow)) : {seller : Text; by : ?Principal; version : Nat; dated : Bool} { {seller = x.0; by = x.1.paymentBy; version = x.1.version; dated = x.1.paymentAt > 0} })} };\n};'],
];
const etat=IDL.Variant({active:IDL.Null,closed:IDL.Null,expired:IDL.Null,pending:IDL.Null,suspended:IDL.Null});
const facIdl=({IDL})=>IDL.Service({setState:IDL.Func([etat],[],[]),holdNext:IDL.Func([],[],[]),release:IDL.Func([],[],[]),isHolding:IDL.Func([],[IDL.Bool],['query'])});
const lecIdl=({IDL})=>IDL.Service({essaiJournal:IDL.Func([],[IDL.Record({lines:IDL.Vec(IDL.Record({who:IDL.Principal,what:IDL.Text,subject:IDL.Nat,sensitive:IDL.Bool})),ordinary:IDL.Nat,sensitive:IDL.Nat,
 authors:IDL.Vec(IDL.Record({seller:IDL.Text,by:IDL.Opt(IDL.Principal),version:IDL.Nat,dated:IDL.Bool}))})],['query'])});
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
 cp.execFileSync(process.execPath,[path.join(B,'build.cjs'),'RegistreFactice',path.join(__dirname,'registre-factice/RegistreFactice.mo'),tmp],{stdio:['ignore','ignore','inherit']});
 const server=await PocketIcServer.start();let pic;
 try{
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  const reg=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:reg,wasm:path.join(tmp,'RegistreFactice.wasm'),arg:IDL.encode([IDL.Principal],[admin])});
  const com=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:com,wasm:path.join(tmp,'Commerce.wasm'),arg:IDL.encode([IDL.Principal],[reg])});
  const F=pic.createActor({canisterId:reg,idlFactory:facIdl});F.setPrincipal(owner);
  const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return a};
  const L=pic.createActor({canisterId:com,idlFactory:lecIdl});
  for(let i=0;i<10;i++)await pic.tick();
  const A=C(admin),k=C(chef),p=C(prest),sA={agency:1n},sP={provider:1n};
  const st=async()=>(s=>s.events+'/'+s.eventsMax+' omis '+s.unlogged)(ok(await A.status()));
  const jr=async()=>{const j=await L.essaiJournal();return {...j,txt:j.lines.map(l=>l.what+' par '+(NOM.get(l.who.toText())||'?')+' sujet '+l.subject+(l.sensitive?' sensible':'')),
   auteurs:j.authors.map(a=>a.seller+':v'+a.version+':'+(a.by.length?NOM.get(a.by[0].toText())||'?':'personne')+(a.dated?':date':':sans date')).sort().join(' ')}};
  const offre={kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa Essai',about:'',departure:[],return:[],depositXaf:[],options:[{id:[],optionLabel:'',hotels:[],prices:[{beds:[],priceXaf:85_000n,breakdown:[]}],bedsMax:[]}]};
  test('J-0','Temoin : journal vide, capacite de la copie d essai 5 ordinaires + 6 sensibles',await st(),'0/11 omis 0');
  // ----- Quota ordinaire : cinq evenements, le dernier emplacement compris -----
  const o=ok(await k.createOffer(sA,'o',offre));ok(await k.publishOffer(o,1n));ok(await k.suspendOffer(o,2n));ok(await k.resumeOffer(o,3n));
  const h=ok(await k.createHotel(sA,'h',{name:'Hotel Factice',city:{makkah:null},gps:[],declaredDistanceM:[1200n],about:'fictif'}));
  test('J-1','Le cinquieme evenement ordinaire prend le dernier emplacement ordinaire : cinq lignes, aucune omission',[await st(),(await jr()).ordinary].join(' | '),'5/11 omis 0 | 5');
  test('J-2','Quota ordinaire plein : un retrait d offre reste possible, il n entre pas au journal, l omission est comptee, la reserve n est pas entamee',[code(await k.suspendOffer(o,4n)),await st(),(j=>j.ordinary+'+'+j.sensitive)(await jr())].join(' | '),'ok | 5/11 omis 1 | 5+0');
  // ----- La reserve : un changement des moyens de paiement est encore trace, avec son auteur et sa version -----
  const SECRET='PAIEMENT-FICTIF-70000001';
  const r3=J(await k.setPaymentInfo(sA,0n,SECRET));const j3=await jr();
  test('J-3','Quota ordinaire plein : le changement des moyens de paiement est trace dans la reserve, avec vendeur, version et auteur ; jamais le texte',
   [r3,await st(),j3.txt[j3.txt.length-1],j3.txt.some(t=>t.includes('PAIEMENT'))||J(j3.lines).includes('PAIEMENT'),j3.auteurs].join(' | '),J({ok:1n})+' | 6/11 omis 1 | seller.paymentInfo.a1 par chef sujet 1 sensible | false | a1:v1:chef:date');
  ok(await A.setProvider(1n,0n,'Prestataire Factice',[{visa:null}],true));const pv=(await A.settings()).find(x=>x.key==='places.max').version;ok(await A.setSetting('places.max',pv,500n));ok(await A.blockOffer(o,5n,'Essai de blocage'));ok(await A.unblockOffer(o,6n));
  test('J-4','Agrement d un prestataire, reglage, blocage et deblocage par le proprietaire : traces dans la reserve ; il reste une place',[await st(),(j=>j.txt.slice(-4).map(t=>t.replace(' par proprietaire','')).join(' ; '))(await jr())].join(' | '),'10/11 omis 1 | provider.set sujet 1 sensible ; setting.places.max sujet 500 sensible ; offer.blocked sujet '+o+' sensible ; offer.unblocked sujet '+o+' sensible');
  // ----- Deux changements de paiement pour la derniere place de la reserve. L'ordre est impose par le registre factice. -----
  const champs=new Map(comIdl({IDL})._fields),f=champs.get('setPaymentInfo');
  await F.holdNext();const appel=await pic.submitCall({canisterId:com,sender:chef,method:'setPaymentInfo',arg:IDL.encode(f.argTypes,[sA,1n,'PAIEMENT-FICTIF-70000002'])});
  let n=0;do{if(++n>50)throw new Error('la premiere ecriture n a jamais atteint le registre');await pic.tick()}while(!(await F.isHolding()));
  const second=J(await p.setPaymentInfo(sP,0n,'PAIEMENT-FICTIF-70000003'));await F.release();const premier=J(IDL.decode(f.retTypes,await pic.awaitCall(appel))[0]);const j5=await jr();
  test('J-5','Deux changements pour la derniere place : celui qui ecrit le premier (le prestataire) est trace ; la reserve est pleine, compteurs exacts',
   [second,await st(),j5.txt[j5.txt.length-1],j5.ordinary+'+'+j5.sensitive].join(' | '),J({ok:1n})+' | 11/11 omis 2 | seller.paymentInfo.p1 par prestataire sujet 1 sensible | 5+6');
  // Comportement a saturation complete : EN ATTENTE DE LA DECISION DU PROPRIETAIRE. Etat actuel, inchange depuis l'origine : la modification est
  // acceptee et l'omission comptee. Ce que ce correctif ajoute : l'auteur et la date de la valeur en vigueur restent gardes avec la fiche.
  test('J-6','Reserve pleine (regle a saturation en attente du proprietaire) : etat actuel, la modification tardive est acceptee, l omission comptee ; l auteur de la valeur en vigueur reste garde avec la fiche',
   [premier,j5.auteurs,J(j5.lines).includes('PAIEMENT')].join(' | '),J({ok:2n})+' | a1:v2:chef:date p1:v1:prestataire:date | false');
  // ----- Journal entierement plein : les retraits de surete passent toujours -----
  const r7=[code(await A.blockOffer(o,7n,'Essai de blocage')),code(await A.setProvider(1n,1n,'Prestataire Factice',[{visa:null}],false)),code(await k.setHotelActive(h,1n,false)),code(await A.setHajjApproved(1n,0n,false))];
  const j7=await jr();
  test('J-7','Journal entierement plein : blocage d une offre, desactivation d un prestataire, d un hotel et retrait d agrement aboutissent ; rien n est ajoute, chaque omission est comptee',
   [r7.join(','),await st(),j7.lines.length,j7.ordinary+'+'+j7.sensitive].join(' | '),'ok,ok,ok,ok | 11/11 omis 6 | 11 | 5+6');
  test('J-8','Ordre et contenu du journal : les ordinaires puis les sensibles, dans l ordre des ecritures',j7.txt.map(t=>t.split(' par ')[0]).join(','),
   'offer.created,offer.published,offer.suspended,offer.resumed,hotel.created,seller.paymentInfo.a1,provider.set,setting.places.max,offer.blocked,offer.unblocked,seller.paymentInfo.p1');
 }finally{if(pic)await pic.tearDown();await server.stop();fs.rmSync(tmp,{recursive:true,force:true})}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
