'use strict';
// Contre-verification de la n° 40 : parcours depuis la page qui utilise le SDK, sur PocketIC en direct.
// R4 d'essai 45B + Commerce lots 1 et 2, passerelle HTTP sur 127.0.0.1. Donnees fictives. Aucun reseau exterieur.
// Apres npm ci, npm run build, npm --prefix frontend ci, npm --prefix frontend run build. Playwright (Node) et Chromium doivent etre installes sur la machine.
// Sonde facultative, a une largeur : RELIRE=n (n relectures du dossier a des instants quelconques ; FERMEE=1 ferme d abord la visite libre) ; FIN="1.0 0.6 0.3" vise des relectures lancees quand il reste ce nombre de secondes a la reconnaissance gardee par Commerce.
// node essais/portail-pocketic.cjs [largeurs...]   (par defaut 390 320 820 1366 ; SANS_VISITE=1 saute la bascule de visite libre)
// Une instance PocketIC neuve par largeur : ports 4980+n (passerelle) et 4381+n (portail). Les identites sont celles, ephemeres, que chaque onglet affiche.
const path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const repo=path.resolve(__dirname,'..');
const req=m=>require(require.resolve(m,{paths:[repo]}));
const {Principal}=req('@icp-sdk/core/principal'),{IDL}=req('@icp-sdk/core/candid');
const {PocketIc,PocketIcServer}=req('@dfinity/pic');
const {chromium}=require('playwright');
const B=path.join(repo,'backend');
const regW=path.join(B,'essai-1c/Entreprise/build/Entreprise.wasm'),comW=path.join(B,'Commerce/build/Commerce.wasm');
const regIdl=require(path.join(B,'essai-1c/Entreprise/build/Entreprise.idl.cjs')).idlFactory,comIdl=require(path.join(B,'Commerce/build/Commerce.idl.cjs')).idlFactory;
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const ok=r=>{if(!(r&&'ok' in r))throw new Error('preparation : '+JSON.stringify(r,(k,v)=>typeof v==='bigint'?v+'n':v));return r.ok};
const code=r=>'ok' in r?'ok':Object.keys(r.err)[0];
const widths=process.argv.slice(2).map(Number);if(!widths.length)widths.push(390,320,820,1366);
const results=[];let failed=0;
const note=(w,id,label,good,detail='')=>{results.push({w,id,label,good});if(!good)failed++;console.log((good?'PASS ':'FAIL ')+w+' '+id+' '+label+(detail?' → '+detail:''))};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// ----- Criteres exacts, ecrits a part pour etre eprouves sur des reponses fictives fautives avant tout parcours -----
const TITRES=['Séjour Essai','Omra du portail'],INDUS=[...TITRES,'Agence Essai','Client Fictif'];
const reduite=(r,codeR)=>!!r&&'ok' in r&&r.ok.code===codeR&&'cancelled' in r.ok.status&&Number(r.ok.travelers)===1&&r.ok.soldAt.length===0&&r.ok.sellerName.length===0&&r.ok.offerTitle.length===0;
const complete=(r,codeR)=>!!r&&'ok' in r&&r.ok.code===codeR&&'cancelled' in r.ok.status&&Number(r.ok.travelers)===1&&r.ok.sellerName.length===1&&r.ok.offerTitle.length===1;
const ecranReduit=t=>String(t).replace(/\s+/g,' ').trim()==='Annulé 1 voyageur';   // texte exact du seul resultat visible (#checkResult), pour ce dossier fictif
const catalogueRefuse=r=>!!r&&'err' in r&&'browseClosed' in r.err;
const ecranCatalogueRefuse=t=>t.includes('La visite libre est fermée')&&!INDUS.some(x=>t.includes(x));
const refusDroit=r=>!!r&&'err' in r&&'forbidden' in r.err;
const dossierVisible=(texte,numeroAffiche,codeR)=>numeroAffiche===codeR&&texte.includes(codeR)&&!texte.includes('Actualiser mon accès')&&!texte.includes('Vérification en cours');
function autocontrole(){
  const c='LBK-AAAAAAAAAAAA',bon={ok:{code:c,status:{cancelled:null},travelers:1n,soldAt:[],sellerName:[],offerTitle:[]}};
  const avec=x=>({ok:{...bon.ok,...x}});
  const cas=[
    ['reponse reduite correcte acceptee',reduite(bon,c)],
    ['titre indu refuse',!reduite(avec({offerTitle:['Séjour Essai']}),c)],
    ['vendeur indu refuse',!reduite(avec({sellerName:['Agence Essai Alpha']}),c)],
    ['heure de vente indue refusee',!reduite(avec({soldAt:[1n]}),c)],
    ['mauvais etat refuse',!reduite(avec({status:{sold:null}}),c)],
    ['mauvais effectif refuse',!reduite(avec({travelers:2n}),c)],
    ['erreur du service refusee',!reduite({err:{unavailable:null}},c)],
    ['ecran reduit correct accepte',ecranReduit(' Annulé\n1 voyageur ')],
    ['ecran avec heure refuse',!ecranReduit('Annulé 1 voyageur 14:37')],
    ['ecran avec titre inattendu refuse',!ecranReduit('Annulé 1 voyageur Titre inattendu')],
    ['ecran avec le formulaire autour refuse',!ecranReduit('Vérifier le numéro Annulé 1 voyageur')],
    ['ecran avec titre refuse',!ecranReduit('Annulé 1 voyageur Séjour Essai')],
    ['ecran avec vendeur refuse',!ecranReduit('Annulé 1 voyageur Agence Essai Alpha')],
    ['onglet absent refuse',!ecranReduit('(onglet absent)')],
    ['ecran vide refuse',!ecranReduit('')],
    ['refus metier du catalogue accepte',catalogueRefuse({err:{browseClosed:null}})],
    ['catalogue vide sans refus refuse',!catalogueRefuse({ok:{items:[],total:0n}})],
    ['catalogue indisponible refuse',!catalogueRefuse({err:{unavailable:null}})],
    ['ecran vide n est pas un refus',!ecranCatalogueRefuse('Catalogue Vérifier un numéro')],
    ['ecran de refus accepte',ecranCatalogueRefuse('La visite libre est fermée. Ouvrez votre espace.')],
    ['forbidden accepte',refusDroit({err:{forbidden:null}})],
    ['registry refuse',!refusDroit({err:{registry:null}})],
    ['unavailable refuse',!refusDroit({err:{unavailable:null}})],
    ['lecture reussie refusee',!refusDroit({ok:{items:[]}})],
    ['dossier visible accepte',dossierVisible('Dossier '+c+' Annulé',c,c)],
    ['vue vide refusee',!dossierVisible('','',c)],
    ['autre numero refuse',!dossierVisible('Dossier LBK-BBBBBBBBBBBB','LBK-BBBBBBBBBBBB',c)],
    ['vue fermee refusee',!dossierVisible(c+' Actualiser mon accès',c,c)],
  ];
  const rates=cas.filter(x=>!x[1]).map(x=>x[0]);
  note(0,'A-1','Auto-controle des criteres sur '+cas.length+' reponses fictives, dont '+cas.filter(x=>/refus|n est pas/.test(x[0])&&!/accepte/.test(x[0])).length+' fautives qui doivent etre rejetees',!rates.length,rates.join(' ; '));
  return !rates.length;
}

