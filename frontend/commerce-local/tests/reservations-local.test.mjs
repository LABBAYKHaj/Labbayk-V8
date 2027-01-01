import test from 'node:test';
import assert from 'node:assert/strict';
import {IDL} from '@icp-sdk/core/candid';
import {idlFactory} from '../../../backend/Commerce/build/Commerce.idl.cjs';
import {allowed,rates,reservations,sendBooking} from '../reservations.js';
import {fromReservation,bookingDate} from '../reservations-pdf.js';

const fn=new Map(idlFactory({IDL})._fields);
const input={offer:1n,offerVersion:7n,option:3n,beds:[2],couples:0,
  travelers:[{name:'Essai',gender:{woman:null}}],contact:'+23600000123',note:'Fictif'};
const r={status:{reserved:null},seller:{agency:1n},claim:[],soldAt:[],hasProof:true};
const failure=code=>Object.assign(Error(code),{code});

test('Confirmation perdue, aucun renvoi automatique, clé et contenu Candid identiques après relecture',async()=>{
  const calls=[],nav=[];
  let n=0;
  const ui={account:1n,pending:new Map(),current:()=>true,key:()=>String(++n),
    go:(...args)=>nav.push(args),call:async(method,...args)=>{
      assert.equal(method,'reserve');
      calls.push(IDL.encode(fn.get(method).argTypes,args));
      if(calls.length===1)throw failure('unknown');
      return 10n;
    }};
  await assert.rejects(sendBooking(ui,input),{code:'unknown'});
  assert.equal(calls.length,1);
  assert.equal(ui.pending.size,1);
  await assert.rejects(sendBooking(ui,{...input,note:'modification'}),/précédente/);
  await assert.rejects(sendBooking({...ui,account:2n}),/Dossier indisponible/);
  assert.equal(calls.length,1);
  await sendBooking(ui);
  assert.equal(n,1);assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);
  assert.deepEqual(nav,[['resa-detail',{id:10n}]]);assert.equal(ui.pending.size,0);
});
test('Prix périmé, aucun renvoi automatique et retour au catalogue demandé',async()=>{
  const ui={account:2n,pending:new Map(),key:()=>'K',call:async()=>{throw failure('stale')}};
  await assert.rejects(sendBooking(ui,input),/catalogue/);
  assert.equal(ui.pending.size,0);
});
test('Réponse après changement de session, aucun dossier ouvert',async()=>{
  const ui={account:1n,pending:new Map(),key:()=>'K',call:async()=>2n,
    current:()=>false,go:()=>assert.fail('navigation tardive')};
  await sendBooking(ui,input);
});
test('Réclamation, premier dépôt permis et pièce existante figée',()=>{
  const claim=[{at:1n,text:'Fictif'}];
  assert.equal(allowed({...r,claim,hasProof:false},'resa-detail').attach,true);
  const open=allowed({...r,claim},'resa-detail');
  assert.ok(!open.attach&&!open.remove&&!open.claim&&open.declare);
  const stopped=allowed({...r,status:{cancelled:null}},'resa-detail');
  assert.ok(stopped.remove&&!stopped.attach&&!stopped.cancel);
  for(const status of [{sold:null},{cancelled:null}]){
    const fixed=allowed({...r,status,soldAt:[1n]},'resa-detail');
    assert.ok(!fixed.declare&&!fixed.attach&&!fixed.remove);
  }
});
test('Les actes de vente et d’annulation suivent chacun le droit correspondant',()=>{
  const sales=permission=>allowed(r,'resa-sale',(_,p)=>p===permission);
  assert.ok(!sales('readRequests').sell&&!sales('readRequests').cancel);
  assert.ok(sales('decide').sell&&!sales('decide').cancel);
  assert.ok(!sales('safety').sell&&sales('safety').cancel);
  assert.ok(!Object.values(allowed(r,'resa-claim',()=>true)).some(Boolean));
});
test('Aucun appel pour une vue propriétaire ou vendeur sans droits',async()=>{
  const ui={account:3n,admin:false,can:()=>false,call:()=>assert.fail('appel injustifié')};
  for(const page of ['reclamations','resa-claim','ventes','resa-sale']){
    await assert.rejects(reservations(ui,page,{seller:r.seller}),/Dossier indisponible/);
  }
});
test('Aucun prix de remplacement pour les offres complètes ou masquées',()=>{
  const o={pricesShown:true,full:false,options:[{full:false,prices:[[{priceXaf:20n}]]},{full:true,prices:[[{priceXaf:5n}]]}]};
  assert.deepEqual(rates(o).map(r=>r.price.priceXaf),[20n]);
  assert.deepEqual(rates({...o,pricesShown:false}),[]);
  assert.deepEqual(rates({...o,full:true}),[]);
});
test('Le document prend uniquement les données du bon, sans contact ni texte de réclamation',()=>{
  const snapshot={offerTitle:'Essai',sellerName:'Agence',hotelNames:['Hôtel'],optionLabel:'Chambre',
    paymentInfo:'Au guichet',departure:[20270301],return:[20270311],unitPriceXaf:100n,totalXaf:100n,
    depositXaf:[50n],depositTotalXaf:[50n]};
  const doc=fromReservation({...r,...input,snapshot,paidXaf:[0n],code:'TEST',claim:[{text:'Privé'}],unitPriceXaf:1n});
  assert.equal(doc.unitPriceXaf,100n);assert.equal(doc.paidXaf,0n);
  assert.equal(doc.travelers[0].gender,'Femme');assert.equal(doc.paymentInfo,'Au guichet');
  assert.equal(bookingDate(doc.returnDate),'11/03/2027');
  assert.ok(!('contact' in doc)&&!('claim' in doc));
});
test('Un refus tardif ne supprime pas la nouvelle clé du même compte reconnecté',async()=>{
  const pending=new Map();
  let reject;
  const response=new Promise((_,fail)=>{reject=fail});
  const ui={pending,account:1n,key:()=>'avant',call:()=>response,current:()=>false};
  const old=sendBooking(ui,input);
  pending.clear();
  await assert.rejects(sendBooking({...ui,key:()=>'après',call:async()=>{throw failure('unknown')}},input),{code:'unknown'});
  reject(failure('stale'));
  await assert.rejects(old);
  assert.equal(pending.size,1);
  assert.equal([...pending.values()][0].key,'après');
});
