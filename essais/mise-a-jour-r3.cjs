'use strict';
// Mise a jour du module installe sur le reseau d'essai (T1-R2, variante 45B, c6eb6e4a…) vers R3 (variante 45B).
// Donnees fictives, PocketIC local. node essais/mise-a-jour-r3.cjs
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const {Principal}=require('@icp-sdk/core/principal'),{IDL}=require('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=require('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');
const oldW=path.join(B,'ref/Entreprise-T1-R2-45B.wasm'),newW=path.join(B,'essai-1c/Entreprise/build/Entreprise.wasm');
const {idlFactory}=require(path.join(B,'Entreprise/build/Entreprise.idl.cjs'));
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const P=n=>{const b=new Uint8Array(32);b[0]=n;b[3]=9;return Principal.selfAuthenticating(b)};
const admin=P(2),owner=P(1),t0=Date.parse('2027-01-01T00:00:00Z'),day=86400000;
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?v+'n':v);
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];
const ok=r=>{if(!(r&&'ok' in r))throw new Error('preparation : '+J(r));return r.ok};
let pass=0,fail=0;const test=(id,label,cond,detail)=>{cond?pass++:fail++;console.log((cond?'PASS ':'FAIL ')+id+' '+label+' — '+detail)};
(async()=>{
 console.log('Avant',sha(oldW));console.log('Apres',sha(newW));
 if(sha(oldW)!=='c6eb6e4acf4abb5fe83086b90cf2b078d9663873138aa4f58f9f5470886f92f9')throw new Error('le module de depart n est pas celui du reseau d essai');
 const server=await PocketIcServer.start();let pic;
 try{
  pic=await PocketIc.create(server.getUrl());await pic.setTime(t0);await pic.tick();
  const id=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});
  await pic.installCode({sender:owner,canisterId:id,wasm:oldW,arg:IDL.encode([IDL.Principal],[admin])});
  const actor=p=>{const a=pic.createActor({canisterId:id,idlFactory});a.setPrincipal(p);return a};const e=actor(admin);
  // Meme forme que le reseau d'essai : inscription ouverte un instant, un chef, une agence active, des membres par invitation, puis fermeture.
  ok(await e.setSetting('signup.free',1n));const chief=actor(P(10));const cAcc=ok(await chief.register());ok(await chief.setRecovery(P(11)));ok(await e.setSetting('signup.free',0n));
  const ag=ok(await e.registerAgency({name:'Agence Essai',country:'CF',city:'Bangui',reference:'R-1',key:'E',validUntil:BigInt(t0+200*day)*1000000n}));
  ok(await e.activate(ag,ok(await e.agency(ag)).version));ok(await chief.acceptChief(ok(await e.proposeChief(ag,cAcc,'n'))));
  const members=[];for(const [n,role] of [[20,{sales:null}],[21,{files:null}],[22,{files:null}]]){const c=ok(await chief.inviteMember(ag,role)).code;members.push(ok(await actor(P(n)).redeem(c)))}
  const pending=ok(await chief.inviteMember(ag,{sales:null})).code;       // code emis AVANT la mise a jour
  const dump=async()=>{const o={meta:ok(await e.exportMeta())};for(const k of ['Accounts','Agencies','Members','Nominations','Policies','Events','Sponsors','Phones']){let off=0n,items=[];for(;;){const pg=ok(await e['export'+k](off,100n));items=items.concat(pg.items);off+=100n;if(off>=pg.total)break}o[k]=items}return J(o)};
  const st=async()=>Object.fromEntries((await e.settings()).map(x=>[x.key,x.value]));
  const rows=async a=>Object.fromEntries(ok(await a.exportSettings()).settings.map(x=>[x.key,x.value]));const g1=await rows(e);
  const d1=await dump(),s1=await st();const access1=J([await chief.myAccess(),await actor(P(21)).myMemberships()]);
  const keep={wasm_memory_persistence:[{keep:null}],skip_pre_upgrade:[]};
  await pic.upgradeCanister({canisterId:id,sender:owner,wasm:newW,arg:IDL.encode([IDL.Principal],[admin]),upgradeModeOptions:keep});
  const js=ok(await e.journalStatus());const d2=await dump(),s2=await st();const access2=J([await chief.myAccess(),await actor(P(21)).myMemberships()]);
  test('M-1','Comptes, agences, membres, nominations, politiques, journal, parrainages, numeros : identiques avant et apres',d1===d2,(d1.length)+' caracteres compares');
  test('M-2','Les reglages gardent leur valeur, sauf la confirmation par agence qui se FERME (decision S6) ; l inscription libre reste FERMEE ; le nouveau plafond apparait a 500',Object.keys(s1).every(k=>k==='phone.agencyConfirm'||s1[k]===s2[k])&&s1['phone.agencyConfirm']===1n&&s2['phone.agencyConfirm']===0n&&s2['signup.free']===0n&&s2['signup.dailyMax']===500n&&Object.keys(s2).length===12,J(s2));
  const g2=await rows(e);
  test('M-2c','Valeur IMPLICITE : aucune ligne enregistree pour la confirmation par agence, ni avant ni apres ; c est le defaut du module qui passe de 1 a 0',!('phone.agencyConfirm' in g1)&&!('phone.agencyConfirm' in g2)&&J(g1)===J(g2),'lignes enregistrees avant '+J(g1)+' ; apres '+J(g2));
  test('M-2b','Une agence ne peut plus confirmer un numero ; la plateforme peut rouvrir par le reglage',code(await chief.confirmPhone(ag,members[1],'+23670000001'))==='unavailable'&&code(await e.setSetting('phone.agencyConfirm',1n))==='ok'&&code(await e.setSetting('phone.agencyConfirm',0n))==='ok','confirmPhone → unavailable');
  test('M-3','Le chef et un employe retrouvent le meme acces',access1===access2,access2.slice(0,120));
  test('M-4','Un code emis avant la mise a jour reste utilisable',code(await actor(P(23)).redeem(pending))==='ok','invitation du chef');
  test('M-5','Inscription libre toujours refusee apres la mise a jour',code(await actor(P(60)).register())==='unavailable',code(await actor(P(61)).register()));
  test('M-6','Le quota repart de zero apres cette mise a jour (changement de forme de la table), sans erreur',js.quotaLines===0n,'lignes : '+js.quotaLines);
  const used=ok(await e.journalStatus()).quotaLines;ok(await e.setWriteLimit(7n));           // le chef a deja 1 ecriture comptee (M-2b)
  // Le chef consomme son quota, puis une SECONDE mise a jour le meme jour ne le remet pas a zero.
  const w=[];for(let i=0;i<7;i++)w.push(code(await chief.register()));
  await pic.upgradeCanister({canisterId:id,sender:owner,wasm:newW,arg:IDL.encode([IDL.Principal],[admin]),upgradeModeOptions:keep});
  const again=code(await chief.register());
  test('M-7','Une seconde mise a jour le meme jour ne remet PAS le quota a zero',w.slice(0,6).every(x=>x==='ok')&&w[6]==='limit'&&again==='limit',w.join(',')+' puis '+again);
  test('M-8','Quota atteint, le chef retire encore un droit',code(await chief.revokeMember(ag,members[0],1n))==='ok','revokeMember');
  // Relecture de ChatGPT (demande 26) : une valeur ENREGISTREE prime sur le defaut. Second registre, meme module de depart, reglage ecrit a 1 avant la mise a jour.
  const id2=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});
  await pic.installCode({sender:owner,canisterId:id2,wasm:oldW,arg:IDL.encode([IDL.Principal],[admin])});
  const actor2=p=>{const a=pic.createActor({canisterId:id2,idlFactory});a.setPrincipal(p);return a};const e2=actor2(admin);
  ok(await e2.setSetting('signup.free',1n));const chief2=actor2(P(10));const cAcc2=ok(await chief2.register());ok(await chief2.setRecovery(P(11)));ok(await e2.setSetting('signup.free',0n));
  const ag2=ok(await e2.registerAgency({name:'Agence Essai 2',country:'CF',city:'Bangui',reference:'R-2',key:'F',validUntil:BigInt(t0+200*day)*1000000n}));
  ok(await e2.activate(ag2,ok(await e2.agency(ag2)).version));ok(await chief2.acceptChief(ok(await e2.proposeChief(ag2,cAcc2,'n'))));
  const m2=ok(await actor2(P(21)).redeem(ok(await chief2.inviteMember(ag2,{files:null})).code));
  ok(await e2.setSetting('phone.agencyConfirm',1n));const x1=await rows(e2);
  await pic.upgradeCanister({canisterId:id2,sender:owner,wasm:newW,arg:IDL.encode([IDL.Principal],[admin]),upgradeModeOptions:keep});
  const x2=await rows(e2);const eff=Object.fromEntries((await e2.settings()).map(x=>[x.key,x.value]))['phone.agencyConfirm'];const still=code(await chief2.confirmPhone(ag2,m2,'+23670000002'));
  test('M-9','Valeur ENREGISTREE a 1 avant la mise a jour : elle est conservee, la confirmation par agence reste OUVERTE ; la mise a jour seule ne ferme pas',x1['phone.agencyConfirm']===1n&&x2['phone.agencyConfirm']===1n&&eff===1n&&still!=='unavailable','ligne avant '+x1['phone.agencyConfirm']+' ; apres '+x2['phone.agencyConfirm']+' ; valeur effective '+eff+' ; confirmPhone → '+still);
  const shut=code(await e2.setSetting('phone.agencyConfirm',0n));const eff0=Object.fromEntries((await e2.settings()).map(x=>[x.key,x.value]))['phone.agencyConfirm'];const after=code(await chief2.confirmPhone(ag2,m2,'+23670000003'));
  test('M-10','Dans ce cas, la fermeture demande un geste de la plateforme : le reglage ecrit a 0 ferme aussitot',shut==='ok'&&eff0===0n&&after==='unavailable','setSetting → '+shut+' ; valeur effective '+eff0+' ; confirmPhone → '+after);
  // Filtre a l'entree
  const big='A'.repeat(20000);const r1=await (async()=>{try{return code(await actor(P(70)).redeem(big))}catch(x){return 'rejet'}})();const r2=await (async()=>{try{return code(await e.redeem(big))}catch(x){return 'rejet'}})();
  console.log('INFO filtre a l entree, argument de 20 000 octets : inconnu →',r1,'; plateforme →',r2,'(PocketIC peut ne pas executer ce filtre : voir essai sur reseau local)');
 }finally{if(pic)await pic.tearDown();await server.stop()}
 console.log(pass+' PASS, '+fail+' FAIL');process.exitCode=fail?1:0;
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
