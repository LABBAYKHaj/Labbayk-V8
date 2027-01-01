'use strict';
// Deux modules Wasm réels dans V8. API IC et temps simulés en mémoire.
// Le choix d'un rôle est réservé au LAB sur données fictives. Aucun appel HTTP.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {Principal} = require('@icp-sdk/core/principal');
const {IDL} = require('@icp-sdk/core/candid');
const {PocketIc: Local} = require('../../inscription/wasm-local.cjs');

const contrat = '83108352762859ab0ccce1e3476248a6aad9f18bae383e6596cc0a1dc04efa1a';
const suivi = [
  'planModel','setPlanModel','offerPlan','setOfferPlan','addPayment','reversePayment',
  'verifyReceipt','setDocState','setCouples','createRoom','updateRoom','removeRoom',
  'assignBed','unassignBed','publishRooms','offerRooms','setStep','myFile','sellerFile',
  'myBox','dashboard','sellerStock','trackStatus'
];
const autorise = new Set([...suivi,'settings','myReservation','myReservations','sellerReservations']);
const digest = data => createHash('sha256').update(data).digest('hex');
const identite = suffix => Principal.selfAuthenticating(Buffer.from('suivi-local-'+suffix));

function ok(result){
  if(!Object.hasOwn(result,'ok'))throw Error('Préparation du LAB refusée. '+JSON.stringify(result.err,(_,x)=>typeof x==='bigint'?String(x):x));
  return result.ok;
}

