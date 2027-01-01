'use strict';
// Diagnostic (n° 40) : que devient la vue Commerce du portail local quand l'horloge de l'appareil AVANCE sur celle du service ?
// PocketIC en direct, R4 d'essai 45B + Commerce lots 1 et 2, passerelle HTTP sur 127.0.0.1, donnees fictives, aucun reseau exterieur.
// Un visiteur sans compte par decalage : Date.now() de la page est avancee de N secondes ; le service garde la meme heure pour tous.
// Apres npm ci, npm run build, npm --prefix frontend ci, npm --prefix frontend run build.   node essais/portail-horloge.cjs [decalages en secondes...]   (defaut 0 20 40 90 ; un nombre negatif = appareil en retard)
const path=require('node:path'),{spawn}=require('node:child_process');
const repo=path.resolve(__dirname,'..');const req=m=>require(require.resolve(m,{paths:[repo]}));
const {Principal}=req('@icp-sdk/core/principal'),{IDL}=req('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=req('@dfinity/pic');const {chromium}=require('playwright');
const B=path.join(repo,'backend');
const regW=path.join(B,'essai-1c/Entreprise/build/Entreprise.wasm'),comW=path.join(B,'Commerce/build/Commerce.wasm');
const regIdl=require(path.join(B,'essai-1c/Entreprise/build/Entreprise.idl.cjs')).idlFactory;
const ok=r=>{if(!(r&&'ok' in r))throw new Error('preparation : '+JSON.stringify(r,(k,v)=>typeof v==='bigint'?v+'n':v));return r.ok};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const skews=process.argv.slice(2).map(Number);if(!skews.length)skews.push(0,20,40,90);
const GW=4970,UI=4371,gateway='http://127.0.0.1:'+GW,URL_='http://127.0.0.1:'+UI+'/';
(async()=>{
  const server=await PocketIcServer.start();const browser=await chromium.launch();let ui,pic;let bad=0;
  try{
    pic=await PocketIc.create(server.getUrl());await pic.setTime(Date.now());await pic.tick();
    const creator=Principal.selfAuthenticating(new Uint8Array(32).fill(7)),owner=Principal.selfAuthenticating(new Uint8Array(32).fill(9));
    const reg=await pic.createCanister({sender:creator,controllers:[creator],cycles:900_000_000_000_000n});
    const com=await pic.createCanister({sender:creator,controllers:[creator],cycles:900_000_000_000_000n});
    await pic.installCode({sender:creator,canisterId:reg,wasm:regW,arg:IDL.encode([IDL.Principal],[owner])});
    await pic.installCode({sender:creator,canisterId:com,wasm:comW,arg:IDL.encode([IDL.Principal],[reg])});
    const admin=pic.createActor({canisterId:reg,idlFactory:regIdl});admin.setPrincipal(owner);
    ok(await admin.setService(com,true));
    await pic.makeLive({artificialDelayMs:20,httpGateway:{port:GW}});
    ui=spawn(process.execPath,[path.join(repo,'frontend/commerce-local/serveur.mjs'),String(GW),reg.toText(),com.toText(),String(UI)],{cwd:repo,stdio:['ignore','pipe','pipe']});
    await new Promise((res,rej)=>{ui.stdout.once('data',res);ui.once('exit',c=>rej(Error('serveur.mjs arrete '+c)))});
    await sleep(25_000);   // au moins une relecture du registre par Commerce
    const drift=async()=>Math.round((Number(await pic.getTime())-Date.now())/100)/10;
    console.log('Horloge du service moins horloge de la machine, au depart : '+await drift()+' s');
    const views=[];
    for(const s of skews){
      const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:860}});
      await ctx.addInitScript('(()=>{const n=Date.now.bind(Date);Date.now=()=>n()+'+(s*1000)+'})()');
      await ctx.route('**/*',r=>{const u=r.request().url();return u===URL_||u.startsWith(gateway+'/api/')?r.continue():r.abort()});
      const p=await ctx.newPage();p.setDefaultTimeout(30000);await p.goto(URL_);
      await p.locator('#startPortal').click();await p.waitForSelector('body:not([aria-busy])');await p.locator('#open19').click();
      views.push({s,p,ctx,t0:Date.now()});
    }
    const state=async p=>{const t=(await p.locator('#commerce').innerText().catch(()=>'' )).replace(/\s+/g,' ');
      return t.includes('Actualiser mon accès')?'FERMEE « '+t.slice(t.indexOf('Actualiser mon accès')+21,t.indexOf('Actualiser mon accès')+110).trim()+' »':t.includes('Vérification en cours')?'verification en cours':t.includes('Catalogue')?'ouverte':'autre « '+t.slice(0,90)+' »'};
    for(const at of [8,45,75,110]){
      await sleep(Math.max(0,at*1000-(Date.now()-views[0].t0)));
      for(const v of views)console.log('appareil en avance de '+String(v.s).padStart(3)+' s, a +'+String(at).padStart(3)+' s : '+await state(v.p));
    }
    // Une vue fermee se rouvre-t-elle par « Actualiser mon acces » ?
    for(const v of views){if(!(await state(v.p)).startsWith('FERMEE'))continue;
      await v.p.getByText('Actualiser mon accès',{exact:true}).first().click().catch(()=>{});await sleep(6000);
      console.log('appareil en avance de '+String(v.s).padStart(3)+' s, 6 s apres « Actualiser mon acces » : '+await state(v.p))}
    console.log('Horloge du service moins horloge de la machine, a la fin : '+await drift()+' s');
    for(const v of views)await v.ctx.close();
  }catch(e){bad=1;console.log('ERREUR '+e.message.split('\n')[0])}
  finally{ui?.kill();await browser.close();if(pic){await pic.stopLive?.().catch(()=>{});await pic.tearDown().catch(()=>{})}await server.stop()}
  process.exitCode=bad;
})();
