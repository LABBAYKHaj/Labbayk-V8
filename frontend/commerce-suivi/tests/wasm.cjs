'use strict';
// Parcours local du lot 3a. Le banc crée son propre jeu fictif à chaque exécution.
(async()=>{
 const {createLab}=require('./banc.cjs');
 const assert=require('node:assert/strict');
 const l=await createLab();
 const used=new Set();
 let n=0;
 const call=async (role,method,...args)=>{
   used.add(method);n++;
   const result=await l.request(role,method,args);
   assert(!('err' in result),method+' / '+JSON.stringify(result.err,(_,x)=>typeof x==='bigint'?String(x):x));
   return Object.hasOwn(result,'ok')?result.ok:result;
 }
 const c=(method,...args)=>call('chef',method,...args), p=(method,...args)=>call('client',method,...args), o=(method,...args)=>call('owner',method,...args);
 const seller=l.profiles.chef.seller;
 try{
   assert.equal((await call('visite','settings')).length>0,true);
   assert.equal((await o('trackStatus')).payments,1n);
   const plan=await o('planModel');
   await o('setPlanModel',plan.version,{docs:[{id:[],title:'Test'}],steps:[]});
   const tpl=await c('offerPlan',1n);
   assert.equal(tpl.docs[0].title,'Passeport');
   await c('setOfferPlan',1n,tpl.version,{docs:tpl.docs.map(d=>({...d,id:[d.id]})),steps:tpl.steps.map(s=>({...s,id:[s.id]}))});
   const f=await c('sellerFile',1n);
   assert.equal((await c('sellerReservations',seller,{status:[],offer:[]},0n,10n)).total,1n);
   assert.deepEqual((await c('sellerStock',seller,0n,10n)).items[0].available,[8n]);
   assert.equal((await c('dashboard',seller)).activeSales,1n);
   assert.equal((await p('myReservations',0n,10n)).total,1n);
   assert.equal((await p('myReservation',1n)).code,f.code);
   assert.equal((await p('myBox',0n,10n)).total,3n);
   const pil=await p('myFile',1n);
   assert.equal(pil.ledger.dueXaf,300000n);
   // Verrou dès le premier lit, puis visibilité uniquement après publication.
   await p('setCouples',1n,pil.couplesVersion,[{a:0n,b:1n}]);
   const id=await c('createRoom',1n,'test',{hotel:1n,name:'Deux',beds:2});
   const pages=()=>c('offerRooms',1n,1n,0n,10n);
   let rooms=await pages();
   await c('updateRoom',id,rooms.items[0].version,'Porte 1',2);
   rooms=await pages();
   await c('assignBed',id,rooms.items[0].version,1n,0n,0n,1);
   assert.deepEqual(await l.request('client','setCouples',[1n,1n,[]]),{err:{bedAssigned:null}});
   rooms=await pages();
   await c('assignBed',id,rooms.items[0].version,1n,1n,0n,2);
   rooms=await pages();
   assert.equal((await p('myFile',1n)).beds.length,0);
   await c('publishRooms',1n,1n,rooms.setVersion,true);
   assert.equal((await p('myFile',1n)).beds.length,2);
   // Le solde, les pièces et les étapes font évoluer la préparation de la vente.
   await c('setDocState',1n,0n,0n,f.plan.docs[0].id,{validated:null},'');
   await c('setDocState',1n,1n,1n,f.plan.docs[0].id,{validated:null},'');
   await c('setStep',1n,0n,f.plan.steps[0].id,true,'interne');
   const input={amountXaf:300000n,paidOn:20270101,method:{cash:null},note:'Essai'};
   const payment=await call('commercial','addPayment',1n,'cle-test',f.ledger.version,input);
   const after=await p('myFile',1n);
   assert.equal(after.progress.ready,true);
   assert(!Object.hasOwn(after.steps[0],'note'));
   const receipt=after.ledger.payments.find(p=>p.id===payment).receipt;
   const check=await call('visite','verifyReceipt',receipt);
   assert.deepEqual(Object.keys(check).sort(),['at','receipt','reversed']);
   assert.equal(check.reversed,false);
   await call('commercial','reversePayment',1n,payment,after.ledger.version,'erreur');
   assert.equal((await call('visite','verifyReceipt',receipt)).reversed,true);
   assert.equal((await p('myFile',1n)).progress.ready,false);
   await c('unassignBed',1n,0n,1n,1n);
   await c('unassignBed',1n,1n,1n,1n);
   rooms=await pages();
   await c('removeRoom',id,rooms.items[0].version);
   await p('setCouples',1n,1n,[]);
   assert.equal((await call('commercial','sellerFile',1n)).docs.length,0);
   for(const role of ['owner','autre','visite']){
     const denied=await l.request(role,'sellerFile',[1n]);
     assert.deepEqual(denied,role==='visite'?{err:{unauthenticated:null}}:{err:{forbidden:null}});
   }
   await assert.rejects(l.request('client','markSold',[1n,1n,1n]),/Appel du LAB inconnu/);
   assert.equal(n,41);
   assert.equal(used.size,27);
   console.log(n+' appels réussis sur '+used.size+' méthodes et 5 refus vérifiés, sur deux modules Wasm locaux.');
 }finally{l.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
