// Labbayk V8 — Controle independant (Claude) du registre 45B « ferme des l'initialisation », avec le temoin 43 et le client reduit 45B.
// PocketIC local, donnees fictives, aucun reseau. usage : node ferme-45b.cjs <dossier banc>
const fs=require('fs');const {PocketIc,PocketIcServer}=require('@dfinity/pic');const {Principal}=require('@icp-sdk/core/principal');const {IDL}=require('@icp-sdk/core/candid');
const B=require('path').resolve(process.argv[2]);const idlI=require('./interface-idl-45b.cjs').idlFactory,idlF=require(B+'/Entreprise/build/Entreprise.idl.cjs').idlFactory,idlT=require(B+'/Temoin/build/Temoin.idl.cjs').idlFactory;
const WE=fs.readFileSync(B+'/Entreprise/build/Entreprise.wasm'),WT=fs.readFileSync(B+'/Temoin/build/Temoin.wasm');
const P=n=>Principal.selfAuthenticating(new Uint8Array(32).fill(n));const er=r=>r&&typeof r==='object'&&('err' in r)?Object.keys(r.err)[0]:'ok';
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?v.toString():(v&&v._isPrincipal?v.toText().slice(0,5):v));
let pass=0,fail=0;const check=(id,l,ok,d)=>{ok?pass++:fail++;console.log((ok?'PASS ':'FAIL ')+id+' '+l+(ok?'':' — '+String(d).slice(0,420)))};
(async()=>{const server=await PocketIcServer.start();const pic=await PocketIc.create(server.getUrl());const T0=Date.parse('2027-01-01T00:00:00Z');await pic.setTime(T0);await pic.tick();
 const ctl=P(1),adm=P(2),chef=P(10),secours=P(11),membre=P(12),intrus=P(13),intrus2=P(14);
 const mkc=async(w,arg)=>{const id=await pic.createCanister({sender:ctl,controllers:[ctl],cycles:900_000_000_000_000n});await pic.installCode({canisterId:id,sender:ctl,wasm:w,arg});return id};
 const reg=await mkc(WE,IDL.encode([IDL.Principal],[adm]));const tem=await mkc(WT,IDL.encode([IDL.Principal],[reg]));
 const mk=(idl,id)=>p=>{const a=pic.createActor({canisterId:id,idlFactory:idl});a.setPrincipal(p);return a};const I=mk(idlI,reg),F=mk(idlF,reg),T=mk(idlT,tem);
 const comptes=async()=>(await F(adm).exportMeta()).ok.nextAccount;const val=async k=>(await I(intrus).settings()).find(s=>s.key===k);
 try{
  // F1 : des la toute premiere lecture, avant tout autre appel
  const st=await I(Principal.anonymous()).settings();const sf=st.find(s=>s.key==='signup.free');const autres=st.filter(s=>s.key!=='signup.free').every(s=>s.value===s.default);
  check('F1','Premiere lecture apres installation : signup.free vaut 0, valeur par defaut 0 ; les douze autres reglages a leur valeur de depart',st.length===13&&sf.value===0n&&sf.default===0n&&autres,J(st));
  const n0=await comptes();const r1=await I(intrus).register(),d1=await I(intrus2).declarePhone('+23600000111'),n1=await comptes();
  check('F2','Registre ferme : register et declarePhone d un inconnu refuses, AUCUN compte cree',er(r1)==='unavailable'&&er(d1)==='unavailable'&&n0===n1,J([er(r1),er(d1),n0,n1]));
  const far=BigInt(T0+400*86400000)*1000000n;const ag=await F(adm).registerAgency({key:'k1',name:'Agence Essai',country:'CM',city:'Douala',reference:'REF-1',validUntil:far});const act=await F(adm).activate(ag.ok,1n);const sv=await F(adm).setService(tem,true);
  check('F3','Ferme, l administrateur peut tout de meme preparer l agence et enregistrer le temoin',er(ag)==='ok'&&er(act)==='ok'&&er(sv)==='ok',J([er(ag),er(act),er(sv)]));
  const parChef=await I(chef).setSetting('signup.free',1n);const ouv=await I(adm).setSetting('signup.free',1n);const v1=(await val('signup.free')).value;
  const r=await I(chef).register();const fer=await I(adm).setSetting('signup.free',0n);const v0=(await val('signup.free')).value;const n2=await comptes();
  check('F4','Ouverture reservee a l administrateur ; le chef cree son compte ; fermeture relue a 0 ; un seul compte existe',er(parChef)==='forbidden'&&er(ouv)==='ok'&&v1===1n&&er(r)==='ok'&&er(fer)==='ok'&&v0===0n&&n2===n0+1n,J([er(parChef),er(ouv),v1,er(r),er(fer),v0,n0,n2]));
  const r3=await I(intrus).register(),again=await I(chef).register();
  check('F5','Referme : un inconnu est de nouveau refuse ; le compte du chef reste utilisable',er(r3)==='unavailable'&&er(again)==='ok'&&again.ok===r.ok,J([er(r3),again]));
  const sr=await I(chef).setRecovery(secours);const pc=await F(adm).proposeChief(ag.ok,r.ok,'n1');const acc=await I(chef).acceptChief((await I(chef).myNominations())[0].id);
  const inv=await I(chef).inviteMember(ag.ok,{sales:null}),red=await I(membre).redeem(inv.ok.code);const dp=await I(membre).declarePhone('+23600000123');
  check('F6','Ferme : secours, nomination, invitation ; le membre invite entre par code et declare un numero fictif',er(sr)==='ok'&&er(pc)==='ok'&&er(acc)==='ok'&&er(inv)==='ok'&&er(red)==='ok'&&er(dp)==='ok',J([er(sr),er(pc),er(acc),er(inv),er(red),er(dp)]));
  const a0=await T(membre).agir(ag.ok,{readOffers:null});const m=(await I(chef).members(ag.ok,{role:[],activeOnly:false,offset:0n,limit:100n})).ok.items.find(x=>x.account===red.ok);
  const rv=await I(chef).revokeMember(ag.ok,m.account,m.version);const a1=await T(membre).agir(ag.ok,{readOffers:null});
  check('F7','Parcours de l essai sur 45B : le temoin accepte le membre, puis le refuse des le retrait',er(a0)==='ok'&&er(rv)==='ok'&&er(a1)!=='ok',J([a0,er(rv),a1]));
  const n3=await comptes();check('F8','Bilan : exactement deux comptes, le chef et le membre invite',n3===n0+2n,J([n0,n3]));
 }finally{if(process.env.LABBAYK_FORCER_ECHEC==='1')fail++;console.log(pass+' PASS, '+fail+' FAIL');if(fail>0)process.exitCode=1;await pic.tearDown();await server.stop()}
})().catch(e=>{console.error('ERREUR',String(e.stack||e).slice(0,900));process.exitCode=1});
