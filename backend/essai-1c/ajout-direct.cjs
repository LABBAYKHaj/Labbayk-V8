// Repetition locale (PocketIC) de la solution sans « redeem » : M cree son compte pendant une ouverture breve, puis le chef l'ajoute par setMember.
const fs=require('fs');const {PocketIc,PocketIcServer}=require('@dfinity/pic');const {Principal}=require('@icp-sdk/core/principal');const {IDL}=require('@icp-sdk/core/candid');
const B=require('path').resolve(process.argv[2]);const idlF=require(B+'/Entreprise/build/Entreprise.idl.cjs').idlFactory,idlT=require(B+'/Temoin/build/Temoin.idl.cjs').idlFactory;
const P=n=>Principal.selfAuthenticating(new Uint8Array(32).fill(n));const er=r=>r&&typeof r==='object'&&('err' in r)?JSON.stringify(r.err,(k,v)=>typeof v==='bigint'?v.toString():v):'ok';
let pass=0,fail=0;const check=(l,ok,d)=>{ok?pass++:fail++;console.log((ok?'PASS ':'FAIL ')+l+(ok?'':' — '+String(d).slice(0,400)))};
(async()=>{const server=await PocketIcServer.start();const pic=await PocketIc.create(server.getUrl());let now=Date.parse('2026-12-29T10:00:00Z');await pic.setTime(now);await pic.tick();
 const ctl=P(1),A=P(2),C=P(10),S=P(11),M=P(12),X=P(13);const mkc=async(w,arg)=>{const id=await pic.createCanister({sender:ctl,controllers:[ctl],cycles:900_000_000_000_000n});await pic.installCode({canisterId:id,sender:ctl,wasm:fs.readFileSync(w),arg});return id};
 const reg=await mkc(B+'/Entreprise/build/Entreprise.wasm',IDL.encode([IDL.Principal],[A]));const tem=await mkc(B+'/Temoin/build/Temoin.wasm',IDL.encode([IDL.Principal],[reg]));
 const mk=(idl,id)=>p=>{const a=pic.createActor({canisterId:id,idlFactory:idl});a.setPrincipal(p);return a};const R=mk(idlF,reg),T=mk(idlT,tem);const op={readOffers:null};
 try{ // etat du reseau apres 4.6a
  const ag=await R(A).registerAgency({key:'essai-1c-001',name:'Agence Essai 1C',country:'CM',city:'Douala',reference:'ESSAI-1C',validUntil:BigInt(now+90*86400000)*1000000n});await R(A).activate(ag.ok,1n);await R(A).setService(tem,true);
  await R(A).setSetting('signup.free',1n);const rc=await R(C).register();await R(A).setSetting('signup.free',0n);await R(C).setRecovery(S);await R(A).proposeChief(ag.ok,rc.ok,'nom-1c-001');await R(C).acceptChief((await R(C).myNominations())[0].id);
  const inv=await R(C).inviteMember(ag.ok,{sales:null});
  // solution
  const o=await R(A).setSetting('signup.free',1n);const rm=await R(M).register();const f=await R(A).setSetting('signup.free',0n);const sf=(await R(A).settings()).find(s=>s.key==='signup.free').value;const meta=(await R(A).exportMeta()).ok;
  check('B1 seconde ouverture breve : M cree son compte (n° '+rm.ok+'), fermeture relue a 0, nextAccount = 3',er(o)==='ok'&&rm.ok===2n&&er(f)==='ok'&&sf===0n&&meta.nextAccount===3n,[er(o),er(rm),er(f),sf,meta.nextAccount]);
  const a0=await T(M).agir(ag.ok,op);const sans=await R(C).setMember(ag.ok,rm.ok,{sales:null},0n);const lie=await R(M).setRecovery(S);const srm=await R(M).setRecovery(P(14));const sm=await R(C).setMember(ag.ok,rm.ok,{sales:null},0n);const a1=await T(M).agir(ag.ok,op);
  const mem=async()=>(await R(C).members(ag.ok,{role:[],activeOnly:false,offset:0n,limit:100n})).ok;const l=await mem();const m=l.items.find(x=>x.account===rm.ok);
  check('B2a sans secours, setMember repond recoveryRequired ; le secours du chef est refuse pour M (deja lie) ; un secours libre est accepte',er(sans).includes('recoveryRequired')&&er(lie).includes('alreadyLinked')&&er(srm)==='ok',[er(sans),er(lie),er(srm)]);
  check('B2b avant ajout le temoin refuse M ; setMember(1, 2, sales, 0) par le chef : ok version 1 ; le temoin accepte M ; effectif = chef + M',er(a0)!=='ok'&&er(sm)==='ok'&&sm.ok===1n&&er(a1)==='ok'&&l.total===2n&&m.active&&'sales' in m.role,[er(a0),er(sm),er(a1),l.total]);
  const pr=await T(M).preparer(ag.ok,op);const rv=await R(C).revokeMember(ag.ok,m.account,m.version);const a2=await T(M).agir(ag.ok,op);const t2=await T(M).terminer(pr.ok);const m2=(await mem()).items.find(x=>x.account===rm.ok);const rs=await R(C).restoreMember(ag.ok,m2.account,m2.version);const a3=await T(M).agir(ag.ok,op);
  check('B3 le cycle de mesure fonctionne a l identique : retrait refuse par le temoin, preparation refusee, retablissement accepte',er(rv)==='ok'&&er(a2)!=='ok'&&er(t2)!=='ok'&&er(rs)==='ok'&&er(a3)==='ok',[er(rv),er(a2),er(t2),er(rs),er(a3)]);
  const sx=await R(X).register();const rdm=await R(M).redeem(inv.ok.code);
  check('B4 referme, un inconnu est refuse ; l invitation en attente ne peut pas etre utilisee par M deja membre (pas de doublon)',er(sx)!=='ok'&&er(rdm)!=='ok',[er(sx),er(rdm)]);
  console.log('     invitation restante utilisee par M → '+er(rdm));
 }finally{if(process.env.LABBAYK_FORCER_ECHEC==='1')fail++;console.log(pass+' PASS, '+fail+' FAIL');if(fail>0)process.exitCode=1;await pic.tearDown();await server.stop()}
})().catch(e=>{console.error('ERREUR',String(e.stack||e).slice(0,900));process.exitCode=1});