async function createLab(){
  const root=path.resolve(process.env.SUIVI_BUILD || path.resolve(__dirname,'../../..'));
  const hashes=JSON.parse(fs.readFileSync(path.join(root,'backend/EMPREINTES.json'),'utf8'));
  assert.equal(hashes['contrat/Commerce-lot3a.did'],contrat,'Compilation du service 3a requise');
  function moduleLocal(dir,name,did,js){
    const prefix='backend/'+dir+'/build/'+name;
    const file=path.join(root,prefix), wasm=fs.readFileSync(file+'.wasm');
    assert.equal(digest(wasm),hashes[prefix+'.wasm'],prefix+'.wasm');
    assert.equal(digest(fs.readFileSync(file+'.did')),did,prefix+'.did');
    assert.equal(digest(fs.readFileSync(file+'.idl.cjs')),js,prefix+'.idl.cjs');
    return {wasm,idlFactory:require(file+'.idl.cjs').idlFactory};
  }
  const registry=moduleLocal('essai-1c/Entreprise','Entreprise',hashes['contrat/Entreprise.did'],
    '543b06beac22e05a39e0e9fca8ee2886f4d8d50215c68f8fa50f6393db8899fb');
  const commerce=moduleLocal('Commerce','Commerce',contrat,
    '5587f5055e14d17245a920218c255985f8e11a4f0ba0a208b94b042d24063839');
  const methods=new Map(commerce.idlFactory({IDL})._fields);
  assert.equal(methods.size,69);
  assert.equal(autorise.size,27);
  for(const method of autorise)assert(methods.has(method),method);

  const sim=Local.create();
  const labels={client:'Pèlerin',chef:'Chef · Alpha',commercial:'Commercial · Alpha',
    autre:'Chef · Beta',owner:'Propriétaire',visite:'Visiteur'};
  const ids=Object.fromEntries(Object.keys(labels).map(k=>[k,k==='visite'?Principal.anonymous():identite(k)]));
  const owner=ids.owner;
  const profiles={};
  const actors={};
  function actor(service,role){
    const a=sim.createActor(service);
    a.setPrincipal(ids[role]);
    return a;
  }
  // Le simulateur ne programme pas les minuteries. Déclencher l’export de
  // Commerce par sa file normale pour la reconnaissance et le stock de reçus.
  async function timer(){
    const target=sim.service(commerce.canisterId), original=target.e;
    target.e={...original,'canister_update __timer':()=>{
      original.canister_global_timer();
      target.ctx.replied=true;
    }};
    try{
      await sim.invoke(target,'__timer',Buffer.from(commerce.canisterId.toUint8Array()),Buffer.alloc(0));
    }finally{target.e=original}
  }
  const start=performance.now(), date=Date.UTC(2027,0,1,12);
  let closed=false;
  const close=()=>{closed=true;sim.tearDown()};
  try{
    sim.setTime(date);
    for(const service of [registry,commerce]){
      service.canisterId=sim.createCanister({sender:owner});
      const arg=IDL.encode([IDL.Principal],[service===registry?owner:registry.canisterId]);
      sim.installCode({sender:owner,canisterId:service.canisterId,wasm:service.wasm,arg});
    }
    const admin=actor(registry,'owner');
    ok(await admin.setService(commerce.canisterId,true));
    ok(await admin.setSetting('signup.free',1n));
    const policy=ok(await admin.publishPolicy('Charte de test','exemple-local'));
    async function agence(role,key){
      const person=actor(registry,role), account=ok(await person.register());
      ok(await person.setRecovery(identite('secours-'+key)));
      const agency=ok(await admin.registerAgency({
        name:'Agence Essai '+key,key,reference:'TEST-'+key,country:'CF',city:'Bangui',
        validUntil:BigInt(date+200*86400000)*1000000n
      }));
      ok(await admin.activate(agency,ok(await admin.agency(agency)).version));
      ok(await person.acceptChief(ok(await admin.proposeChief(agency,account,'chef-'+key))));
      ok(await person.acceptPolicy(agency,policy));
      return agency;
    }
    const agency=await agence('chef','Alpha');
    await agence('autre','Beta');
    const invitation=ok(await actor(registry,'chef').inviteMember(agency,{sales:null}));
    ok(await actor(registry,'commercial').redeem(invitation.code));
    ok(await actor(registry,'client').register());
    for(const [role,label] of Object.entries(labels)){
      const person=actor(registry,role);
      const membership=(await person.myMemberships()).find(m=>m.active && 'active' in m.agencyState);
      profiles[role]={label,admin:await person.myAdmin(),seller:membership?{agency:membership.agency}:null,
        permissions:membership?membership.permissions.map(p=>Object.keys(p)[0]):[]};
      actors[role]=actor(commerce,role);
    }
    const seller={agency};
    const {chef,client}=actors;
    const model=await actors.owner.planModel();
    ok(await actors.owner.setPlanModel(model.version,{
      docs:[{id:[],title:'Passeport'}],steps:[{id:[],title:'Étape de test',required:true}]
    }));
    ok(await chef.setPaymentInfo(seller,0n,'Paiement fictif au guichet'));
    const hotel=ok(await chef.createHotel(seller,'hotel-1',{
      name:'Hôtel Essai',city:{makkah:null},gps:[],declaredDistanceM:[500n],about:'Hôtel fictif'
    }));
    const offer=ok(await chef.createOffer(seller,'offre-1',{
      kind:{omra:null},rubric:{lodging:null},tier:[],title:'Séjour Essai',about:'Séjour fictif',
      departure:[20270301],return:[20270315],depositXaf:[],
      options:[{id:[],optionLabel:'La Mecque',hotels:[hotel],bedsMax:[],
        prices:[{beds:[2],priceXaf:200000n,breakdown:[]}]}]
    }));
    ok(await chef.setPlaces(offer,hotel,1n,10n));
    ok(await chef.publishOffer(offer,1n));
    sim.advanceTime(1);
    await timer();
    const fiche=ok(await actors.visite.publicOffer(offer));
    const reservation=ok(await client.reserve('vente-locale',{
      offer,offerVersion:fiche.version,option:fiche.options[0].id,beds:[2],couples:1,
      contact:'Contact fictif',note:'',travelers:[
        {gender:{man:null},name:'Voyageur 1'},{gender:{woman:null},name:'Voyageuse 2'}]
    }));
    ok(await chef.markSold(reservation,1n,100000n));
    const f=ok(await client.myFile(reservation));
    assert.equal(f.ledger.dueXaf,300000n);
    assert.equal(f.ledger.payments.length,1);
    assert.equal(f.plan.docs[0].title,'Passeport');
    assert.equal(f.plan.steps[0].title,'Étape de test');
  }catch(e){close();throw e}

  // Une seule file dans la simulation. Les vérifications d'identité et de
  // droits sont celles des deux services, y compris pour les refus attendus.
  let tail=Promise.resolve();
  async function request(role,method,args=[]){
    if(typeof role!=='string'||!Object.hasOwn(actors,role)||!autorise.has(method)||!Array.isArray(args)||
        args.length!==methods.get(method).argTypes.length)throw Error('Appel du LAB inconnu.');
    const next=tail.then(async()=>{
      if(closed)throw Error('Banc fermé.');
      sim.setTime(Math.max(sim.getTime()+1,date+Math.floor(performance.now()-start)));
      await timer();
      return actors[role][method](...args);
    });
    tail=next.catch(()=>{});
    return next;
  }
  return {request,profiles,close};
}
module.exports={createLab};
