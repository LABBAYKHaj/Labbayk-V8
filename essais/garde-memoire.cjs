'use strict';
// Que fait le reseau si l'executant met a jour SANS demander la conservation de la memoire ? PocketIC local, donnees fictives.
// Essai bloquant (relecture de ChatGPT, demande 26) : il echoue en cas de refus inattendu, de reussite inattendue,
// ou d'ecart sur les comptes, les reglages ou l'empreinte du module en place.
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');const rq=require;
const {Principal}=rq('@icp-sdk/core/principal'),{IDL}=rq('@icp-sdk/core/candid'),{PocketIc,PocketIcServer}=rq('@dfinity/pic');
const B=path.resolve(__dirname,'../backend');const oldW=B+'/ref/Entreprise-T1-R2-45B.wasm',newW=B+'/essai-1c/Entreprise/build/Entreprise.wasm';
const {idlFactory}=require(B+'/Entreprise/build/Entreprise.idl.cjs');
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');const hOld=sha(oldW),hNew=sha(newW);
const hex=u=>Buffer.from(u).toString('hex');
const P=n=>{const b=new Uint8Array(32);b[0]=n;b[3]=9;return Principal.selfAuthenticating(b)};const admin=P(2),owner=P(1);
const ok=r=>{if(!('ok' in r))throw new Error(JSON.stringify(Object.keys(r.err)));return r.ok};
let total=0,echecs=0;
const controle=(nom,vrai,detail)=>{total++;if(!vrai)echecs++;console.log((vrai?'OK    ':'ECHEC ')+nom+(vrai||!detail?'':' — '+detail))};
// attendu : 'refus' = le reseau refuse et rien ne bouge ; 'accepte' = module R3 en place, memoire conservee.
const CAS=[
 ['aucune option (null)',undefined,'refus'],
 ['options vides',{skip_pre_upgrade:[],wasm_memory_persistence:[]},'refus'],
 ['keep',{skip_pre_upgrade:[],wasm_memory_persistence:[{keep:null}]},'accepte'],
];
(async()=>{const server=await PocketIcServer.start();const pic=await PocketIc.create(server.getUrl());
 try{
  await pic.setTime(Date.parse('2027-01-01T00:00:00Z'));await pic.tick();
  controle('les deux modules compares sont differents',hOld!==hNew,hOld);
  for(const [label,opts,attendu] of CAS){
   console.log('\nMise a jour avec '+label+' — attendu : '+(attendu==='refus'?'refusee, rien ne bouge':'acceptee, memoire conservee'));
   const id=await pic.createCanister({sender:owner,controllers:[owner],cycles:900_000_000_000_000n});await pic.installCode({sender:owner,canisterId:id,wasm:oldW,arg:IDL.encode([IDL.Principal],[admin])});
   const actor=p=>{const a=pic.createActor({canisterId:id,idlFactory});a.setPrincipal(p);return a};const e=actor(admin);
   ok(await e.setSetting('signup.free',1n));for(const n of [10,11,12])ok(await actor(P(n)).register());
   const lire=async()=>{const m=ok(await e.exportMeta());const s=await e.settings();const st=await pic.canisterStatus({canisterId:id,sender:owner});
    const mh=st.moduleHash??(st.module_hash&&st.module_hash[0]);
    return {prochain:String(m.nextAccount),reglages:s.length,libre:String((s.find(x=>x.key==='signup.free')||{}).value),module:mh?hex(mh):'(absent)'}};
   const avant=await lire();
   controle('avant : ancien module en place, 3 comptes fictifs',avant.module===hOld&&avant.prochain==='4',JSON.stringify(avant));
   let erreur=null;try{await pic.upgradeCanister({canisterId:id,sender:owner,wasm:newW,arg:IDL.encode([IDL.Principal],[admin]),...(opts?{upgradeModeOptions:opts}:{})})}catch(x){erreur=String(x.message||x).replace(/\s+/g,' ')}
   const apres=await lire();
   if(attendu==='refus'){
    controle('la mise a jour est refusee',erreur!==null,'elle a ete acceptee');
    controle('le refus vient bien de la garde de memoire',erreur!==null&&/wasm_memory_persistence/.test(erreur),String(erreur).slice(0,230));
    controle('ancien module toujours en place',apres.module===hOld,apres.module);
    controle('comptes et reglages strictement inchanges',JSON.stringify(apres)===JSON.stringify(avant),JSON.stringify(apres));
   }else{
    controle('la mise a jour est acceptee',erreur===null,String(erreur).slice(0,230));
    controle('module R3 en place',apres.module===hNew,apres.module);
    controle('3 comptes conserves',apres.prochain===avant.prochain,apres.prochain);
    controle('reglage modifie avant la mise a jour conserve',apres.libre===avant.libre&&apres.libre==='1',apres.libre);
    controle('12 reglages lisibles (module R3)',apres.reglages===12,String(apres.reglages));
   }
  }
 }finally{await pic.tearDown();await server.stop()}
 console.log('\ngarde-memoire : '+(total-echecs)+' / '+total+' controles reussis');
 if(echecs)process.exit(1);
})().catch(e=>{console.error('ERREUR',e);process.exit(2)});
