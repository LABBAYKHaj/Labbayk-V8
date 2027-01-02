// Inclus dans npm --prefix frontend test avant la compilation des services.
import '../commerce-suivi/tests/chambres.test.mjs';
import '../commerce-suivi/tests/paiements.test.mjs';
import '../commerce-suivi/tests/plans.test.mjs';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {checkFile,roomPage,routes,render} from '../commerce-suivi/dossier.js';

test('Le contrat du suivi est celui du 3a gelé',()=>{
  const did=readFileSync(new URL('../../contrat/Commerce-lot3a.did',import.meta.url));
  assert.equal(createHash('sha256').update(did).digest('hex'),
    '83108352762859ab0ccce1e3476248a6aad9f18bae383e6596cc0a1dc04efa1a');
});

test('Dossier du pèlerin, correspondance et absence de notes et de placements internes',()=>{
  const r={id:3n,code:'test',seller:{agency:9n},status:{sold:null},snapshot:{totalXaf:90n}};
  const f={reservation:r.id,code:r.code,steps:[],beds:[],status:r.status,ledger:{reservation:r.id,totalXaf:90n}};
  checkFile(f,r,null);
  assert.throws(()=>checkFile(f,r,{agency:8n}));
  assert.throws(()=>checkFile(f,r,{provider:9n}));
  for(const diff of [{reservation:1n},{code:'autre'},{status:{cancelled:null}},
    {placements:[]},{steps:[{note:'privé'}]},{beds:[{occupants:[]}]},{ledger:{reservation:r.id,totalXaf:99n}}]){
    assert.throws(()=>checkFile({...f,...diff},r,null));
  }
});

test('Les profils visiteur et propriétaire ne présentent pas le menu des dossiers',()=>{
  assert.deepEqual(routes('visite',{}).map(x=>x[0]),['verify']);
  assert.deepEqual(routes('owner',{admin:true}).map(x=>x[0]),['model','status','verify']);
});

test('Une liste de chambres modifiée entre deux pages bloque la publication',async()=>{
  const head={anchor:1n,total:2n,items:[{id:1n}],setVersion:3n};
  const load=partial=>roomPage(async(_,offer,hotel,offset)=>offset===0n?head:{...head,items:[{id:2n}],...partial},1n,3n);
  assert.equal((await load({})).items.length,2);
  for(const change of [{anchor:2n},{setVersion:4n},{items:[]},{total:3n}])await assert.rejects(load(change));
});

test('Un reçu annulé dans la boîte ne présente aucun téléchargement',async()=>{
  const ui={esc:String,date:String,action:()=>assert.fail(),call:async()=>({
    total:1n,items:[{kind:{receipt:1n},number:'test',at:0n,void:true}]
  })};
  const html=await render(ui,{view:'box'});
  assert.match(html,/Annulé/);
  assert.doesNotMatch(html,/Télécharger/);
});

test('Avancement, solde historique après annulation et montant à régler uniquement sur vente active',async()=>{
  for(const seller of [null,{agency:9n}]){
    for(const cancelled of [false,true]){
      for(const dueXaf of [30n,0n]){
        const status=cancelled?{cancelled:null}:{sold:null};
        const r={id:3n,code:'test',seller:{agency:9n},status,soldAt:[1n],travelers:[],snapshot:{offerTitle:'Essai',totalXaf:90n}};
        const f={reservation:r.id,code:r.code,status,steps:[],beds:[],ledger:{reservation:r.id,totalXaf:90n,dueXaf},
          progress:{paymentComplete:dueXaf===0n,docsValidated:0n,docsTotal:0n,bedsAssigned:0n,bedsTotal:0n,stepsDone:0n,stepsRequired:0n}};
        const ui={seller,can:()=>false,action:()=>'',esc:String,money:n=>n+' FCFA',
          call:async method=>({myReservation:r,sellerReservations:{items:[r]},myFile:f,sellerFile:f})[method]};
        const html=await render(ui,{view:'file',id:r.id,code:r.code,offset:0n,tab:'summary'});
        if(cancelled){
          assert.doesNotMatch(html,/à régler|Soldé/);
          assert.match(html,/Solde à l’annulation/);
          assert.ok(html.includes('<strong>'+dueXaf+' FCFA</strong>'));
        }else{
          assert.match(html,dueXaf?/30 FCFA à régler/:/Soldé/);
          assert.doesNotMatch(html,/Solde à l’annulation/);
        }
      }
    }
  }
});

test('Le suivi explique les refus d’agrément Hajj et de visite libre',async t=>{
  const role={add(){}},message={scrollIntoView(){}};
  const root={replaceChildren(){},setAttribute(){},addEventListener(){}};
  const elements={'#role':role,'#message':message,'#result':root,nav:{replaceChildren(){}}};
  let reason='hajjNotApproved';
  const mocks={
    document:{querySelector:key=>elements[key],addEventListener(){}},
    Option:class {},
    fetch:async(_,request)=>{
      const {method}=JSON.parse(request.body);
      const data=method==='profiles'?{profiles:{client:{label:'Pèlerin',permissions:[]}}}:{err:{[reason]:null}};
      return {ok:true,text:async()=>JSON.stringify(data)};
    }
  };
  for(const [key,value] of Object.entries(mocks)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key]});
    globalThis[key]=value;
  }
  await import('../commerce-suivi/app.js');
  const messages=[message.textContent];
  for(reason of ['browseClosed','inconnu']){
    await role.onchange();
    messages.push(message.textContent);
  }
  assert.deepEqual(messages,[
    'L’agence doit être agréée pour le Hajj.',
    'La visite libre est fermée. Ouvrez votre espace.',
    'Cette opération est indisponible.'
  ]);
});

test('T5 : le pèlerin lit les lits publiés et le vendeur les attributions, sans déduire le départ du compteur',async()=>{
  const r={id:1n,code:'LAB',seller:{agency:7n},status:{sold:null},soldAt:[1n],
    travelers:[{name:'A'},{name:'B'}],snapshot:{offerTitle:'Essai',totalXaf:100n}};
  for(const [seller,count,ready] of [[null,0n,false],[null,2n,false],[null,4n,false],[null,4n,true],[r.seller,4n,true]]){
    const progress={bedsAssigned:count,bedsTotal:4n,ready,paymentComplete:true,
      docsValidated:2n,docsTotal:2n,stepsDone:ready?1n:0n,stepsRequired:1n};
    const f={reservation:r.id,code:r.code,status:r.status,progress,steps:[],
      ledger:{reservation:r.id,totalXaf:100n,dueXaf:0n},
      ...(seller?{placements:[]}:{beds:Array.from({length:Number(count)},()=>({}))})};
    const ui={seller,can:()=>false,action:()=>'',esc:String,
      call:async method=>({myReservation:r,sellerReservations:{items:[r]},myFile:f,sellerFile:f})[method]};
    const html=await render(ui,{view:'file',id:r.id,code:r.code,offset:0n,tab:'summary'});
    const label=seller?'Lits attribués':'Lits publiés';
    assert.ok(html.includes(label+'</div><strong>'+count+' / 4</strong>'),label);
    assert.doesNotMatch(html,seller?/Lits publiés/:/Lits attribués/);
    assert.equal(html.includes('Prêt au départ'),ready);
  }
});
