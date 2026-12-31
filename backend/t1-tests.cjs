// Labbayk V8 LAB — Tranche 1 « Compte et agence » : essais LOCAUX (simulateur PocketIC, aucun acces au reseau ICP, donnees fictives).
// usage : node t1-tests.cjs <sortie.json>
const fs=require('fs'),path=require('path');const {PocketIc,PocketIcServer}=require('@dfinity/pic');const {Principal}=require('@icp-sdk/core/principal');const {IDL}=require('@icp-sdk/core/candid');
const OUT=process.argv[2];const J=x=>JSON.stringify(x,(k,v)=>typeof v==='bigint'?v.toString()+'n':(v&&v._isPrincipal?v.toText():v));
const P=n=>Principal.selfAuthenticating(new Uint8Array(32).fill(n));
const idlE=require('./Entreprise/build/Entreprise.idl.cjs').idlFactory,idlT=require('./Temoin/build/Temoin.idl.cjs').idlFactory;
const Rz=[];const check=(id,label,ok,detail)=>{Rz.push({id,label,verdict:ok?'PASS':'FAIL',detail:detail===undefined?'':String(detail).slice(0,600)});console.log((ok?'PASS ':'FAIL ')+id+' '+label+(ok||detail===undefined?'':' — '+String(detail).slice(0,400)))};
const st=x=>x===undefined||x===null?'?':(typeof x==='object'?Object.keys(x)[0]:String(x));const er=r=>r&&('err' in r)?st(r.err):('ok' in r?'ok':'?');
const OPS=['createDraft','editOffer','submitOffer','resumeOffer','publishOffer','decideRequest','suspendOffer','cancelRequest','safetyRead','readOffers','readRequests','supportReply','supportManage','readFiles','depositDoc','verifyDoc','deleteDoc','exportFiles','manageTeam','manageTasks'];
const NEED={createDraft:'sell',editOffer:'sell',submitOffer:'sell',resumeOffer:'sell',publishOffer:'sell',decideRequest:'decide',suspendOffer:'safety',cancelRequest:'safety',safetyRead:'safetyRead',readOffers:'readOffers',readRequests:'readRequests',supportReply:'supportReply',supportManage:'supportManage',readFiles:'readFiles',depositDoc:'depositDoc',verifyDoc:'verifyDoc',deleteDoc:'deleteDoc',exportFiles:'exportFiles',manageTeam:'manageTeam',manageTasks:'manageTasks'};
const PERMS={chief:['manageTeam','acceptPolicy','editProfile','sell','decide','readRequests','manageTasks','readProfile','readLog','safety','safetyRead','readOffers','supportReply','supportManage','readFiles','depositDoc','verifyDoc','deleteDoc','exportFiles'],
 sales:['sell','decide','readRequests','readProfile','safety','safetyRead','readOffers','supportReply'],files:['readRequests','readProfile','readOffers','supportReply','readFiles','depositDoc','verifyDoc'],
 accounting:['readRequests','readProfile','readLog','readOffers'],logistics:['readRequests','readProfile','readOffers','manageTasks'],readOnly:['readProfile','readOffers']};