async function scenario(server,browser,width,index){
  const GW=4980+index,UI=4381+index;
  const gateway='http://127.0.0.1:'+GW,URL_='http://127.0.0.1:'+UI+'/';
  const pic=await PocketIc.create(server.getUrl());
  let ui;const ctxs=[];const errors=[];
  try{
    await pic.setTime(Date.now()-50_000);await pic.tick();
    const creator=Principal.selfAuthenticating(new Uint8Array(32).fill(7));
    const reg=await pic.createCanister({sender:creator,controllers:[creator],cycles:900_000_000_000_000n});
    const com=await pic.createCanister({sender:creator,controllers:[creator],cycles:900_000_000_000_000n});
    ui=spawn(process.execPath,[path.join(repo,'frontend/commerce-local/serveur.mjs'),String(GW),reg.toText(),com.toText(),String(UI)],{cwd:repo,stdio:['ignore','pipe','pipe']});
    let uiErr='';ui.stderr.on('data',d=>uiErr+=d);
    await new Promise((res,rej)=>{ui.stdout.once('data',d=>{console.log(width,String(d).trim());res()});ui.once('exit',c=>rej(Error('serveur.mjs arrete '+c+' '+uiErr)))});

    const pages={},ids={},hooks={};
    const foreign=[];
    for(const role of ['owner','chief','other','client','visitor']){
      const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width,height:860},acceptDownloads:true});ctxs.push(ctx);
      hooks[role]={};
      await ctx.route('**/*',async route=>{
        const u=route.request().url();
        if(u===URL_)return route.continue();
        if(u.startsWith(gateway+'/api/')){const h=hooks[role].gateway;if(h)return h(route);return route.continue()}
        foreign.push(role+' '+u);return route.abort();
      });
      const p=pages[role]=await ctx.newPage();p.setDefaultTimeout(30000);
      p.on('pageerror',e=>errors.push(role+' pageerror '+e.message));
      p.on('console',m=>{if(m.type()==='error'&&!(hooks[role].expectReset&&/ERR_CONNECTION_RESET/.test(m.text())))errors.push(role+' console '+m.text())});
      await p.goto(URL_);
      ids[role]=await p.locator('#public19').innerText();
    }
    assert.equal(new Set(Object.values(ids)).size,5);
    const P=r=>Principal.fromText(ids[r]);
    // ----- Jeu de donnees : celui de tests/banc.cjs (init), sur les deux canisters reels -----
    await pic.installCode({sender:creator,canisterId:reg,wasm:regW,arg:IDL.encode([IDL.Principal],[P('owner')])});
    await pic.installCode({sender:creator,canisterId:com,wasm:comW,arg:IDL.encode([IDL.Principal],[reg])});
    const R=p=>{const a=pic.createActor({canisterId:reg,idlFactory:regIdl});a.setPrincipal(p);return a};
    const C=p=>{const a=pic.createActor({canisterId:com,idlFactory:comIdl});a.setPrincipal(p);return a};
    const settle=async(ms=0)=>{if(ms)await pic.advanceTime(ms);for(let i=0;i<10;i++)await pic.tick()};
    const admin=R(P('owner'));
    ok(await admin.setService(com,true));
    ok(await admin.setSetting('signup.free',1n));
    const policy=ok(await admin.publishPolicy('Charte de test','exemple-local'));
    const now=Number((await pic.getTime?.())??Date.now());
    async function agencyFor(role,key){
      const person=R(P(role));const account=ok(await person.register());
      ok(await person.setRecovery(Principal.selfAuthenticating(Buffer.from('secours-local-'+key))));
      const agency=ok(await admin.registerAgency({name:'Agence Essai '+key,key,reference:'TEST-'+key,country:'CF',city:'Bangui',validUntil:BigInt(Date.now()+200*86400000)*1000000n}));
      ok(await admin.activate(agency,ok(await admin.agency(agency)).version));
      ok(await person.acceptChief(ok(await admin.proposeChief(agency,account,'chef-'+key))));
      ok(await person.acceptPolicy(agency,policy));
      return {account,agency};
    }
    const a=await agencyFor('chief','Alpha'),b=await agencyFor('other','Beta');
    await settle(21_000);
    const sales=C(P('chief')),seller={agency:a.agency};
    ok(await C(P('owner')).setHajjApproved(a.agency,0n,true));
    ok(await sales.setPaymentInfo(seller,0n,'Paiement fictif au guichet'));
    const hotel=ok(await sales.createHotel(seller,'hotel-1',{name:'Hôtel Essai',city:{makkah:null},gps:[],declaredDistanceM:[500n],about:'Hôtel fictif'}));
    const offer=ok(await sales.createOffer(seller,'offre-1',{kind:{omra:null},rubric:{lodging:null},tier:[],title:'Séjour Essai',about:'Séjour fictif',departure:[20270301],return:[20270315],depositXaf:[100000n],
      options:[{id:[],optionLabel:'La Mecque',hotels:[hotel],bedsMax:[],prices:[{beds:[],priceXaf:200000n,breakdown:[]}]}]}));
    ok(await sales.setPlaces(offer,hotel,1n,10n));ok(await sales.publishOffer(offer,1n));
    await settle(21_000);
    const anon=pic.createActor({canisterId:com,idlFactory:comIdl});
    assert.equal(ok(await anon.publicOffer(offer)).id,offer);
    const port=await pic.makeLive({artificialDelayMs:20,httpGateway:{port:GW}});
    assert.equal(port,GW);
    note(width,'B-1','Banc : R4 45B et Commerce installes, enregistres, jeu fictif, passerelle en direct',true,'registre '+reg.toText()+', Commerce '+com.toText()+', passerelle '+gateway);

    const ready=async p=>{await p.waitForSelector('body:not([aria-busy]) #commerce:not([aria-busy])',{state:'attached'});
      const fit=await p.evaluate('document.documentElement.scrollWidth<=innerWidth');if(!fit)throw Error('debordement horizontal a '+width)};
    const click=async(p,sel)=>{await p.locator(sel).first().click();await ready(p)};
    const tab=(p,n)=>click(p,`[data-view="${n}"]`);
    const act=(p,n)=>click(p,`[data-resa="${n}"]`);
    const submit=async(p,n,field,value)=>{const g=`details[data-resa="${n}"]`;await click(p,g+' summary');await p.fill(g+' [name='+field+']',value);await click(p,g+' button[type=submit]')};
    const pdf=async(p,n)=>{const [d]=await Promise.all([p.waitForEvent('download'),act(p,n)]);const data=fs.readFileSync(await d.path());return data.subarray(0,5).toString()==='%PDF-'&&data.subarray(-30).includes('%%EOF')};
    const doc=p=>p.locator('#content19').innerText();
    const {client,chief,other,owner,visitor}=pages;
    const placesOf=async title=>{const o=ok(await C(P('chief')).sellerOffers(seller,0n,50n)).items.find(x=>x.title===title||x.content?.title===title);return o?o.places.map(l=>Number(l.places)).join('+'):'?'};

    // ----- Connexion des quatre sessions, signatures reelles sur HTTP -----
    for(const p of [client,chief,other,owner]){
      await click(p,'#startPortal');await click(p,'header [data-act=account]');
      if(p===client&&width===390){
        await click(p,'#panel [data-act=signup]');await p.fill('#panel [name=end]','123');await click(p,'#panel #submit');
        for(const f of ['pin','again'])await p.fill('#panel [name='+f+']','183407');
        await click(p,'#panel #submit');
      }else{
        await click(p,'#panel [data-act=ii]');
        if(p===client){await click(p,'[data-act=register]');await click(p,'#panel #submit')}
      }
      await click(p,'#open19');
      await p.waitForFunction(()=>document.querySelector('#content19')?.innerText.includes('Séjour Essai'));
    }
    note(width,'E-1','Quatre sessions ouvertes par la page SDK ; catalogue lu sur Commerce par chacune'+(width===390?' ; pelerin inscrit par numero fictif et coffre':''),true);
    note(width,'E-2','Menus selon les droits lus : pelerin sans Ventes ni Administration ; proprietaire sans Ventes ; chef avec Ventes ; proprietaire avec Administration',
      !(await client.locator('[data-view=ventes],[data-view=admin]').count())&&!(await owner.locator('[data-view=ventes]').count())&&!!(await chief.locator('[data-view=ventes]').count())&&!!(await owner.locator('[data-view=admin]').count()));
    let title='Séjour Essai';
    if(width===390){
      title='Omra du portail';
      await tab(chief,'gestion');await click(chief,'#content19 button:text-is("Créer une offre")');
      await chief.fill('#offerForm [name=title]',title);await chief.selectOption('#offerForm [name=rubric]','lodging');
      await chief.fill('#offerForm [name=departure]','2027-03-01');await chief.fill('#offerForm [name=return]','2027-03-15');
      await chief.selectOption('#offerForm [name=makkah]','1');await chief.fill('#offerForm [name=optionLabel]','La Mecque');await chief.fill('#offerForm [name=priceXaf]','200000');
      await click(chief,'#offerForm [type=submit]');
      const card='#content19 article:has-text("'+title+'")';
      await chief.fill(card+' [name=places]','10');await click(chief,card+' .placesForm [type=submit]');await click(chief,card+' button:text-is("Publier")');
      let seen=false;for(let i=0;i<40&&!seen;i++){await tab(client,'catalogue');seen=(await doc(client)).includes(title);if(!seen)await sleep(1000)}
      note(width,'E-3','Offre creee, places saisies et publiee depuis l ecran du chef ; visible au catalogue du pelerin',seen);
    }
    const before=await placesOf(title);
    // ----- Reservation -----
    const reserveBodies=[];
    if(width===320){let lost=false;hooks.client.gateway=async route=>{
      const body=route.request().postDataBuffer();
      if(body&&route.request().url().includes('/call')&&body.includes('reserve')){
        reserveBodies.push(body.toString('latin1'));
        if(!lost){lost=true;hooks.client.expectReset=true;await route.fetch();return route.abort('connectionreset')}   // ecriture faite, reponse perdue
      }return route.continue()}}
    await click(client,'#content19 article:has-text("'+title+'") button');
    await click(client,'#content19 button:text-is("Réserver")');
    await client.fill('#bookForm [name=name0]','Client Fictif');await client.selectOption('#bookForm [name=gender0]','man');await client.fill('#bookForm [name=contact]','+23600000123');
    await click(client,'#bookForm button[type=submit]');
    if(width===320){
      const shown=await client.locator('[data-resa=open]').count();
      const txt=await client.locator('#content19').innerText();
      await act(client,'retry');
      const uuid=s=>(s.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)||[])[0];
      const n=ok(await C(P('chief')).sellerReservations(seller,{offer:[],status:[]},0n,50n));
      note(width,'E-4','Reponse de reservation perdue apres ecriture : message de confirmation non recue, reprise avec la MEME cle, un seul dossier sur le service',
        shown===1&&/non reçue|incertain|pas confirm|Vérifi/i.test(txt)&&reserveBodies.length===2&&!!uuid(reserveBodies[0])&&uuid(reserveBodies[0])===uuid(reserveBodies[1])&&(n.items??n).length===1,
        'envois '+reserveBodies.length+', cles identiques '+(uuid(reserveBodies[0])===uuid(reserveBodies[1]))+', dossiers '+(n.items??n).length+', message « '+txt.replace(/\s+/g,' ')+' »');
      hooks.client.gateway=null;
    }
    const codeR=await client.locator('#reservationCode').innerText();
    note(width,'E-5','Reservation creee depuis l ecran ; numero LBK- et 12 signes ; aucune place retiree',/^LBK-[A-HJ-NP-Z2-9]{12}$/.test(codeR)&&await placesOf(title)===before,'places '+before+' → '+await placesOf(title));
    note(width,'E-6','Bon de reservation PDF telecharge',await pdf(client,'bon'));
    await submit(client,'declare','ref','ESSAI-19');
    note(width,'E-7','« J ai paye » : reference fictive affichee',(await doc(client)).includes('ESSAI-19'));
    await click(client,'[data-resa=attach] summary');
    await client.setInputFiles('[name=photo]',{name:'test.png',mimeType:'image/png',buffer:await client.locator('#reservationCode').screenshot()});
    await client.waitForSelector('[data-preview] img');await click(client,'[data-resa=attach] [type=submit]');
    await client.waitForSelector('[data-resa=proof]');
    note(width,'E-8','Photo de preuve fictive envoyee et enregistree',true);
    // ----- Sonde facultative (RELIRE=n) : n relectures du dossier par le pelerin a des instants quelconques ; pour chacune, duree de vie restante
    //       de sa reconnaissance dans Commerce (hello, lue juste avant hors ecran) et issue a l ecran. Sert a situer les refus « registre ». -----
    if(process.env.RELIRE){
      const me=C(P('client'));let refus=0;const n=Number(process.env.RELIRE);
      const NOMS=['hello','myAccount','myAdmin','myMemberships','sellerSheet','myReservations','myReservation','settings','publicOffers','publicOffer','sellerProfile','verifyReservation'];
      let trace=[];hooks.client.gateway=async route=>{const b=route.request().postDataBuffer(),u=route.request().url();
        if(b&&!u.includes('read_state')){const t=b.toString('latin1');const m=NOMS.find(x=>t.includes(String.fromCharCode(x.length)+x))||'?';trace.push(m+(u.includes('/query')?'(lecture)':''))}
        return route.continue()};
      if(process.env.FERMEE){ok(await admin.setSetting('public.browse',0n));await sleep(30_000);console.log('SONDE '+width+' visite libre fermee depuis 30 s')}
      const restant=async()=>{const h=await me.hello();return 'ok' in h?(Number(h.ok.validUntil/1000000n)-Number(await pic.getTime()))/1000:NaN};
      // FIN="5 3 2 ..." : viser une relecture lancee quand il reste ce nombre de secondes a la reconnaissance gardee par Commerce.
      const cibles=process.env.FIN?process.env.FIN.split(/\s+/).map(Number):null;
      for(let i=1;i<=(cibles?cibles.length:n);i++){
        if(cibles){let l=await restant();if(l<cibles[i-1]+1){await sleep(Math.max(0,l)*1000+1500);l=await restant()}await sleep(Math.max(0,(l-cibles[i-1])*1000-150))}
        else await sleep(2000+Math.floor(Math.random()*7000));
        if(!(await client.locator('[data-resa=refresh]').count())){const t=(await client.locator('#commerce').innerText()).replace(/\s+/g,' ');refus++;
          console.log('SONDE '+width+' '+String(i).padStart(2)+' avant tout geste, la vue s est fermee seule : « '+t.slice(-70)+' »');
          for(let k=0;k<5;k++){try{await sleep(2500);await click(client,'#nav19 button');await tab(client,'dossiers');await act(client,'open');break}catch{}}
          continue}
        const left=await restant();
        trace=[];const t0=Date.now();await client.locator('[data-resa=refresh]').click();await ready(client).catch(()=>{});await sleep(300);
        const t=(await client.locator('#commerce').innerText()).replace(/\s+/g,' ');const stopped=t.includes('Actualiser mon accès');if(stopped)refus++;
        console.log('SONDE '+width+' '+String(i).padStart(2)+' reconnaissance restante '+left.toFixed(1).padStart(5)+' s ; relecture en '+((Date.now()-t0)/1000).toFixed(1)+' s ; '+(stopped?'REFUS « '+t.slice(-60)+' » ; appels de l ecran : '+trace.join(', ')+' ; direct ensuite : hello '+code(await me.hello())+', myReservations '+code(await me.myReservations(0n,5n).catch(e=>({err:{appel:1}}))):'dossier relu'));
        for(let k=0;stopped&&k<5;k++){try{await sleep(2500);await click(client,'#nav19 button');await tab(client,'dossiers');await act(client,'open');break}catch{}}
      }
      note(width,'S-1','Sonde : '+(cibles?cibles.length+' relectures visees en fin de reconnaissance':n+' relectures du dossier a des instants quelconques')+', aucune refusee',refus===0,refus+' refus sur '+(cibles?cibles.length:n));
      return;
    }
    // ----- Autre agence -----
    await tab(other,'ventes');const od=await doc(other);
    const direct=await C(P('other')).sellerReservations(seller,{offer:[],status:[]},0n,50n);
    note(width,'E-9','Autre agence : ni numero ni nom dans ses ventes ; lecture directe des ventes d Alpha refusee par le service',!od.includes(codeR)&&!od.includes('Client Fictif')&&refusDroit(direct),'service : '+code(direct)+' (forbidden exige)');
    // ----- Vente -----
    await tab(chief,'ventes');await act(chief,'open');await act(chief,'proof');await chief.waitForSelector('#photoProof img');
    await submit(chief,'sell','paid','100000');
    const afterSale=await placesOf(title);
    await act(client,'refresh');
    note(width,'E-10','Vendeur : preuve lue, « Vendu » ; une place retiree',afterSale===String(Number(before)-1),'places '+before+' → '+afterSale);
    note(width,'E-11','Confirmation PDF telechargee par le pelerin ; preuve gelee (ni retrait ni remplacement proposes)',await pdf(client,'confirmation')&&!(await client.locator('[data-resa=remove],[data-resa=attach]').count()));
    // ----- Annulation, retour unique des places -----
    await submit(chief,'cancel','reason','Retour essai');
    const afterCancel=await placesOf(title);
    const list=ok(await C(P('chief')).sellerReservations(seller,{offer:[],status:[]},0n,50n));const dossier=(list.items??list).find(x=>x.code===codeR);
    const again=await C(P('chief')).cancelReservation(dossier.id,dossier.version,'Seconde annulation');
    const afterAgain=await placesOf(title);
    note(width,'E-12','Annulation par le vendeur depuis l ecran : la place revient ; une seconde annulation ne rend rien de plus',afterCancel===before&&afterAgain===before,'places '+afterSale+' → '+afterCancel+' ; seconde annulation : '+code(again)+', places '+afterAgain);
    await act(client,'refresh');
    note(width,'E-13','Le pelerin lit le motif d annulation',(await doc(client)).includes('Retour essai'));
    // ----- Reclamation -----
    await submit(client,'claim','reason','Confidentiel 19');await act(chief,'refresh');
    const cd=await doc(chief);
    note(width,'E-14','Reclamation ouverte : le vendeur voit qu elle existe, pas son texte',!cd.includes('Confidentiel 19')&&cd.includes('Réclamation ouverte'));
    await tab(owner,'reclamations');await act(owner,'open');const owd=await doc(owner);await act(owner,'proof');await owner.waitForSelector('#photoProof img');
    note(width,'E-15','Proprietaire : lit le texte de la reclamation et la preuve gelee',owd.includes('Confidentiel 19'));
    // ----- Verification publique, visite libre ouverte puis fermee -----
    await tab(other,'verifier');await other.fill('#checkForm [name=code]',codeR);await click(other,'#checkForm [type=submit]');const vd=await doc(other);
    note(width,'E-16','Verification du numero par une autre agence : annulee, sans nom du voyageur',vd.toLowerCase().includes('annul')&&!vd.includes('Client Fictif'));
    await click(visitor,'#startPortal');await click(visitor,'#open19');
    await visitor.waitForFunction(()=>document.querySelector('#content19')?.innerText.includes('Séjour Essai'));
    await tab(visitor,'verifier');await visitor.fill('#checkForm [name=code]',codeR);await click(visitor,'#checkForm [type=submit]');const v1=await doc(visitor);
    const svcOpen=await anon.verifyReservation(codeR);
    if(process.env.SANS_VISITE){note(width,'E-18','(bascule de visite libre sautee dans ce passage)',true)}else{
    // ----- Bascule de la visite libre, dossier ouvert : attente plus longue qu une relecture des droits par l ecran (60 s) -----
    const WAIT=Number(process.env.ATTENTE_MS||95_000);
    // « Vérification en cours… » est l etat normal, bref, de la relecture periodique des droits : on laisse 4 s a l ecran pour en sortir, une seule fois.
    const kept=async p=>{let t=await p.locator('#commerce').innerText();if(t.includes('Vérification en cours')){await sleep(4000);t=await p.locator('#commerce').innerText()}
      return {ok:!t.includes('Actualiser mon accès')&&!t.includes('Vérification en cours'),t:t.replace(/\s+/g,' ')}};
    const dossierShown=async()=>!!(await client.locator('#reservationCode').count())&&(await client.locator('#reservationCode').innerText())===codeR;
    const phase=async(sens,ids3)=>{
      const k=await kept(client),shown=k.ok&&await dossierShown();
      note(width,ids3[0],'Visite libre '+sens+', dossier du pelerin inscrit ouvert pendant plus d une relecture des droits : la vue reste ouverte',k.ok&&shown,k.ok&&shown?'':'ecran : « '+k.t.slice(-140)+' »');
      let reread=false,attente=0;
      if(k.ok&&shown){
        // La relecture n est pas lancee dans les 3 dernieres secondes de la reconnaissance gardee par Commerce : ce defaut-la est distinct de la bascule,
        // il est mesure a part par la sonde (RELIRE, FIN). L attente est affichee. Rien n est prolonge : on attend seulement que l ancienne reconnaissance soit echue.
        if(width!==390){const h=await C(P('client')).hello();const l='ok' in h?(Number(h.ok.validUntil/1000000n)-Number(await pic.getTime()))/1000:0;if(l<3){attente=Math.max(0,l)+1.5;await sleep(attente*1000)}}
        await act(client,'refresh');reread=await dossierShown()&&(await kept(client)).ok}
      note(width,ids3[1],'Visite libre '+sens+' : le dossier se relit sur le service depuis l ecran',reread,attente?'relecture retardee de '+attente.toFixed(1)+' s pour sortir de la fin de reconnaissance':'');
      const ko=await kept(owner);
      note(width,ids3[2],'Visite libre '+sens+' : la vue du proprietaire, reclamation ouverte, reste ouverte',ko.ok&&ko.t.includes('Confidentiel 19'),ko.ok?'':'ecran : « '+ko.t.slice(-140)+' »');
    };
    await tab(visitor,'catalogue');
    const visBefore=(await doc(visitor)).includes('Séjour Essai');
    ok(await admin.setSetting('public.browse',0n));await sleep(WAIT);
    await phase('fermee',['V-1','V-2','V-3']);
    {const t=(await visitor.locator('#commerce').innerText()).replace(/\s+/g,' ');
     note(width,'V-4','Visite libre fermee : la vue du visiteur sans compte, ouverte sur le catalogue, ne montre plus aucune offre',visBefore&&!t.includes('Séjour Essai')&&!t.includes('Omra du portail'),'avant : offre visible '+visBefore+' ; apres : « '+t.slice(0,150)+' »')}
    await click(visitor,'#back19');await click(visitor,'#open19');await sleep(1500);
    const closedCat=await visitor.locator('#commerce').innerText();
    let v2='(onglet absent)';
    if(await visitor.locator('[data-view=verifier]').count()){await tab(visitor,'verifier');await visitor.fill('#checkForm [name=code]',codeR);await click(visitor,'#checkForm [type=submit]');
      const res=visitor.locator('#checkResult:visible');v2=(await res.count())===1?await res.innerText():'(resultat absent ou multiple : '+(await res.count())+')'}
    const svc=await anon.verifyReservation(codeR),svcCat=await anon.publicOffers({city:[],kind:[],rubric:[],seller:[]},0n,10n);
    const brut=r=>JSON.stringify(r,(k,v)=>typeof v==='bigint'?Number(v):v);
    note(width,'E-17','Visiteur sans compte, visite libre ouverte : numero verifiable a l ecran, sans nom de voyageur ; le service rend alors l offre et l agence',v1.includes('Annulé')&&!v1.includes('Client Fictif')&&complete(svcOpen,codeR),'service : '+brut(svcOpen));
    note(width,'E-18','Visite libre fermee, visiteur sans compte : le catalogue est refuse par le service (browseClosed) et l ecran l annonce, aucune offre',catalogueRefuse(svcCat)&&ecranCatalogueRefuse(closedCat),'service : publicOffers '+brut(svcCat)+' ; ecran : « '+closedCat.replace(/\s+/g,' ').slice(0,170)+' »');
    note(width,'E-18b','Visite libre fermee : le numero connu reste verifiable, reponse reduite (annule, 1 voyageur ; ni agence, ni titre, ni heure de vente) sur le service et a l ecran',reduite(svc,codeR)&&ecranReduit(v2),'service : '+brut(svc)+' ; ecran : « '+v2.replace(/\s+/g,' ').slice(0,140)+' »');
    ok(await admin.setSetting('public.browse',1n));await sleep(WAIT);
    await phase('rouverte',['V-5','V-6','V-7']);
    await click(visitor,'#back19');await click(visitor,'#open19');
    let back=false;for(let i=0;i<20&&!back;i++){await sleep(1000);back=(await visitor.locator('#commerce').innerText()).includes('Séjour Essai')}
    note(width,'V-8','Visite libre rouverte : le visiteur sans compte relit le catalogue',back);}
    // ----- Retrait des droits en cours de session -----
    ok(await admin.suspendChief(a.agency,ok(await admin.agency(a.agency)).version));
    await sleep(1000);
    let gone=false,t0=Date.now();
    for(let i=0;i<45&&!gone;i++){await chief.locator('[data-view="catalogue"],#nav19 button').first().click().catch(()=>{});await sleep(1000);
      try{await ready(chief)}catch{}
      gone=!(await chief.locator('[data-view=ventes],[data-view=gestion]').count())}
    const delay=Math.round((Date.now()-t0)/1000);
    const chiefDoc=await chief.locator('#commerce').innerText();
    const svcAfter=await C(P('chief')).sellerReservations(seller,{offer:[],status:[]},0n,50n);
    note(width,'E-19','Chef suspendu pendant sa session : les menus Ventes et Offres disparaissent, plus aucun nom de client a l ecran ; le service refuse la lecture',gone&&!chiefDoc.includes('Client Fictif')&&!chiefDoc.includes(codeR)&&refusDroit(svcAfter),'ecran a jour en '+delay+' s ; service : '+code(svcAfter)+' (forbidden exige)');
    {await sleep(3000);const t=await client.locator('#commerce').innerText();const stopped=t.includes('Actualiser mon accès');
     const shownCode=(await client.locator('#reservationCode').count())?await client.locator('#reservationCode').innerText():'';
     let good=dossierVisible(t,shownCode,codeR);
     if(good){await act(client,'refresh');const t2=await client.locator('#commerce').innerText();good=dossierVisible(t2,(await client.locator('#reservationCode').count())?await client.locator('#reservationCode').innerText():'',codeR)}
     note(width,'V-9','Apres les deux bascules et le retrait des droits du chef : le dossier du pelerin, dont les droits n ont pas change, est toujours a l ecran avec son numero, et se relit',good,good?'numero affiche '+shownCode:'ecran : « '+t.replace(/\s+/g,' ').slice(-120)+' »');
     if(stopped){await click(client,'#nav19 button');await tab(client,'dossiers');await act(client,'open')}}
    // ----- Reponse tardive apres verrouillage -----
    let release,held=false;const gate=new Promise(r=>release=r);
    hooks.client.gateway=async route=>{const body=route.request().postDataBuffer();
      if(!held&&body&&body.includes('myReservation')){held=true;const resp=await route.fetch();await gate;return route.fulfill({response:resp}).catch(()=>{})}
      return route.continue()};
    await client.locator('[data-resa=refresh]').click();
    for(let i=0;i<100&&!held;i++)await sleep(40);
    await sleep(300);
    await click(client,'#lock19');release();await sleep(800);
    const hidden=await client.locator('#commerce').isHidden(),empty=!(await client.locator('#content19').innerText());
    note(width,'E-20','Lecture en vol livree apres le verrouillage : rien n est reaffiche',held&&hidden&&empty);
    hooks.client.gateway=null;
    await click(client,'#open19');
    note(width,'E-21','Apres verrouillage : plus de « Mes reservations » sans rouvrir son espace',!(await client.locator('[data-view=dossiers]').count()));
    if(width===390){
      await click(client,'#back19');await click(client,'header [data-act=account]');await click(client,'[data-act=unlock]');
      await client.fill('#panel [name=pin]','183407');await click(client,'#panel #submit');await click(client,'#open19');await tab(client,'dossiers');
      note(width,'E-22','Compte d appareil rouvert avec le code secret : le dossier est retrouve',(await doc(client)).includes(codeR));
    }
    note(width,'E-23','Aucune requete hors de la boucle locale ; aucune erreur de page',!foreign.length&&!errors.length,[...foreign,...errors].slice(0,4).join(' | '));
  }catch(e){
    failed++;console.log('FAIL '+width+' arret du parcours : '+e.message.split('\n').slice(0,6).join(' / '));
    for(const ctx of ctxs)for(const p of ctx.pages())console.log('   ecran : '+(await p.locator('body').innerText().catch(()=>'' )).replace(/\s+/g,' ').slice(0,420));
    if(errors.length)console.log('   erreurs : '+errors.slice(0,6).join(' | '));
  }finally{
    for(const c of ctxs)await c.close().catch(()=>{});
    ui?.kill();
    await pic.stopLive?.().catch(()=>{});await pic.tearDown().catch(()=>{});
  }
}
(async()=>{
  console.log('R4 45B',sha(regW));console.log('Commerce',sha(comW));
  if(!autocontrole()){console.log('\nBilan : auto-controle en echec, parcours non lance');process.exitCode=1;return}
  const server=await PocketIcServer.start();const browser=await chromium.launch();
  console.log('Chromium',browser.version());
  try{let i=0;for(const w of widths)await scenario(server,browser,w,i++)}
  finally{await browser.close();await server.stop()}
  console.log('\nBilan : '+results.filter(r=>r.good).length+' reussis, '+failed+' en echec');
  process.exitCode=failed?1:0;
})();
