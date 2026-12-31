'use strict';
// Que fait le reseau si l'executant met a jour SANS demander la conservation de la memoire ? PocketIC local, donnees fictives.
const path=require('node:path');const rq=require;
const {Principal}=rq('@icp-sdk/core/principal'),{IDL}=rq('@icp-sdk/core/candid'),{PocketIc,PocketIcServer}=rq('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');const oldW=B+'/ref/Entreprise-T1-R2-45B.wasm',newW=B+'/essai-1c/Entreprise/build/Entreprise.wasm';
const {idlFactory}=require(B+'/Entreprise/build/Entreprise.idl.cjs');
const P=n=>{const b=new Uint8Array(32);b[0]=n;b[3]=9;return Principal.selfAuthenticating(b)};const admin=P(2),owner=P(1);
const ok=r=>{if(!('ok' in r))throw new Error(JSON.stringify(Object.keys(r.err)));return r.ok};
(async()=>{const server=await PocketIcServer.start();const pic=await PocketIc.create(server.getUrl());await pic.setTime(Date.parse('2027-01-01T00:00:00Z'));await pic.tick();
 for(const [label,opts] of [['aucune option (null)',undefined],['options vides',{skip_pre_upgrade:[],wasm_memory_persistence:[]}],['keep',{skip_pre_upgrade:[],wasm_memory_persistence:[{keep:null}]}]]){
  const id=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:id,wasm:oldW,arg:IDL.encode([IDL.Principal],[admin])});
  const actor=p=>{const a=pic.createActor({canisterId:id,idlFactory});a.setPrincipal(p);return a};const e=actor(admin);
  ok(await e.setSetting('signup.free',1n));for(const n of [10,11,12])ok(await actor(P(n)).register());
  let res='acceptee';try{await pic.upgradeCanister({canisterId:id,sender:owner,wasm:newW,arg:IDL.encode([IDL.Principal],[admin]),...(opts?{upgradeModeOptions:opts}:{})})}catch(x){res='REFUSEE : '+String(x.message||x).replace(/\s+/g,' ').slice(0,230)}
  const meta=ok(await e.exportMeta());const st=(await e.settings()).length;
  console.log('Mise a jour avec '+label+' → '+res+'\n   apres : prochain compte n° '+meta.nextAccount+' (3 comptes attendus), reglages : '+st+' ('+(st===12?'module R3':'ancien module en place')+')')}
 await pic.tearDown();await server.stop()})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