const HOLD_OK=['suspendOffer','cancelRequest','safetyRead','supportReply'];
(async()=>{const server=await PocketIcServer.start();const pic=await PocketIc.create(server.getUrl());const T0=Date.parse('2027-01-01T00:00:00Z');await pic.setTime(T0);await pic.tick();
 const owner=P(1),admin=P(2);const keep={skip_pre_upgrade:[],wasm_memory_persistence:[{keep:null}]};const DAY=86400000;const far=BigInt(T0+400*DAY)*1000000n;
 const wE=path.join(__dirname,'Entreprise/build/Entreprise.wasm'),wT=path.join(__dirname,'Temoin/build/Temoin.wasm');
 const mk=async(w,arg)=>{const id=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({canisterId:id,sender:owner,wasm:w,arg:IDL.encode([IDL.Principal],[arg])});return id};
 const monde=async()=>{const e=await mk(wE,admin),t=await mk(wT,e);const E=p=>{const a=pic.createActor({canisterId:e,idlFactory:idlE});a.setPrincipal(p);return a},T=p=>{const a=pic.createActor({canisterId:t,idlFactory:idlT});a.setPrincipal(p);return a};
  await E(admin).setService(t,true);return {e,t,E,T}};
 // Un compte complet : une cle de connexion et un moyen de recuperation (D8).
 let seed=20;const personne=async(m)=>{const k=P(seed++),r=P(seed++);const id=(await m.E(k).register()).ok;await m.E(k).setRecovery(r);return {k,r,id}};
 const agence=async(m,name,key,chef)=>{const a=(await m.E(admin).registerAgency({name,country:'CM',city:'Douala',reference:'REF-'+key,validUntil:far,key})).ok;let v=(await m.E(admin).agency(a)).ok.version;v=(await m.E(admin).activate(a,v)).ok;
  if(chef){const n=(await m.E(admin).proposeChief(a,chef.id,'nom-'+key)).ok;await m.E(chef.k).acceptChief(n)}return a};
 const ver=async(m,a)=>(await m.E(admin).agency(a)).ok.version;const seq=async(m,a)=>(await m.E(admin).agency(a)).ok.seq;
 const mver=async(m,a,who)=>{const l=(await m.E(admin).members(a,{role:[],activeOnly:false,offset:0n,limit:100n})).ok.items.find(x=>x.account===who);return l?l.version:0n};
 const dec=async(m,a,p,op)=>{const r=await m.E(admin).decide(a,p,{[op]:null});return r.ok};
 const matrice=async(m,a,p)=>{const o={};for(const op of OPS){const d=await dec(m,a,p,op);o[op]=d.allowed?'ok':st(d.blockedBy[0])}return o};
 const politique=async(m,a,chef)=>{let c=await m.E(admin).currentPolicy();if(!c.length){await m.E(admin).publishPolicy('Conditions v1','hash-v1');c=await m.E(admin).currentPolicy()}return m.E(chef.k).acceptPolicy(a,c[0].version)};
 try{
  // ===================== 1. Comptes =====================
  {const m=await monde();const k1=P(100),k2=P(101),r1=P(102),k3=P(103),autre=P(104);
   const a=await m.E(k1).register(),b=await m.E(k1).register();check('C-1','Creation d un compte ; la meme cle rejouee rend le meme numero',a.ok===1n&&b.ok===1n,J([a,b]));
   await m.E(k1).addKey(k2);const v2=await m.E(k2).myAccount();check('C-2','Deuxieme appareil : meme compte, meme numero permanent',v2.ok&&v2.ok.id===1n&&v2.ok.keys.length===2,J(v2));
   await m.E(autre).register();const dup=await m.E(autre).addKey(k1);check('C-3','Une cle deja rattachee a un compte ne peut pas l etre a un autre',er(dup)==='alreadyLinked',J(dup));
   const rm=await m.E(k1).removeKey(k2);const apres=await m.E(k2).myAccount();const last=await m.E(k1).removeKey(k1);
   check('C-4','Cle retiree : elle n est plus reconnue ; la derniere cle ne peut pas etre retiree','ok' in rm&&er(apres)==='notFound'&&er(last)==='conflict',J([rm,apres,last]));
   await m.E(k1).setRecovery(r1);const rv=await m.E(r1).myAccount(),rreg=await m.E(r1).register();
   check('C-5','Le moyen de recuperation n est pas une cle de connexion : il ne voit ni n ouvre aucun compte',er(rv)==='notFound'&&er(rreg)==='alreadyLinked',J([rv,rreg]));
   const tiers=await m.E(autre).recover(k3),adm=await m.E(admin).recover(k3);check('C-7','Recuperation refusee a un tiers et a la plateforme : ni agence ni administrateur ne reprennent un compte',er(tiers)==='forbidden'&&er(adm)==='forbidden',J([tiers,adm]));
   const rec=await m.E(r1).recover(k3);const anc=await m.E(k1).myAccount(),nouv=await m.E(k3).myAccount();
   check('C-6','Recuperation par le moyen enregistre : ancienne cle rejetee, nouvelle cle sur le MEME numero de compte',rec.ok===1n&&er(anc)==='notFound'&&nouv.ok&&nouv.ok.id===1n&&nouv.ok.keys.length===1,J([rec,anc,nouv&&nouv.ok&&nouv.ok.id]));
   const an=await m.E(Principal.anonymous()).register();check('C-9','Appelant anonyme refuse',er(an)==='unauthenticated',J(an))}
  // ===================== 2. Agences, direction, equipe =====================
  {const m=await monde();const X=await personne(m),Y=await personne(m),S=await personne(m),F=await personne(m),Cp=await personne(m),L=await personne(m),Ro=await personne(m),Z=await personne(m);
   const sansRec={k:P(200)};sansRec.id=(await m.E(sansRec.k).register()).ok;
   const i={name:'Agence Alpha',country:'CM',city:'Douala',reference:'REF-A',validUntil:far,key:'cle-A'};
   const a1=await m.E(admin).registerAgency(i),a1b=await m.E(admin).registerAgency(i),a1c=await m.E(admin).registerAgency({...i,name:'Autre'}),nonAdm=await m.E(X.k).registerAgency({...i,key:'x'});
   check('A-1','Agence creee ; meme cle rejouee = meme numero ; meme cle, autre contenu = conflit ; non-administrateur refuse',a1.ok===1n&&a1b.ok===1n&&er(a1c)==='conflict'&&er(nonAdm)==='forbidden',J([a1,a1b,a1c,nonAdm]));
   const A=1n;let r=(await m.E(admin).agency(A)).ok;const s0=[st(r.state),st(r.pendingReason[0])];const perime=await m.E(admin).activate(A,r.version+5n);await m.E(admin).activate(A,r.version);r=(await m.E(admin).agency(A)).ok;const s1=[st(r.state),st(r.pendingReason[0])];
   const nS=(await m.E(admin).proposeChief(A,sansRec.id,'n0')).ok;const refus=await m.E(sansRec.k).acceptChief(nS);await m.E(admin).cancelNomination(nS);
   check('A-3','Nomination refusee a un compte sans second moyen de recuperation (D8)',er(refus)==='recoveryRequired',J(refus));
   const n1=(await m.E(admin).proposeChief(A,X.id,'n1')).ok;const pasLui=await m.E(Y.k).acceptChief(n1);const acc=await m.E(X.k).acceptChief(n1);r=(await m.E(admin).agency(A)).ok;
   check('A-2','Etats : en attente (jamais activee) -> en attente (sans direction) -> active apres acceptation ; version perimee refusee ; un tiers ne peut pas accepter',J(s0)===J(['pending','neverActivated'])&&J(s1)===J(['pending','noActingChief'])&&st(r.state)==='active'&&er(perime)==='stale'&&er(pasLui)==='forbidden'&&acc.ok===true&&r.chief[0]===X.id,J([s0,s1,st(r.state),perime,pasLui,acc]));
   const B=await agence(m,'Agence Beta','B',Y);
   // Equipe et six roles
   const e0=await m.E(X.k).setMember(A,sansRec.id,{sales:null},0n),eChef=await m.E(X.k).setMember(A,S.id,{chief:null},0n);
   const roles=[[S,'sales'],[F,'files'],[Cp,'accounting'],[L,'logistics'],[Ro,'readOnly']];const rr=[];for(const [p,ro] of roles)rr.push(await m.E(X.k).setMember(A,p.id,{[ro]:null},0n));
   check('E-1','Equipe : cinq roles attribues par la direction ; role de direction non attribuable ainsi ; membre sans recuperation refuse (D8)',rr.every(x=>x.ok===1n)&&er(e0)==='recoveryRequired'&&er(eChef)==='invalid',J([rr.map(er),e0,eChef]));
   await politique(m,A,X);
   // Matrice complete : 6 roles x 20 operations, comparee a la table attendue
   let bad=[];for(const [p,ro] of [[X,'chief'],...roles]){const mx=await matrice(m,A,p.k);for(const op of OPS){const want=PERMS[ro].includes(NEED[op])?'ok':'forbidden';if(mx[op]!==want)bad.push(ro+'.'+op+'='+mx[op])}}
   check('E-2','Permissions : 6 roles x 20 operations = 120 decisions conformes a la table',bad.length===0,J(bad));
   const mm=(await m.E(S.k).myMemberships());check('E-2b','Chaque membre lit ses propres droits : agence, role, etat et permissions',mm.length===1&&mm[0].agency===A&&st(mm[0].role)==='sales'&&mm[0].permissions.length===8&&st(mm[0].agencyState)==='active',J(mm.map(x=>[x.agency,st(x.role),x.permissions.length])));
   // Listes paginees et filtrees
   const all=(await m.E(X.k).members(A,{role:[],activeOnly:false,offset:0n,limit:100n})).ok,p1=(await m.E(X.k).members(A,{role:[],activeOnly:false,offset:0n,limit:4n})).ok,p2=(await m.E(X.k).members(A,{role:[],activeOnly:false,offset:4n,limit:4n})).ok,fs_=(await m.E(X.k).members(A,{role:[{sales:null}],activeOnly:true,offset:0n,limit:10n})).ok;
   check('E-3','Liste de l equipe : total, pages sans recouvrement, filtre par role ; aucune cle de connexion dans la liste',all.total===6n&&p1.items.length===4&&p2.items.length===2&&J(p1.items.concat(p2.items))===J(all.items)&&fs_.total===1n&&!('keys' in all.items[0])&&!('who' in all.items[0]),J([all.total,p1.items.length,p2.items.length,fs_.total]));
   // Cloisonnement entre agences
   const c=[await m.E(Y.k).agency(A),await m.E(Y.k).members(A,{role:[],activeOnly:false,offset:0n,limit:10n}),await m.E(Y.k).policyStatus(A),await m.E(Y.k).agencyLog(A,0n,10n),await m.E(Y.k).setMember(A,Z.id,{sales:null},0n),await m.E(Y.k).revokeMember(A,S.id,1n),await m.E(Y.k).updateProfile(A,await ver(m,A),'x','y'),await m.E(Z.k).agency(A)];
   const dY=await dec(m,A,Y.k,'readOffers'),dS=await dec(m,B,S.k,'readOffers');
   check('E-4','Cloisonnement : la direction de Beta ne lit ni ne modifie rien dans Alpha ; un tiers non plus ; aucune decision croisee',c.every(x=>er(x)==='forbidden')&&!dY.allowed&&!dS.allowed,J(c.map(er)));
   await m.E(Y.k).setMember(B,S.id,{readOnly:null},0n);const dA=await dec(m,A,S.k,'createDraft'),dB=await dec(m,B,S.k,'createDraft'),dB2=await dec(m,B,S.k,'readOffers');const ms=await m.E(S.k).myMemberships();
   check('E-5','Une meme personne, deux agences, deux roles : droits independants',dA.allowed&&!dB.allowed&&dB2.allowed&&ms.length===2,J([dA.allowed,dB.allowed,dB2.allowed,ms.length]));
   // Journal
   const jc=await m.E(X.k).agencyLog(A,0n,100n),jcp=await m.E(Cp.k).agencyLog(A,0n,100n),js=await m.E(S.k).agencyLog(A,0n,100n),jp=await m.E(X.k).platformLog(0n,10n);
   check('J-1','Journal d agence : direction et comptabilite seulement ; journal de plateforme reserve ; auteur = numero de compte, jamais une cle',jc.ok&&jc.ok.total>0n&&jcp.ok&&er(js)==='forbidden'&&er(jp)==='forbidden'&&jc.ok.items.every(e=>!('actorId' in e)&&e.agency[0]===A),J([jc.ok&&jc.ok.total,er(js),er(jp)]));
   // Acces a decide
   const dz=await m.E(X.k).decide(A,S.k,{readOffers:null});check('I-0','Interrogation des droits reservee aux services enregistres et a la plateforme',er(dz)==='forbidden',J(dz));
   // ===================== 3. Retrait des droits (A1, A2) =====================
   const ok1=await m.T(S.k).agir(A,{createDraft:null});const sq0=await seq(m,A);const tA=await pic.getTime();
   const k2=P(210);await m.E(S.k).addKey(k2);const ok2=await m.T(k2).agir(A,{createDraft:null});
   const rv=await m.E(X.k).revokeMember(A,S.id,await mver(m,A,S.id));const ko1=await m.T(S.k).agir(A,{createDraft:null}),ko2=await m.T(k2).agir(A,{createDraft:null});const tB=await pic.getTime();const sq1=await seq(m,A);
   check('R-1','Retrait d un droit : la toute premiere operation suivante est refusee, sur tous les appareils du compte ; le numero d etat avance','ok' in ok1&&'ok' in ok2&&'ok' in rv&&J(ko1.err)===J({refuse:{forbidden:null}})&&J(ko2.err)===J({refuse:{forbidden:null}})&&sq1>sq0,J([ok1,ok2,ko1,ko2,sq0,sq1]));
   Rz.push({id:'R-1m',label:'Delai simule entre l enregistrement du retrait et le premier refus',verdict:'MESURE',detail:'horloge simulee : '+(tB-tA)+' ms ; le refus intervient a l operation suivante, sans attente. Mesure de simulateur : ne vaut pas mesure sur le reseau.'});
   const mB=await dec(m,B,S.k,'readOffers');check('R-1b','Le retrait dans Alpha ne touche pas le role de la meme personne dans Beta',mB.allowed===true,J(mB.allowed));
   await pic.upgradeCanister({canisterId:m.e,sender:owner,wasm:wE,arg:IDL.encode([IDL.Principal],[admin]),upgradeModeOptions:keep});await pic.stopCanister({canisterId:m.e,sender:owner});await pic.startCanister({canisterId:m.e,sender:owner});
   const ko3=await m.T(S.k).agir(A,{createDraft:null});check('R-6','Apres mise a jour puis arret et redemarrage du registre : le droit retire reste retire (aucun retablissement automatique)',J(ko3.err)===J({refuse:{forbidden:null}}),J(ko3));
   const stale=await m.E(X.k).restoreMember(A,S.id,0n);const rs=await m.E(X.k).restoreMember(A,S.id,await mver(m,A,S.id));const ok3=await m.T(S.k).agir(A,{createDraft:null});
   check('R-2','Retablissement uniquement par un acte explicite de la direction ; version perimee refusee',er(stale)==='stale'&&'ok' in rs&&'ok' in ok3,J([stale,rs,ok3]));
   // R9 : autorisation devenue obsolete pendant une operation en deux temps
   const pr=await m.T(S.k).preparer(A,{publishOffer:null});await m.E(X.k).revokeMember(A,S.id,await mver(m,A,S.id));const fin=await m.T(S.k).terminer(pr.ok);const vt=await m.T(admin).vue();
   check('R-3','R9 : droit retire entre la preparation et la fin d une operation : la fin est refusee, rien n est execute','ok' in pr&&J(fin.err)===J({refuse:{forbidden:null}})&&vt.enAttente===0n,J([pr,fin,vt.total]));
   await m.E(X.k).restoreMember(A,S.id,await mver(m,A,S.id));
   // Autorisation trop tardive (validite nulle) puis registre injoignable
   await m.E(admin).setDecisionTtl(0n);const tard=await m.T(S.k).agir(A,{createDraft:null});const trop=await m.E(admin).setDecisionTtl(61000000000n);await m.E(admin).setDecisionTtl(5000000000n);
   check('R-4','Autorisation recue hors de sa duree de validite : refusee (simule par une validite nulle) ; validite superieure a 60 s impossible a regler',J(tard.err)===J({tropTard:null})&&er(trop)==='invalid',J([tard,trop]));
   await pic.stopCanister({canisterId:m.e,sender:owner});const down=await m.T(S.k).agir(A,{createDraft:null});await pic.startCanister({canisterId:m.e,sender:owner});const up=await m.T(S.k).agir(A,{createDraft:null});
   check('R-5','Registre injoignable : operation refusee (« verification indisponible »), jamais autorisee par defaut ; reprise normale au retour',J(down.err)===J({indisponible:null})&&'ok' in up,J([down,up]));
   // ===================== 4. Suspension, cloture, echeance =====================
   const sB0=await seq(m,B);await m.E(admin).setHold(A,true,await ver(m,A));bad=[];
   for(const [p,ro] of [[X,'chief'],...roles]){const mx=await matrice(m,A,p.k);for(const op of OPS){const has=PERMS[ro].includes(NEED[op]);const want=!has?'forbidden':(HOLD_OK.includes(op)?'ok':'suspended');if(mx[op]!==want)bad.push(ro+'.'+op+'='+mx[op])}}
   check('S-1','Agence suspendue : 120 decisions. Seuls restent le retrait d offre et l annulation (direction, commercial : D1), leur lecture, et la reponse aux pelerins (F2)',bad.length===0,J(bad));
   const h1=await m.E(X.k).setMember(A,Z.id,{sales:null},0n),h2=await m.E(X.k).restrictMember(A,F.id,await mver(m,A,F.id)),h3=await m.E(X.k).restoreMember(A,F.id,await mver(m,A,F.id)),h4=await m.E(X.k).updateProfile(A,await ver(m,A),'a','b');const dF=await dec(m,A,F.k,'supportReply');const dBeta=await dec(m,B,Y.k,'createDraft');const sB1=await seq(m,B);
   check('S-2','Sous suspension : ajout et retablissement refuses, RETRAIT d un membre possible ; l autre agence n est pas touchee',er(h1)==='suspended'&&'ok' in h2&&er(h3)==='suspended'&&er(h4)==='suspended'&&!dF.allowed&&dBeta.allowed&&sB0===sB1,J([h1,h2,h3,h4,dF.allowed,dBeta.allowed,sB0,sB1]));
   await m.E(admin).setHold(A,false,await ver(m,A));const dS2=await dec(m,A,S.k,'createDraft'),dF2=await dec(m,A,F.k,'readFiles');
   check('S-3','Levee de la suspension : les droits ordinaires reviennent ; le membre retire pendant la suspension reste retire',dS2.allowed&&!dF2.allowed,J([dS2.allowed,dF2.allowed]));
   // Suspension de la direction
   await m.E(admin).suspendChief(A,await ver(m,A));r=(await m.E(admin).agency(A)).ok;const cs=await m.E(X.k).setMember(A,Z.id,{sales:null},0n),dcs=await dec(m,A,S.k,'createDraft');await m.E(admin).liftChiefSuspension(A,await ver(m,A));const dcs2=await dec(m,A,S.k,'createDraft');
   check('S-6','Direction suspendue : agence en attente (motif affiche), actes de direction refuses, operations fermees ; levee explicite',st(r.state)==='pending'&&st(r.pendingReason[0])==='chiefSuspended'&&er(cs)==='forbidden'&&st(dcs.blockedBy[0])==='notOperational'&&dcs2.allowed,J([st(r.state),cs,dcs.allowed,dcs2.allowed]));
   // ===================== 5. Conditions de la plateforme =====================
   const p0=await dec(m,A,X.k,'publishOffer');await m.E(admin).publishPolicy('Conditions v2','hash-v2');const p1_=await dec(m,A,X.k,'publishOffer'),p1b=await dec(m,A,X.k,'createDraft');const vieux=await m.E(X.k).acceptPolicy(A,1n),parS=await m.E(S.k).acceptPolicy(A,2n);const okp=await m.E(X.k).acceptPolicy(A,2n),rej=await m.E(X.k).acceptPolicy(A,2n);const p2_=await dec(m,A,X.k,'publishOffer');
   check('P-1','Nouvelle version des conditions : publication fermee jusqu a acceptation par la direction ; brouillons toujours possibles ; ancienne version refusee ; rejeu sans second effet',p0.allowed&&st(p1_.blockedBy[0])==='policyRequired'&&p1b.allowed&&er(vieux)==='stale'&&er(parS)==='forbidden'&&okp.ok===true&&rej.ok===false&&p2_.allowed,J([p0.allowed,p1_.allowed,vieux,parS,okp,rej,p2_.allowed]));
   // ===================== 6. Remplacement de la direction =====================
   const sBa=await seq(m,B);const nY=(await m.E(admin).proposeChief(A,Z.id,'n-Z')).ok;const dbl=await m.E(admin).proposeChief(A,Y.id,'n-autre');
   // analogue de R1e : un autre changement d etat survient pendant que la nomination est ouverte
   await m.E(X.k).setMember(A,Ro.id,{logistics:null},await mver(m,A,Ro.id));const avant=await m.T(X.k).agir(A,{createDraft:null});
   const sqA=await seq(m,A);const accZ=await m.E(Z.k).acceptChief(nY);const sqB=await seq(m,A);const rejZ=await m.E(Z.k).acceptChief(nY);const sqC=await seq(m,A);
   const xApres=await m.T(X.k).agir(A,{createDraft:null}),xSur=await m.T(X.k).agir(A,{suspendOffer:null}),xLit=await m.E(X.k).agency(A),xMem=await m.E(X.k).myMemberships(),xActe=await m.E(X.k).setMember(A,Y.id,{sales:null},0n);
   r=(await m.E(admin).agency(A)).ok;const zPub=await dec(m,A,Z.k,'publishOffer'),zBr=await dec(m,A,Z.k,'createDraft');
   check('D-1','Remplacement : bascule en un seul acte. L ancienne direction perd TOUT (operations, lecture, appartenance, actes) des l acceptation (D2)',accZ.ok===true&&'ok' in avant&&J(xApres.err)===J({refuse:{forbidden:null}})&&J(xSur.err)===J({refuse:{forbidden:null}})&&er(xLit)==='forbidden'&&xMem.length===0&&er(xActe)==='forbidden'&&r.chief[0]===Z.id&&st(r.state)==='active',J([accZ,xApres,xSur,er(xLit),xMem.length,er(xActe)]));
   check('D-2','Acceptation rejouee apres une reponse perdue : aucun second effet, le numero d etat ne bouge pas',rejZ.ok===false&&sqB>sqA&&sqC===sqB,J([rejZ,sqA,sqB,sqC]));
   check('D-3','Un changement d etat survenu pendant la nomination ne bloque pas la bascule (le defaut R1e n existe plus : aucun etat intermediaire a synchroniser) ; une seule nomination ouverte a la fois',accZ.ok===true&&er(dbl)==='conflict',J([accZ,dbl]));
   check('D-3b','La nouvelle direction doit reaccepter les conditions avant de publier (D3) ; les brouillons restent possibles',st(zPub.blockedBy[0])==='policyRequired'&&zBr.allowed,J([zPub.allowed,zBr.allowed]));
   const sBb=await seq(m,B);const yChef=await dec(m,B,Y.k,'manageTeam');check('D-8','L autre agence est restee strictement independante pendant le remplacement',sBa===sBb&&yChef.allowed,J([sBa,sBb,yChef.allowed]));
   const ret=await m.E(Z.k).setMember(A,X.id,{readOnly:null},0n);const xRo=await dec(m,A,X.k,'readOffers'),xNo=await dec(m,A,X.k,'createDraft');
   check('D-5','L ancienne direction ne revient que par un acte explicite de la nouvelle, dans un autre role',ret.ok===1n&&xRo.allowed&&!xNo.allowed,J([ret,xRo.allowed,xNo.allowed]));
   // Nomination annulee, puis expiree
   const nA=(await m.E(admin).proposeChief(A,Y.id,'n-ann')).ok;await m.E(admin).cancelNomination(nA);const apAnn=await m.E(Y.k).acceptChief(nA);
   const nE=(await m.E(admin).proposeChief(A,Y.id,'n-exp')).ok;await pic.advanceTime(8*DAY);await pic.tick();const apExp=await m.E(Y.k).acceptChief(nE);r=(await m.E(admin).agency(A)).ok;
   check('D-4','Nomination annulee ou expiree : acceptation refusee, la direction en place reste en place',er(apAnn)==='conflict'&&er(apExp)==='expired'&&r.chief[0]===Z.id,J([apAnn,apExp]));
   // Remplacement sous suspension
   await m.E(admin).setHold(A,true,await ver(m,A));const nH=(await m.E(admin).proposeChief(A,Y.id,'n-hold')).ok;const aH=await m.E(Y.k).acceptChief(nH);r=(await m.E(admin).agency(A)).ok;const yD1=await dec(m,A,Y.k,'suspendOffer'),yNo=await dec(m,A,Y.k,'createDraft'),zOut=await dec(m,A,Z.k,'suspendOffer');
   check('D-7','Remplacement sous suspension : la bascule se fait, la suspension demeure, l ancienne direction est sortie',aH.ok===true&&r.hold===true&&r.chief[0]===Y.id&&yD1.allowed&&st(yNo.blockedBy[0])==='suspended'&&!zOut.allowed,J([aH,r.hold,yD1.allowed,yNo.allowed,zOut.allowed]));
   await m.E(admin).setHold(A,false,await ver(m,A));
   // Le dernier moyen de recuperation d un compte porteur de role ne peut pas etre retire
   const rmR=await m.E(Y.k).removeRecovery(Y.r);check('C-8','D8 : le dernier moyen de recuperation d un compte qui porte un role ne peut pas etre retire',er(rmR)==='recoveryRequired',J(rmR));
   // Recuperation d un compte porteur de role : role conserve, ancienne cle sans droit
   const nk=P(220);await m.E(Y.r).recover(nk);const oldD=await m.T(Y.k).agir(B,{createDraft:null}),newD=await m.T(nk).agir(B,{createDraft:null});
   check('C-10','Compte recupere : le role de direction suit le compte ; l ancienne cle perd tout droit a l operation suivante',J(oldD.err)===J({refuse:{forbidden:null}})&&'ok' in newD,J([oldD,newD]));Y.k=nk;
   // ===================== 7. Echeance et cloture =====================
   const C=(await m.E(admin).registerAgency({name:'Agence Courte',country:'CM',city:'Yaounde',reference:'REF-C',validUntil:BigInt(await pic.getTime()+2*DAY)*1000000n,key:'C'})).ok;await m.E(admin).activate(C,await ver(m,C));const nC=(await m.E(admin).proposeChief(C,L.id,'n-C')).ok;await m.E(L.k).acceptChief(nC);
   const c0=await dec(m,C,L.k,'createDraft');await pic.advanceTime(3*DAY);await pic.tick();const c1=await dec(m,C,L.k,'createDraft');r=(await m.E(admin).agency(C)).ok;
   check('S-5','Agrement echu : etat « expire » calcule, operations fermees sans intervention',c0.allowed&&st(c1.blockedBy[0])==='notOperational'&&st(r.state)==='expired',J([c0.allowed,c1.allowed,st(r.state)]));
   await m.E(admin).closeAgency(C,await ver(m,C));const cl=await matrice(m,C,L.k);const cm=await m.E(L.k).setMember(C,Ro.id,{sales:null},0n);
   check('S-4','Agence close : aucune operation, aucun acte de direction',Object.values(cl).every(v=>v==='notOperational')&&er(cm)==='notOperational',J([cl.createDraft,cm]));
   // ===================== 8. Listes de la plateforme, fraicheur =====================
   const q=(o)=>({state:[],country:[],text:[],sort:{id:null},descending:false,offset:0n,limit:100n,...o});
   const l1=(await m.E(admin).registry(q({}))).ok,l2=(await m.E(admin).registry(q({sort:{name:null},descending:true}))).ok,l3=(await m.E(admin).registry(q({text:['BETA']}))).ok,l4=(await m.E(admin).registry(q({state:[{closed:null}]}))).ok,l5=(await m.E(admin).registry(q({limit:2n,offset:2n}))).ok,l6=await m.E(X.k).registry(q({}));
   check('L-1','Registre : tri par nom, recherche sans casse, filtre par etat, pagination ; reserve a la plateforme',l1.total===3n&&l2.items.map(x=>x.name).join('|')==='Agence Courte|Agence Beta|Agence Alpha'&&l3.total===1n&&l3.items[0].id===B&&l4.total===1n&&l4.items[0].id===C&&l5.items.length===1&&er(l6)==='forbidden',J([l1.total,l2.items.map(x=>x.name),l3.total,l4.total,l5.items.length,er(l6)]));
   const ch0=await m.E(X.k).changes();await m.E(admin).agency(A);await m.E(X.k).myMemberships();const ch1=await m.E(X.k).changes();await m.E(Y.k).setMember(B,Ro.id,{sales:null},0n);const ch2=await m.E(X.k).changes();
   check('L-2','Repere de fraicheur : inchange par les lectures, avance a chaque modification',ch0===ch1&&ch2>ch1,J([ch0,ch1,ch2]));
   // ===================== 9. Export, reprise, mise a jour =====================
   const dump=async(E)=>{const o={meta:(await E.exportMeta()).ok};for(const k of ['Accounts','Agencies','Members','Nominations','Policies','Events']){let off=0n,items=[];for(;;){const pg=(await E['export'+k](off,100n)).ok;items=items.concat(pg.items);off+=100n;if(off>=pg.total)break}o[k]=items}return o};
   const d1=await dump(m.E(admin));const sample=async(mm,eid)=>{const o=[];for(const [p,a_] of [[Y.k,B],[Y.k,A],[S.k,A],[S.k,B],[X.k,A],[F.k,A],[L.k,C]])o.push(J(await matrice(mm,a_,p)));return o.join('#')};const s1_=await sample(m);
   await pic.upgradeCanister({canisterId:m.e,sender:owner,wasm:wE,arg:IDL.encode([IDL.Principal],[admin]),upgradeModeOptions:keep});const d2=await dump(m.E(admin));
   check('U-1','Mise a jour du registre : toutes les donnees exportees sont identiques avant et apres',J(d1)===J(d2),[d1.Accounts.length,d1.Agencies.length,d1.Members.length,d1.Events.length].join('/'));
   const e2=await mk(wE,admin);const E2=p=>{const a=pic.createActor({canisterId:e2,idlFactory:idlE});a.setPrincipal(p);return a};
   const nonAdmR=await E2(X.k).restoreBegin(1n),mauvais=await E2(admin).restoreBegin(99n);await E2(admin).restoreBegin(1n);const pendant=await E2(P(230)).register();
   const lot=async(k,xs)=>{for(let i=0;i<xs.length;i+=100){const r_=await E2(admin)['restore'+k](xs.slice(i,i+100));if(!('ok' in r_))throw new Error(k+J(r_))}};
   for(const k of ['Accounts','Agencies','Members','Nominations','Policies','Events'])await lot(k,d1[k]);
   const badMeta=await E2(admin).restoreFinish({...d1.meta,nextAccount:1n});const fin2=await E2(admin).restoreFinish(d1.meta);const d3=await dump(E2(admin));
   check('X-1','Export puis reprise sur une instance VIERGE : donnees identiques, compteurs compris ; reprise reservee, schema verifie, compteurs incoherents refuses',J(d1)===J(d3)&&er(nonAdmR)==='forbidden'&&er(mauvais)==='invalid'&&er(pendant)==='unavailable'&&er(badMeta)==='invalid'&&fin2.ok===true,J([er(nonAdmR),er(mauvais),er(pendant),er(badMeta),fin2]));
   const m2={e:e2,E:E2};const s2_=await (async()=>{const o=[];for(const [p,a_] of [[Y.k,B],[Y.k,A],[S.k,A],[S.k,B],[X.k,A],[F.k,A],[L.k,C]]){const mx={};for(const op of OPS){const d=(await E2(admin).decide(a_,p,{[op]:null})).ok;mx[op]=d.allowed?'ok':st(d.blockedBy[0])}o.push(J(mx))}return o.join('#')})();
   const neuf=await E2(P(231)).register();const encore=await E2(admin).restoreBegin(1n);
   check('X-2','Apres reprise : 140 decisions identiques a l original ; le prochain compte recoit un numero neuf ; une seconde reprise sur instance non vierge est refusee',s1_===s2_&&neuf.ok===d1.meta.nextAccount&&er(encore)==='conflict',J([s1_===s2_,neuf,d1.meta.nextAccount,encore]));
   // ===================== 10. Administration de la plateforme =====================
   const na=P(240);await m.E(admin).proposeAdmin(na);const voleur=await m.E(X.k).acceptAdmin();await m.E(na).acceptAdmin();const ancien=await m.E(admin).registerAgency({...i,key:'zz'}),nouveau=await m.E(na).myAdmin();
   check('G-1','Transfert de l administration en deux temps : seul le destinataire accepte ; l ancien administrateur perd ses pouvoirs',er(voleur)==='forbidden'&&er(ancien)==='forbidden'&&nouveau===true,J([voleur,ancien,nouveau]))}
  // ===================== 11. Complement 29A : debit, reprise, aides, plafonds, compatibilite =====================
  {const m=await monde();const X=await personne(m),S=await personne(m),F=await personne(m);const A=await agence(m,'Agence Alpha','A',X);await m.E(X.k).setMember(A,S.id,{sales:null},0n);await m.E(X.k).setMember(A,F.id,{files:null},0n);
   await m.E(admin).setWriteLimit(3n);const q=P(150);const w=[];for(let i=0;i<5;i++)w.push(await m.E(q).register());const autre=await m.E(P(151)).register();
   const cx=[];for(let i=0;i<4;i++)cx.push(await m.E(X.k).updateProfile(A,await ver(m,A),'a'+i,'c'));const restr=await m.E(X.k).restrictMember(A,S.id,await mver(m,A,S.id));
   await pic.advanceTime(DAY);await pic.tick();const demain=await m.E(q).register();const zero=await m.E(admin).setWriteLimit(0n),nonAdm=await m.E(X.k).setWriteLimit(9n);
   check('N-1','Limite de debit : au-dela du quota du jour, les ecritures d un COMPTE sont refusees (R3 : la creation du compte ne compte pas, une cle sans compte ne prend aucune ligne) ; les autres comptes ne sont pas touches ; remise a zero le lendemain ; reglage reserve a la plateforme',w.slice(0,4).every(x=>'ok' in x)&&er(w[4])==='limit'&&'ok' in autre&&'ok' in demain&&er(zero)==='invalid'&&er(nonAdm)==='forbidden',J([w.map(er),er(autre),er(demain)]));
   check('N-1b','Le RETRAIT d un membre n est jamais freine par la limite de debit, meme quand la direction a epuise son quota',cx.filter(x=>'ok' in x).length<4&&cx.some(x=>er(x)==='limit')&&'ok' in restr,J([cx.map(er),er(restr)]));
   await m.E(admin).setWriteLimit(500n);
   // Aides par regles
   const B=(await m.E(admin).registerAgency({name:'Agence Beta',country:'CM',city:'Douala',reference:'REF-B',validUntil:BigInt(await pic.getTime()+10*DAY)*1000000n,key:'B'})).ok;
   const h0=(await m.E(admin).agencyHints(B)).ok.map(st);await m.E(admin).activate(B,await ver(m,B));const nB=(await m.E(admin).proposeChief(B,F.id,'nB')).ok;const h1=(await m.E(admin).agencyHints(B)).ok.map(st);const mh=(await m.E(F.k).myHints()).map(st);
   await m.E(F.k).acceptChief(nB);await m.E(admin).publishPolicy('Conditions v1','hash-v1');const h2=(await m.E(F.k).agencyHints(B)).ok.map(st);await m.E(F.k).acceptPolicy(B,1n);await m.E(F.k).setMember(B,X.id,{sales:null},0n);const h3=(await m.E(F.k).agencyHints(B)).ok.map(st);
   const hA=(await m.E(X.k).agencyHints(A)).ok.map(st);const ext=await m.E(S.k).agencyHints(B);const nouveau=(await m.E(P(152)).myHints()).map(st);
   check('H-1','Aide par regles pour l assistant : des codes, jamais de phrases. Suite attendue pour une agence neuve, puis activee, puis dirigee, puis complete',J(h0)===J(['notActivated','noChief','expiresSoon','policyNotAccepted','noTeam'])&&J(h1)===J(['noChief','expiresSoon','policyNotAccepted','nominationPending','noTeam'])&&J(h2)===J(['expiresSoon','policyNotAccepted','noTeam'])&&J(h3)===J(['expiresSoon']),J([h0,h1,h2,h3]));
   check('H-2','Aide personnelle : nomination en attente, une seule cle ; inconnu = pas de compte ; membre retire signale dans l agence ; un tiers ne lit pas l aide d une autre agence',mh.includes('nominationWaiting')&&mh.includes('singleKey')&&J(nouveau)===J(['noAccount'])&&hA.includes('inactiveMembers')&&er(ext)==='forbidden',J([mh,nouveau,hA,er(ext)]));
   // Compatibilite : le registre du message 29 (v3.0) mis a jour vers celui-ci conserve tout
   const old=await mk(path.join(__dirname,'ref/Entreprise-v3.0.wasm'),admin);const O=p_=>{const a=pic.createActor({canisterId:old,idlFactory:idlE});a.setPrincipal(p_);return a};
   const k=P(160),rk=P(161);await O(k).register();await O(k).setRecovery(rk);const ao=(await O(admin).registerAgency({name:'Ancienne',country:'CM',city:'Douala',reference:'R',validUntil:far,key:'o'})).ok;await O(admin).activate(ao,1n);const no=(await O(admin).proposeChief(ao,1n,'no')).ok;await O(k).acceptChief(no);
   const av=[J((await O(admin).exportAccounts(0n,100n)).ok.items),J((await O(admin).exportAgencies(0n,100n)).ok.items),J((await O(admin).exportMembers(0n,100n)).ok.items),J((await O(admin).exportEvents(0n,100n)).ok.items)];
   await pic.upgradeCanister({canisterId:old,sender:owner,wasm:wE,arg:IDL.encode([IDL.Principal],[admin]),upgradeModeOptions:keep});
   const ap=[J((await O(admin).exportAccounts(0n,100n)).ok.items),J((await O(admin).exportAgencies(0n,100n)).ok.items),J((await O(admin).exportMembers(0n,100n)).ok.items),J((await O(admin).exportEvents(0n,100n)).ok.items)];const meta=(await O(admin).exportMeta()).ok;const hint=(await O(k).agencyHints(ao)).ok.map(st);
   check('U-2','Mise a jour du registre livre au message 29 vers cette version : comptes, agences, membres et journal identiques ; les nouveautes fonctionnent ; limite de debit a sa valeur par defaut',J(av)===J(ap)&&meta.writeLimit===500n&&hint.includes('policyNotAccepted'),J([J(av)===J(ap),meta.writeLimit,hint]));
   // Reprise : une cle presente dans deux comptes est refusee
   const d={acc:(await m.E(admin).exportAccounts(0n,100n)).ok.items,meta:(await m.E(admin).exportMeta()).ok};const e3=await mk(wE,admin);const E3=p_=>{const a=pic.createActor({canisterId:e3,idlFactory:idlE});a.setPrincipal(p_);return a};
   await E3(admin).restoreBegin(1n);const faux=d.acc.map((a_,i)=>i===1?{...a_,keys:[d.acc[0].keys[0]]}:a_);await E3(admin).restoreAccounts(faux);const refus=await E3(admin).restoreFinish(d.meta);const ferme=await E3(P(170)).register();
   check('X-3','Reprise : une cle rattachee a deux comptes est detectee ; la reprise ne se termine pas et le service reste ferme',er(refus)==='invalid'&&er(ferme)==='unavailable',J([refus,er(ferme)]))}
  // Plafonds : variante d essai, meme code, quatre constantes reduites (12 comptes, 3 agences, 3 membres, 40 evenements)
  {const e=await mk(path.join(__dirname,'variante/build/Entreprise.wasm'),admin);const E=p_=>{const a=pic.createActor({canisterId:e,idlFactory:idlE});a.setPrincipal(p_);return a};const m={E};
   const ps=[];for(let i=0;i<12;i++)ps.push(await personne(m));const treize=await E(P(180)).register();
   const ags=[];for(let i=0;i<3;i++)ags.push(await E(admin).registerAgency({name:'Ag'+i,country:'CM',city:'Douala',reference:'R'+i,validUntil:far,key:'k'+i}));const quatre=await E(admin).registerAgency({name:'Ag4',country:'CM',city:'Douala',reference:'R4',validUntil:far,key:'k4'});
   await E(admin).activate(1n,1n);const n=(await E(admin).proposeChief(1n,ps[0].id,'n')).ok;await E(ps[0].k).acceptChief(n);const mb=[];for(let i=1;i<=3;i++)mb.push(await E(ps[0].k).setMember(1n,ps[i].id,{sales:null},0n));
   check('K-1','Plafonds (variante reduite) : 13e compte, 4e agence et membre au-dela du plafond refuses avec « limite »',er(treize)==='limit'&&ags.every(x=>'ok' in x)&&er(quatre)==='limit'&&'ok' in mb[0]&&'ok' in mb[1]&&er(mb[2])==='limit',J([er(treize),er(quatre),mb.map(er)]));
   let vv=1n;for(let i=0;i<8;i++){await E(ps[0].k).revokeMember(1n,ps[1].id,vv);await E(ps[0].k).restoreMember(1n,ps[1].id,vv+1n);vv+=2n}   // remplit le journal au-dela de son plafond
   const m0=(await E(admin).exportMeta()).ok;const ev0=(await E(admin).exportEvents(0n,1n)).ok.total;const r1=await E(ps[0].k).revokeMember(1n,ps[1].id,vv),r2=await E(ps[0].k).restoreMember(1n,ps[1].id,vv+1n);const m1=(await E(admin).exportMeta()).ok;const ev1=(await E(admin).exportEvents(0n,1n)).ok.total;
   check('K-2','Journal plein (40 evenements) : les actions continuent, rien n est efface, un compteur compte les actions non journalisees',ev0===40n&&ev1===40n&&'ok' in r1&&'ok' in r2&&m1.unlogged===m0.unlogged+2n&&m0.unlogged>0n,J([ev0,ev1,er(r1),er(r2),m0.unlogged,m1.unlogged]))}
  // ===================== 12. Acces par code (annexe A4) =====================
  {const m=await monde();const X=await personne(m),Y=await personne(m),Ind=await personne(m);const A=await agence(m,'Agence Alpha','A',X),B=await agence(m,'Agence Beta','B',Y);await politique(m,A,X);
   const full={role:[],activeOnly:false,offset:0n,limit:100n};const ALPHA=/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
   const i1=await m.E(X.k).inviteMember(A,{sales:null}),i2=await m.E(X.k).inviteMember(A,{files:null});const now=BigInt(await pic.getTime())*1000000n;
   const pasChef=await m.E(Y.k).inviteMember(A,{sales:null}),roleChef=await m.E(X.k).inviteMember(A,{chief:null});
   check('Q-1','Invitation : code de 8 signes sans 0, O, 1, I ; valable 24 heures ; deux codes differents ; reserve a la direction de l agence ; le role de direction ne s invite pas',i1.ok&&ALPHA.test(i1.ok.code)&&ALPHA.test(i2.ok.code)&&i1.ok.code!==i2.ok.code&&i1.ok.expiresAt-now<86401000000000n&&i1.ok.expiresAt-now>86399000000000n&&er(pasChef)==='forbidden'&&er(roleChef)==='invalid',J([i1.ok&&i1.ok.code.length,er(pasChef),er(roleChef)]));
   const tel=P(120),voleur=P(121);const r1=await m.E(tel).redeem(i1.ok.code);const acc=await m.E(tel).myAccess();const mm=await m.E(tel).myMemberships();const op=await m.T(tel).agir(A,{createDraft:null});const r1b=await m.E(voleur).redeem(i1.ok.code);
   check('Q-2','Premier usage du code : le telephone recoit un compte, le role prevu et un acces parraine par l agence ; il agit aussitot ; le meme code rejoue par un autre est refuse',r1.ok>0n&&J(acc)===J({sponsored:A})&&mm.length===1&&st(mm[0].role)==='sales'&&'ok' in op&&er(r1b)==='notFound',J([r1,acc,mm.length,er(r1b)]));
   const S=r1.ok;const faux=await m.E(P(122)).redeem('ZZZZZZZZ'),anonyme=await m.E(Principal.anonymous()).redeem(i2.ok.code);
   await pic.advanceTime(25*3600*1000);await pic.tick();const tard=await m.E(P(123)).redeem(i2.ok.code);
   check('Q-3','Code inconnu, code expire apres 24 heures, appelant anonyme : refuses',er(faux)==='notFound'&&er(tard)==='notFound'&&er(anonyme)==='unauthenticated',J([er(faux),er(tard),er(anonyme)]));
   const autre=await m.E(Y.k).setMember(B,S,{sales:null},0n);const ib=await m.E(Y.k).inviteMember(B,{sales:null});const rb=await m.E(tel).redeem(ib.ok.code);
   check('Q-4','Un compte entre par code reste dans SON agence : une autre agence ne peut ni l ajouter ni l inviter',er(autre)==='forbidden'&&er(rb)==='forbidden',J([er(autre),er(rb)]));
   const nC=(await m.E(admin).proposeChief(B,S,'n-sp'));const acS=nC.ok?await m.E(tel).acceptChief(nC.ok):nC;if(nC.ok)await m.E(admin).cancelNomination(nC.ok);
   check('Q-8','Un compte entre par code ne peut pas devenir direction d une agence',er(acS)==='recoveryRequired',J([nC,acS]));
   // Rattachement apres perte du telephone
   const rkB=await m.E(Y.k).issueRelink(A,S),rkInd=await m.E(X.k).issueRelink(A,X.id);const rk=await m.E(X.k).issueRelink(A,S);const tel2=P(124);const rr=await m.E(tel2).redeem(rk.ok.code);
   const vieux=await m.E(tel).myAccount(),vieuxOp=await m.T(tel).agir(A,{createDraft:null}),neufOp=await m.T(tel2).agir(A,{createDraft:null});const jl=(await m.E(X.k).agencyLog(A,0n,100n)).ok.items.map(e=>e.action);
   check('Q-5','Telephone perdu : seule l agence d origine donne un code de rattachement ; le nouveau telephone retrouve le MEME compte et son role ; l ancien est coupe dans le meme acte ; le journal de l agence le note',er(rkB)==='forbidden'&&er(rkInd)==='forbidden'&&rr.ok===S&&er(vieux)==='notFound'&&J(vieuxOp.err)===J({refuse:{forbidden:null}})&&'ok' in neufOp&&jl.includes('code.relink')&&jl.includes('code.relinkUsed'),J([er(rkB),er(rkInd),rr,er(vieux),jl.filter(x=>x.startsWith('code'))]));
   // Second telephone, par le titulaire lui-meme
   const dc=await m.E(tel2).issueDeviceCode();const tel3=P(125);const rd=await m.E(tel3).redeem(dc.ok.code);const k3=(await m.E(tel3).myAccount()).ok;const o2=await m.T(tel2).agir(A,{createDraft:null}),o3=await m.T(tel3).agir(A,{createDraft:null});const rd2=await m.E(P(126)).redeem(dc.ok.code);
   check('Q-6','Second telephone : le titulaire genere le code sur l appareil reconnu ; les deux appareils agissent sur le meme compte ; code a usage unique',rd.ok===S&&k3.id===S&&k3.keys.length===2&&'ok' in o2&&'ok' in o3&&er(rd2)==='notFound',J([rd,k3.keys.length,er(rd2)]));
   // Sous suspension : plus d invitation, mais le rattachement reste possible
   await m.E(admin).setHold(A,true,await ver(m,A));const ih=await m.E(X.k).inviteMember(A,{files:null}),rh=await m.E(X.k).issueRelink(A,S);await m.E(admin).setHold(A,false,await ver(m,A));
   check('Q-10','Agence suspendue : aucune nouvelle invitation ; le rattachement d un membre existant reste possible',er(ih)==='suspended'&&'ok' in rh,J([er(ih),er(rh)]));
   // Inscription libre, puis invitation
   const libre=P(127);const idL=(await m.E(libre).register()).ok;const a0=await m.E(libre).myAccess();const il=await m.E(X.k).inviteMember(A,{readOnly:null});const rl=await m.E(libre).redeem(il.ok.code);const a1=await m.E(libre).myAccess();const inconnu=await m.E(P(128)).myAccess();
   check('Q-9','Inscription libre sans code : compte « libre », sans aucun droit d agence ; invite ensuite, il garde son numero et devient parraine',J(a0)===J({open:null})&&rl.ok===idL&&J(a1)===J({sponsored:A})&&J(inconnu)===J({none:null}),J([a0,rl,a1,inconnu]));
   // Export et reprise avec les parrainages
   const dump=async(E,avecSp)=>{const o={meta:(await E.exportMeta()).ok};for(const k of ['Accounts','Agencies','Members','Nominations','Policies','Events','Sponsors']){let off=0n,items=[];for(;;){const pg=(await E['export'+k](off,100n)).ok;items=items.concat(pg.items);off+=100n;if(off>=pg.total)break}o[k]=items}return o};
   const d1=await dump(m.E(admin));const reprise=async(sans)=>{const e=await mk(wE,admin);const E=p_=>{const a=pic.createActor({canisterId:e,idlFactory:idlE});a.setPrincipal(p_);return a};await E(admin).restoreBegin(1n);
     for(const k of ['Accounts','Agencies','Members','Nominations','Policies','Events','Sponsors']){if(sans&&k==='Sponsors')continue;for(let i=0;i<d1[k].length;i+=100){const r_=await E(admin)['restore'+k](d1[k].slice(i,i+100));if(!('ok' in r_))throw new Error(k+J(r_))}}return {E,fin:await E(admin).restoreFinish(d1.meta)}};
   const sansSp=await reprise(true),avec=await reprise(false);const d2=await dump(avec.E(admin));const sp2=(await avec.E(X.k).sponsored(A)).ok;const acc2=await avec.E(tel2).myAccess();
   check('Q-11','Export et reprise : les parrainages suivent ; sans eux la reprise est refusee (un membre sans secours ni parrain n est pas admissible) ; avec eux, donnees identiques',er(sansSp.fin)==='invalid'&&avec.fin.ok===true&&J(d1)===J(d2)&&d1.Sponsors.length===2&&sp2.length===2&&J(acc2)===J({sponsored:A}),J([er(sansSp.fin),avec.fin,d1.Sponsors.length,sp2.length]));
   // Independance : le membre enregistre son propre moyen de recuperation
   const rkAvant=await m.E(X.k).issueRelink(A,S);const sec=P(129);await m.E(tel2).setRecovery(sec);const a2=await m.E(tel2).myAccess();const rkApres=await m.E(X.k).issueRelink(A,S);const usage=await m.E(P(130)).redeem(rkAvant.ok.code);const versB=await m.E(Y.k).setMember(B,S,{readOnly:null},0n);const tjrs=await m.T(tel2).agir(A,{createDraft:null});
   check('Q-7','Independance : avec son propre moyen de recuperation, le compte ne peut plus etre rattache par l agence, un code de rattachement deja emis est annule, son role est conserve, et il peut rejoindre une autre agence',J(a2)===J({independent:null})&&er(rkApres)==='forbidden'&&er(usage)==='notFound'&&'ok' in versB&&'ok' in tjrs,J([a2,er(rkApres),er(usage),er(versB)]))}
  // Compatibilite : la reference commune R1 mise a jour vers cette version
  {const old=await mk(path.join(__dirname,'ref/Entreprise-v3.1-R1.wasm'),admin);const O=p_=>{const a=pic.createActor({canisterId:old,idlFactory:idlE});a.setPrincipal(p_);return a};
   const k=P(140),rk=P(141),k2=P(142),rk2=P(143);await O(k).register();await O(k).setRecovery(rk);await O(k2).register();await O(k2).setRecovery(rk2);const ao=(await O(admin).registerAgency({name:'Ancienne',country:'CM',city:'Douala',reference:'R',validUntil:far,key:'o'})).ok;await O(admin).activate(ao,1n);const no=(await O(admin).proposeChief(ao,1n,'no')).ok;await O(k).acceptChief(no);await O(k).setMember(ao,2n,{sales:null},0n);
   const lire=async()=>J([(await O(admin).exportAccounts(0n,100n)).ok.items,(await O(admin).exportAgencies(0n,100n)).ok.items,(await O(admin).exportMembers(0n,100n)).ok.items,(await O(admin).exportEvents(0n,100n)).ok.items,(await O(admin).exportMeta()).ok]);
   const av=await lire();await pic.upgradeCanister({canisterId:old,sender:owner,wasm:wE,arg:IDL.encode([IDL.Principal],[admin]),upgradeModeOptions:keep});const ap=await lire();const sp=(await O(admin).exportSponsors(0n,10n)).ok;const acc=await O(k2).myAccess();const inv=await O(k).inviteMember(ao,{files:null});
   check('U-3','Mise a jour de la reference commune R1 vers cette version : toutes les donnees identiques ; aucun parrainage invente ; les comptes existants sont « independants » ; l invitation fonctionne',av===ap&&sp.total===0n&&J(acc)===J({independent:null})&&'ok' in inv,J([av===ap,sp.total,acc,er(inv)]))}
  // ===================== 13. Reglages, numero de telephone, vitrine publique (annexes A5 et A6) =====================
  {const m=await monde();const X=await personne(m),Y=await personne(m),S=await personne(m);const A=await agence(m,'Agence Alpha','A',X),B=await agence(m,'Agence Beta','B',Y);await m.E(X.k).setMember(A,S.id,{sales:null},0n);
   const anonE=m.E(Principal.anonymous());const val=async k=>(await anonE.settings()).find(x=>x.key===k);
   const s0=await anonE.settings();const g1=await m.E(X.k).setSetting('lock.idleSeconds',600n),g2=await m.E(admin).setSetting('lock.idleSeconds',600n),g3=await m.E(admin).setSetting('lock.idleSeconds',5n),g4=await m.E(admin).setSetting('inconnu',1n),g5=await m.E(admin).setSetting('pin.minDigits',4n);const v1=await val('lock.idleSeconds');const pl=(await m.E(admin).platformLog(0n,100n)).ok.items.map(e=>e.action);
   check('G-2','Reglages : lisibles par tous, 13 options avec bornes et valeur de depart ; modifies par la plateforme seule ; valeur hors bornes et cle inconnue refusees ; code secret jamais sous 6 chiffres ; chaque changement est journalise',s0.length===13&&s0.every(x=>x.value===x.default&&x.min<=x.value&&x.value<=x.max)&&er(g1)==='forbidden'&&g2.ok===600n&&er(g3)==='invalid'&&er(g4)==='notFound'&&er(g5)==='invalid'&&v1.value===600n&&v1.default===300n&&pl.includes('setting.lock.idleSeconds'),J([s0.length,er(g1),g2,er(g3),er(g4),er(g5)]));
   // Inscription par numero
   const t1=P(150+40),t2=P(150+41),t3=P(150+42);const N1='+237650000001',N2='+237650000002';
   const d1=await m.E(t1).declarePhone(N1),d1b=await m.E(t1).declarePhone(N1);const bad=[await m.E(t2).declarePhone('650000001'),await m.E(t2).declarePhone('+2376'),await m.E(t2).declarePhone('+23765000000A')];const p1=await m.E(t1).myPhone(),acc1=await m.E(t1).myAccess();
   check('T-1','Inscription par numero : un seul geste cree le compte et declare le numero, niveau « non confirme » ; rejouee, meme compte ; numero mal forme refuse',d1.ok>0n&&d1b.ok===d1.ok&&bad.every(x=>er(x)==='invalid')&&p1[0].phone===N1&&st(p1[0].level)==='declared'&&J(acc1)===J({open:null}),J([d1,d1b,bad.map(er),p1]));
   // Deux comptes declarent le meme numero ; l'agence confirme le bon
   const d2=await m.E(t2).declarePhone(N1);const cTiers=await m.E(t3).confirmPhone(A,d1.ok,N1),cFaux=await m.E(S.k).confirmPhone(A,d1.ok,N2),cOk=await m.E(S.k).confirmPhone(A,d1.ok,N1),cRe=await m.E(S.k).confirmPhone(A,d1.ok,N1);
   const p1b=await m.E(t1).myPhone(),p2=await m.E(t2).myPhone();const d2b=await m.E(t2).declarePhone(N1);const cB=await m.E(Y.k).confirmPhone(B,d2.ok,N1);
   check('T-2','Confirmation par l agence : elle doit connaitre le numero (un mauvais numero est refuse sans rien reveler) ; un tiers ne confirme pas ; une fois confirme, le numero n appartient qu a ce compte et la declaration concurrente tombe',d2.ok>0n&&d2.ok!==d1.ok&&er(cTiers)==='forbidden'&&er(cFaux)==='notFound'&&cOk.ok===true&&cRe.ok===false&&J(p1b[0].level)===J({confirmed:A})&&p2.length===0&&er(d2b)==='conflict'&&er(cB)==='notFound',J([er(cTiers),er(cFaux),cOk,cRe,p1b,p2,er(d2b),er(cB)]));
   await m.E(admin).setHold(A,true,await ver(m,A));const cH=await m.E(t3).declarePhone(N2);const cHold=await m.E(S.k).confirmPhone(A,cH.ok,N2);await m.E(admin).setHold(A,false,await ver(m,A));
   await m.E(admin).setSetting('phone.agencyConfirm',0n);const cOff=await m.E(S.k).confirmPhone(A,cH.ok,N2);await m.E(admin).setSetting('phone.agencyConfirm',1n);
   await m.E(admin).setSetting('signup.free',0n);const ferme=await m.E(P(150+43)).declarePhone('+237650000009');await m.E(admin).setSetting('signup.free',1n);
   check('T-3','Options du proprietaire appliquees sans nouvelle version : confirmation par l agence coupee, inscription libre coupee ; une agence suspendue ne confirme pas',er(cHold)==='notOperational'&&er(cOff)==='unavailable'&&er(ferme)==='unavailable',J([er(cHold),er(cOff),er(ferme)]));
   // Verification automatique (service simule ; aucun message reel n'est envoye)
   const V=P(150+44);const ph0=await m.E(V).phoneSignIn(N2,P(150+45));await m.E(admin).setVerifier(V,true);const ph1=await m.E(V).phoneSignIn(N2,t3);await m.E(admin).setSetting('phone.autoVerify',1n);
   const vOk=await m.E(V).phoneSignIn(N2,t3);const p3=await m.E(t3).myPhone();const neuf=P(150+46);const vNew=await m.E(V).phoneSignIn('+237650000003',neuf);const pN=await m.E(neuf).myPhone();
   const tel2=P(150+47);const vMove=await m.E(V).phoneSignIn(N2,tel2);const ancien=await m.E(t3).myAccount(),nouveau=await m.E(tel2).myAccount();const usurp=await m.E(X.k).phoneSignIn(N2,P(150+48));
   check('T-4','Verification automatique (simulee) : fermee tant que l option est coupee ; reservee au service de verification ; numero verifie pour le compte existant ; numero inconnu = nouveau compte verifie ; nouveau telephone = MEME compte et ancien telephone coupe',er(ph0)==='forbidden'&&er(ph1)==='unavailable'&&vOk.ok===cH.ok&&st(p3[0].level)==='verified'&&vNew.ok>0n&&st(pN[0].level)==='verified'&&vMove.ok===cH.ok&&er(ancien)==='notFound'&&nouveau.ok.id===cH.ok&&er(usurp)==='forbidden',J([er(ph0),er(ph1),vOk,vNew,vMove,er(ancien),er(usurp)]));
   // Une confirmation d'agence ne donne jamais acces a un dossier existant ; une preuve verifiee l'emporte, sans transfert
   const intrus=P(150+60);const vI=await m.E(V).phoneSignIn(N1,intrus);const t1Compte=await m.E(t1).myAccount(),t1Tel=await m.E(t1).myPhone(),iTel=await m.E(intrus).myPhone(),iAcc=await m.E(intrus).myAccount();
   check('T-5','Un numero seulement confirme par une agence ne donne JAMAIS acces au compte existant : la personne qui prouve le numero recoit un compte NEUF ; l ancien compte garde ses acces, perd ce numero, et rien ne lui est pris d autre',vI.ok>0n&&vI.ok!==d1.ok&&t1Compte.ok.id===d1.ok&&t1Tel.length===0&&st(iTel[0].level)==='verified'&&iAcc.ok.id===vI.ok,J([vI,d1.ok,t1Tel,iTel]));
   // Compte independant : jamais repris par son numero, meme verifie
   const NX='+237650000010';await m.E(X.k).declarePhone(NX);const vX=await m.E(V).phoneSignIn(NX,X.k);const vol=await m.E(V).phoneSignIn(NX,P(150+49));const xTjrs=await m.E(X.k).myAccount(),xTel=await m.E(X.k).myPhone();
   const deuxVerif=await m.E(V).phoneSignIn(NX,neuf);
   check('T-6','Un compte a moyen de recuperation personnel (chef d agence) n est jamais repris par son numero, meme verifie ; un numero verifie pour un compte ne peut pas l etre pour un autre compte existant',vX.ok===X.id&&er(vol)==='forbidden'&&xTjrs.ok.id===X.id&&xTjrs.ok.keys.length===1&&st(xTel[0].level)==='verified'&&er(deuxVerif)==='conflict',J([vX,er(vol),er(deuxVerif)]));
   // Vitrine publique
   const C=(await m.E(admin).registerAgency({name:'Agence Gamma',country:'GA',city:'Libreville',reference:'REF-G',validUntil:far,key:'G'})).ok;await m.E(X.k).updateProfile(A,await ver(m,A),'Omra et Hajj depuis Douala','+237 600 00 00 00');
   const pub=await anonE.publicAgencies({country:[],text:[],offset:0n,limit:50n}),pubCM=await anonE.publicAgencies({country:['GA'],text:[],offset:0n,limit:50n}),pubT=await anonE.publicAgencies({country:[],text:['alpha'],offset:0n,limit:50n}),un=await anonE.publicAgency(A),pasActive=await anonE.publicAgency(C);
   await m.E(admin).setSetting('public.agencyContact',1n);const un2=await anonE.publicAgency(A);await m.E(admin).setSetting('public.agencyContact',0n);await m.E(admin).setHold(B,true,await ver(m,B));const pub2=await anonE.publicAgencies({country:[],text:[],offset:0n,limit:50n});
   const prive=[await anonE.agency(A),await anonE.members(A,{role:[],activeOnly:false,offset:0n,limit:10n}),await anonE.myAccount(),await anonE.declarePhone(N2)];
   check('V-1','Visiteur sans inscription : voit les agences actives (nom, ville, pays, agrement, presentation), recherche et filtre ; le contact direct n apparait que si le proprietaire l ouvre ; une agence non active ou suspendue disparait ; rien de prive n est lisible et rien n est modifiable',pub.total===2n&&pubCM.total===0n&&pubT.total===1n&&un[0].about==='Omra et Hajj depuis Douala'&&un[0].contact.length===0&&pasActive.length===0&&un2[0].contact[0]==='+237 600 00 00 00'&&pub2.total===1n&&Object.keys(un[0]).sort().join()==='about,city,contact,country,id,name,reference'&&prive.every(x=>er(x)==='unauthenticated'),J([pub.total,pubCM.total,pubT.total,un,pasActive.length,pub2.total,prive.map(er)]));
   await m.E(admin).setHold(B,false,await ver(m,B));
   // Export et reprise
   const tables=['Accounts','Agencies','Members','Nominations','Policies','Events','Sponsors','Phones'];const dump=async E=>{const o={meta:(await E.exportMeta()).ok,set:(await E.exportSettings()).ok};for(const k of tables){let off=0n,items=[];for(;;){const pg=(await E['export'+k](off,100n)).ok;items=items.concat(pg.items);off+=100n;if(off>=pg.total)break}o[k]=items}return o};
   const d=await dump(m.E(admin));const reprise=async(alt)=>{const e=await mk(wE,admin);const E=p_=>{const a=pic.createActor({canisterId:e,idlFactory:idlE});a.setPrincipal(p_);return a};await E(admin).restoreBegin(1n);
     for(const k of tables){const xs=(k==='Phones'&&alt)?alt:d[k];for(let i=0;i<xs.length;i+=100){const r_=await E(admin)['restore'+k](xs.slice(i,i+100));if(!('ok' in r_))throw new Error(k+J(r_))}}await E(admin).restoreSettings(d.set.settings,d.set.verifiers);return {E,fin:await E(admin).restoreFinish(d.meta)}};
   const ok=await reprise(null);const d2_=await dump(ok.E(admin));const double=d.Phones.map((x,i)=>i===1?{...x,phone:d.Phones[0].phone,level:d.Phones[0].level}:x);const ko=await reprise(double);const setR=(await ok.E(Principal.anonymous()).settings()).find(x=>x.key==='phone.autoVerify');
   check('X-4','Export et reprise : numeros, niveaux, reglages et service de verification suivent, donnees identiques ; deux comptes portant le meme numero confirme sont refuses',ok.fin.ok===true&&J(d)===J(d2_)&&d.Phones.length===4&&setR.value===1n&&er(ko.fin)==='invalid',J([ok.fin,d.Phones.length,setR.value,er(ko.fin)]))}
  // Compatibilite : la version 3.2 du message 32 mise a jour vers celle-ci
  {const old=await mk(path.join(__dirname,'ref/Entreprise-v3.2.wasm'),admin);const O=p_=>{const a=pic.createActor({canisterId:old,idlFactory:idlE});a.setPrincipal(p_);return a};
   const k=P(150+50),rk=P(150+51);await O(k).register();await O(k).setRecovery(rk);const ao=(await O(admin).registerAgency({name:'Ancienne',country:'CM',city:'Douala',reference:'R',validUntil:far,key:'o'})).ok;await O(admin).activate(ao,1n);const no=(await O(admin).proposeChief(ao,1n,'no')).ok;await O(k).acceptChief(no);const inv=await O(k).inviteMember(ao,{sales:null});const tel=P(150+52);await O(tel).redeem(inv.ok.code);
   const lire=async()=>J([(await O(admin).exportAccounts(0n,100n)).ok.items,(await O(admin).exportAgencies(0n,100n)).ok.items,(await O(admin).exportMembers(0n,100n)).ok.items,(await O(admin).exportSponsors(0n,100n)).ok.items,(await O(admin).exportEvents(0n,100n)).ok.items,(await O(admin).exportMeta()).ok]);
   const av=await lire();await pic.upgradeCanister({canisterId:old,sender:owner,wasm:wE,arg:IDL.encode([IDL.Principal],[admin]),upgradeModeOptions:keep});const ap=await lire();const ph=(await O(admin).exportPhones(0n,10n)).ok;const st_=await O(tel).settings();const dp=await O(tel).declarePhone('+237650000077');
   check('U-4','Mise a jour de la version 3.2 vers celle-ci : comptes, agences, membres, parrainages et journal identiques ; aucun numero invente ; reglages a leur valeur de depart ; l inscription par numero fonctionne',av===ap&&ph.total===0n&&st_.length===13&&st_.every(x=>x.value===x.default)&&'ok' in dp,J([av===ap,ph.total,st_.length,er(dp)]))}
 }finally{if(process.env.LABBAYK_FORCER_ECHEC==='1')Rz.push({id:'NEGATIF',verdict:'FAIL',label:'echec force pour eprouver le code de sortie'});const n=Rz.filter(r=>r.verdict==='PASS').length,f=Rz.filter(r=>r.verdict==='FAIL').length;console.log(n+' PASS, '+f+' FAIL');if(f>0)process.exitCode=1;if(OUT)fs.writeFileSync(OUT,JSON.stringify({suite:'Tranche 1 — Compte et agence',note:'Simulateur PocketIC local, donnees fictives. Aucun appel au reseau ICP, aucun canister reel, aucun cycle depense.',pass:n,fail:f,controles:Rz},null,1));await pic.tearDown();await server.stop()}
})().catch(e=>{console.error('ERREUR',String(e.stack||e).slice(0,1200));process.exitCode=1});
