// Repetition locale (PocketIC, aucun reseau) de l'ordre exact propose pour les etapes 4 et 5 de la 1C, avec la methode de mesure A1.
const fs=require('fs');const {PocketIc,PocketIcServer}=require('@dfinity/pic');const {Principal}=require('@icp-sdk/core/principal');const {IDL}=require('@icp-sdk/core/candid');
const B=require('path').resolve(process.argv[2]);const idlF=require(B+'/Entreprise/build/Entreprise.idl.cjs').idlFactory,idlT=require(B+'/Temoin/build/Temoin.idl.cjs').idlFactory;
const P=n=>Principal.selfAuthenticating(new Uint8Array(32).fill(n));const er=r=>r&&typeof r==='object'&&('err' in r)?JSON.stringify(r.err,(k,v)=>typeof v==='bigint'?v.toString():v):'ok';
let pass=0,fail=0;const check=(l,ok,d)=>{ok?pass++:fail++;console.log((ok?'PASS ':'FAIL ')+l+(ok?'':' — '+String(d).slice(0,400)))};
(async()=>{const server=await PocketIcServer.start();const pic=await PocketIc.create(server.getUrl());let now=Date.parse('2026-12-29T10:00:00Z');await pic.setTime(now);await pic.tick();
 const ctl=P(1),A=P(2),C=P(10),S=P(11),M=P(12);const mkc=async(w,arg)=>{const id=await pic.createCanister({sender:ctl,controllers:[ctl],cycles:900_000_000_000_000n});await pic.installCode({canisterId:id,sender:ctl,wasm:fs.readFileSync(w),arg});return id};
 const reg=await mkc(B+'/Entreprise/build/Entreprise.wasm',IDL.encode([IDL.Principal],[A]));const tem=await mkc(B+'/Temoin/build/Temoin.wasm',IDL.encode([IDL.Principal],[reg]));
 const mk=(idl,id)=>p=>{const a=pic.createActor({canisterId:id,idlFactory:idl});a.setPrincipal(p);return a};const R=mk(idlF,reg),T=mk(idlT,tem);const op={readOffers:null};
 try{
  const ag=await R(A).registerAgency({key:'essai-1c-001',name:'Agence Essai 1C',country:'CM',city:'Douala',reference:'ESSAI-1C',validUntil:BigInt(now+90*86400000)*1000000n});
  const v0=(await R(A).agency(ag.ok)).ok.version;const act=await R(A).activate(ag.ok,v0);const sv=await R(A).setService(tem,true);
  check('4.1-4.3 agence fictive creee (id '+ag.ok+'), activee avec la version lue ('+v0+'), temoin enregistre',er(ag)==='ok'&&er(act)==='ok'&&er(sv)==='ok',[er(ag),er(act),er(sv)]);
  const o=await R(A).setSetting('signup.free',1n);const rc=await R(C).register();const f=await R(A).setSetting('signup.free',0n);const meta=(await R(A).exportMeta()).ok;const sf=(await R(A).settings()).find(s=>s.key==='signup.free').value;
  check('4.4 ouverture, compte du chef (id '+rc.ok+'), fermeture relue a 0, nextAccount = 2',er(o)==='ok'&&er(rc)==='ok'&&er(f)==='ok'&&sf===0n&&meta.nextAccount===2n,[er(o),er(rc),er(f),sf,meta.nextAccount]);
  const sr=await R(C).setRecovery(S);const pc=await R(A).proposeChief(ag.ok,rc.ok,'nom-1c-001');const noms=await R(C).myNominations();const ac=await R(C).acceptChief(noms[0].id);const mm=await R(C).myMemberships();
  check('4.5 secours, nomination, acceptation ; C est chef actif',er(sr)==='ok'&&er(pc)==='ok'&&er(ac)==='ok'&&'chief' in mm[0].role&&mm[0].active,[er(sr),er(pc),er(ac)]);
  const inv=await R(C).inviteMember(ag.ok,{sales:null});const rd=await R(M).redeem(inv.ok.code);const mem=async()=>(await R(C).members(ag.ok,{role:[],activeOnly:false,offset:0n,limit:100n})).ok.items.find(x=>x.account===rd.ok);
  check('4.6 invitation commerciale, entree de M par code (compte '+rd.ok+')',er(inv)==='ok'&&er(rd)==='ok'&&(await mem()).active,[er(inv),er(rd)]);
  const delais=[];let tous=true;
  for(let i=1;i<=3;i++){
   const a0=await T(M).agir(ag.ok,op);const d0=(await T(tem).vue()).derniere[0];const pr=await T(M).preparer(ag.ok,op);
   now+=3000;await pic.setTime(now);await pic.tick();
   const m=await mem();const rv=await R(C).revokeMember(ag.ok,m.account,m.version);
   now+=4000;await pic.setTime(now);await pic.tick();
   const a1=await T(M).agir(ag.ok,op);const d1=(await T(tem).vue()).derniere[0];const t1=await T(M).terminer(pr.ok);
   const log=(await R(C).agencyLog(ag.ok,0n,200n)).ok.items.filter(e=>e.action==='member.revoked');const ev=log[log.length-1];
   const delai=Number(d1.decidedAt-ev.at)/1e9;delais.push(delai);
   now+=120000;await pic.setTime(now);await pic.tick();const a2=await T(M).agir(ag.ok,op);
   const m2=await mem();const rs=await R(C).restoreMember(ag.ok,m2.account,m2.version);const a3=await T(M).agir(ag.ok,op);
   const ok=er(a0)==='ok'&&d0.allowed===true&&d0.decidedAt<ev.at&&er(rv)==='ok'&&er(a1)!=='ok'&&d1.allowed===false&&d1.decidedAt>=ev.at&&er(t1)!=='ok'&&er(a2)!=='ok'&&er(rs)==='ok'&&er(a3)==='ok';tous=tous&&ok;
   if(i===1)console.log('     formes : agir refuse =',er(a1),'· terminer refuse =',er(t1),'· evenement =',ev.action,'· derniere =',JSON.stringify(d1,(k,v)=>typeof v==='bigint'?v.toString():v).slice(0,150));
  }
  check('5 trois cycles retrait/retablissement : derniere decision acceptee AVANT l evenement, premier refus APRES, preparation refusee, pas de retour apres 2 min, retablissement effectif ; delais mesures '+delais.join(' s, ')+' s (4 s simules)',tous&&delais.every(d=>d>=3.9&&d<=4.1),delais);
 }finally{if(process.env.LABBAYK_FORCER_ECHEC==='1')fail++;console.log(pass+' PASS, '+fail+' FAIL');if(fail>0)process.exitCode=1;await pic.tearDown();await server.stop()}
})().catch(e=>{console.error('ERREUR',String(e.stack||e).slice(0,900));process.exitCode=1});
