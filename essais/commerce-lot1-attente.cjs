'use strict';
// Service Commerce, lot 1 : ce qui change PENDANT l'attente du registre. Commerce reel, REGISTRE FACTICE
// (essais/registre-factice/RegistreFactice.mo, compile ici, jamais livre) qui change d'etat entre deux reponses.
// Identites et donnees fictives. node essais/commerce-lot1-attente.cjs [--wasm=chemin]
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const comW=process.argv.find(x=>x.startsWith('--wasm='))?.slice(7)||path.join(B,'Commerce/build/Commerce.wasm');
const comIdl=require(path.join(B,'Commerce/build/Commerce.idl.cjs')).idlFactory;
const etat=IDL.Variant({active:IDL.Null,closed:IDL.Null,expired:IDL.Null,pending:IDL.Null,suspended:IDL.Null});
const facIdl=({IDL})=>IDL.Service({setState:IDL.Func([etat],[],[]),afterNextAnswer:IDL.Func([etat],[],[]),setAtFixed:IDL.Func([IDL.Opt(IDL.Int)],[],[]),
 adminGoneAfterNextExists:IDL.Func([],[],[]),setAdminGone:IDL.Func([IDL.Bool],[],[]),existsCalls:IDL.Func([],[IDL.Nat],['query']),
 counters:IDL.Func([],[IDL.Record({decides:IDL.Nat,briefs:IDL.Nat,state:etat})],['query'])});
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
  const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return a};const anonyme=pic.createActor({canisterId:com,idlFactory:comIdl});
  const settle=async(ms=0)=>{if(ms)await pic.advanceTime(ms);for(let i=0;i<10;i++)await pic.tick()};
  await settle();
  const sA={agency:1n},k=C(chef);
  ok(await k.setPaymentInfo(sA,0n,'PAIEMENT-FICTIF-70000001'));
  const fiche=async()=>{const r=await k.sellerSheet(sA);return 'ok' in r?'fiche:active='+r.ok.profile.active+':paiement='+(r.ok.paymentInfo!==''):code(r)};

  // ----- Fiche privee (elle porte les moyens de paiement) -----
  test('F-0','Temoin : agence active, la fiche est rendue ; agence suspendue, elle est refusee',[await fiche(),(await F.setState({suspended:null}),await fiche())].join(' | '),'fiche:active=true:paiement=true | suspended');
  await F.setState({active:null});await F.afterNextAnswer({suspended:null});
  test('F-1','Agence suspendue ENTRE les deux lectures du registre : aucune fiche, aucun moyen de paiement',[await fiche(),Object.keys((await F.counters()).state)[0]].join(' | '),'suspended | suspended');
  await F.setState({suspended:null});await F.afterNextAnswer({active:null});
  test('F-2','Agence vue suspendue par la premiere lecture, retablie avant la seconde : refus (jamais une fiche d agence vue inactive)',[await fiche(),Object.keys((await F.counters()).state)[0]].join(' | '),'suspended | active');
  test('F-3','Ensuite, agence active aux deux lectures : la fiche revient',await fiche(),'fiche:active=true:paiement=true');
  test('F-4','Liste breve de surete : toujours ouverte sous suspension',(await F.setState({suspended:null}),code(await k.sellerOffersBrief(sA,0n,10n))),'ok');
  await F.setState({active:null});

  // ----- Relecture periodique : reponse plus ancienne que l'etat en place -----
  const offre={kind:{omra:null},rubric:{visa:null},tier:[],title:'Visa Essai',about:'',departure:[],return:[],depositXaf:[],options:[{id:[],optionLabel:'',hotels:[],prices:[{beds:[],priceXaf:85_000n,breakdown:[]}],bedsMax:[]}]};
  const o=ok(await k.createOffer(sA,'o',offre));ok(await k.publishOffer(o,1n));await settle(21_000);
  test('F-5','Temoin : offre publiee, visible au catalogue sous le nom rendu par le registre',(r=>'ok' in r?r.ok.sellerName:code(r))(await anonyme.publicOffer(o)),'Agence Factice');
  const vu0=ok(await C(admin).status()).registrySeenAt;
  await F.setAtFixed([vu0]);await F.setState({suspended:null});await settle(21_000);
  const st1=ok(await C(admin).status());
  test('F-6','Reponse arrivee dans le desordre (pas plus recente que l observation en place) : ignoree, ni l etat ni la date d observation ne changent',[code(await anonyme.publicOffer(o)),st1.registrySeenAt===vu0].join(','),'ok,true');
  await settle(20_000);await settle(19_000);
  test('F-7','Une reponse ancienne ne prolonge rien : 60 secondes apres la derniere observation valable, le catalogue est indisponible',[ok(await C(admin).status()).registryFresh,code(await anonyme.publicOffer(o))].join(','),'false,unavailable');
  await F.setAtFixed([]);await settle(21_000);
  test('F-8','Reponse a jour : la suspension est enfin vue, l offre quitte le catalogue',[ok(await C(admin).status()).registryFresh,code(await anonyme.publicOffer(o))].join(','),'true,notFound');
  await F.setState({active:null});await F.afterNextAnswer({suspended:null});await settle(21_000);
  test('F-9','Agence suspendue juste APRES la reponse d une relecture : encore visible, au plus jusqu a la relecture suivante',[code(await anonyme.publicOffer(o)),(await settle(21_000),code(await anonyme.publicOffer(o)))].join(','),'ok,notFound');

  // ----- Agrement d'un prestataire : existence du compte lue au registre, droit du proprietaire relu apres -----
  const A=C(admin),nbP=async()=>ok(await A.status()).providers;
  test('F-10','Temoin : le compte 1 existe, le proprietaire l agree ; le compte 2 n existe pas, refuse',[J(await A.setProvider(1n,0n,'Prestataire Factice',[{visa:null}],true)),code(await A.setProvider(2n,0n,'Fantome',[{visa:null}],true)),await nbP()].join(' | '),J({ok:1n})+' | notFound | 1');
  await F.adminGoneAfterNextExists();const r11=code(await A.setProvider(1n,1n,'Change pendant l attente',[{lodging:null}],true));await F.setAdminGone(false);
  test('F-11','Droit du proprietaire retire PENDANT l attente de la lecture d existence : refuse, la ligne et sa version sont intactes',[r11,(x=>x.name+':'+x.version)(ok(await A.providers(0n,10n)).items[0])].join(' | '),'forbidden | Prestataire Factice:1');
  const ex0=await F.existsCalls();await F.setAdminGone(true);const r12=code(await A.setProvider(1n,1n,'Prestataire Factice',[{visa:null}],false));await F.setAdminGone(false);
  test('F-12','Desactiver une ligne en place ne depend pas de la lecture d existence (aucun appel de plus) mais toujours du droit',[r12,await F.existsCalls()-ex0,J(await A.setProvider(1n,1n,'Prestataire Factice',[{visa:null}],false)),await F.existsCalls()-ex0].join(' | '),'forbidden | 0 | '+J({ok:2n})+' | 0');
 }finally{if(pic)await pic.tearDown();await server.stop();fs.rmSync(tmp,{recursive:true,force:true})}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
