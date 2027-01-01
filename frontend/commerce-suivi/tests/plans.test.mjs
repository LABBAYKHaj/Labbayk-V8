import {test} from 'node:test';
import assert from 'node:assert/strict';
import {plan, pieces, tableau} from '../plans.js';

function harness() {
  const forms = [], actions = {}, writes = [];
  return {
    admin:true, can:()=>true, block:value=>value.length ? 'Bloqué' : '',
    settings:[{key:'plan.docs',value:2n},{key:'plan.steps',value:2n}],
    esc:v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
    date:ns=>'date-'+ns, money:n=>n+' XAF',
    form(label,html,fn){forms.push({label,fn});return '<form>'+html+'</form>'},
    action(label,fn){actions[label]=fn;return '<button>'+label+'</button>'},
    write:async(...args)=>writes.push(args),
    root:{querySelector:()=>({querySelectorAll:()=>[],insertAdjacentHTML(){},
      lastElementChild:{querySelector:()=>({focus(){}})}})},
    forms, actions, writes
  };
}
const data = obj => {
  const fd=new FormData();
  for (const [key,value] of Object.entries(obj)) fd.set(key,value);
  return fd;
};
const model={docs:[{id:17n,title:'Passeport'}],steps:[{id:41n,title:'Visa',required:true}],version:7n};
const file={
  status:{sold:null},reservation:103n,versions:{docs:9n,steps:4n},plan:model,
  progress:{docsValidated:0n,docsTotal:2n,stepsDone:1n,stepsRequired:1n},
  allowed:{setDocState:[],setStep:[]},
  docs:[[{doc:17n,traveler:1n,state:{redo:null},reason:'<flou>',at:321n}]],
  steps:[{step:41n,done:true,at:123n,note:'NOTE_INTERNE'}]
};
const reservation={travelers:[{name:'A'},{name:'<Client B>'}]};

test('Le modèle conserve les identifiants, retire explicitement et délègue les nouveaux numéros au service',async()=>{
  const ui=harness();
  plan(ui,model,null);
  await ui.actions['Ajouter une pièce']();
  await ui.actions['Ajouter une étape']();
  await assert.rejects(ui.actions['Ajouter une étape'](),/Limite/);
  await ui.forms[0].fn(data({'docs-0':'Passeport à jour','docs-1':'Photo',
    'steps-0-remove':'on','steps-1':'Billet','steps-1-required':'on'}));
  assert.deepEqual(ui.writes,[['setPlanModel',7n,{docs:[
    {id:[17n],title:'Passeport à jour'},{id:[],title:'Photo'}],
    steps:[{id:[],title:'Billet',required:true}]}]]);
});

test('Le réglage de l’offre emploie la version de son plan et compte les caractères Unicode',async()=>{
  const ui=harness();
  plan(ui,model,43n);
  await assert.rejects(ui.forms[0].fn(data({'docs-0':'😀'.repeat(121),'steps-0':'Visa'})),/120/);
  assert.equal(ui.writes.length,0);
  await ui.forms[0].fn(data({'docs-0':'😀'.repeat(120),'steps-0':'Visa'}));
  assert.deepEqual(ui.writes[0].slice(0,3),['setOfferPlan',43n,7n]);
  assert.deepEqual(ui.writes[0][3].steps,[{id:[41n],title:'Visa',required:false}]);
  const read=harness();
  read.can=()=>false;
  read.admin=false;
  for(const target of [43n,null]) assert.doesNotMatch(plan(read,model,target),/<form|<input/);
});

test('Le pèlerin voit ses motifs mais jamais une note interne. Sans readFiles le vendeur ne voit aucun état individuel',()=>{
  const ui=harness();
  const html=pieces(ui,{...file,docs:file.docs[0]},reservation,false);
  assert.match(html,/&lt;flou>/);
  assert.match(html,/&lt;Client B>/);
  assert.doesNotMatch(html,/NOTE_INTERNE|<form|<flou>/);
  for (const [can,docs] of [[true,[]],[false,file.docs]]) {
    const restricted=harness();
    restricted.can=()=>can;
    const stats=pieces(restricted,{...file,docs},reservation,true);
    assert.match(stats,/0 \/ 2/);
    assert.doesNotMatch(stats,/flou|Passeport|Client B|name="state"/);
  }
});

test('La pièce utilise le rang du voyageur et sa propre version. Le motif est réservé à « À reprendre »',async()=>{
  const ui=harness();
  pieces(ui,file,reservation,true);
  const set=ui.forms[1].fn;
  await assert.rejects(set(data({state:'redo',reason:' '})),/obligatoire/);
  await assert.rejects(set(data({state:'redo',reason:'X'.repeat(301)})),/300/);
  await assert.rejects(set(data({state:'unexpected'})),/Sélectionnez/);
  await set(data({state:'redo',reason:'Photo floue'}));
  await set(data({state:'validated',reason:'Ancien motif'}));
  assert.deepEqual(ui.writes,[
    ['setDocState',103n,9n,1n,17n,{redo:null},'Photo floue'],
    ['setDocState',103n,9n,1n,17n,{validated:null},'']]);
});

test('Cases du vendeur, note interne et version. Aucun bouton si l’action est bloquée ou la vente annulée',async()=>{
  const ui=harness();
  assert.match(pieces(ui,file,reservation,true),/NOTE_INTERNE/);
  await ui.forms.at(-1).fn(data({note:'Suivi'}));
  assert.deepEqual(ui.writes,[['setStep',103n,4n,41n,false,'Suivi']]);
  const allowed={setDocState:[{role:null}],setStep:[{role:null}]};
  for (const f of [{...file,allowed},{...file,status:{cancelled:null}}]) {
    assert.doesNotMatch(pieces(ui,f,reservation,true),/<form/);
  }
});

test('Le tableau distingue les annulations et les options sans stock des options complètes',()=>{
  const d={at:5n,activeSales:3n,openRequests:8n,travelersSold:7n,receivedXaf:9007199254740993n,
    dueXaf:100n,readyFiles:2n,incompleteFiles:1n,soonDays:30n,departuresSoon:1n,cancelledRequests:4n,cancelledSales:2n,
    placeAlerts:0n,placeAlertLastAt:[],placesChecks:1n,placesCheckLastAt:[3n]};
  const stocks=[[],[0n],[1n]].map(available=>({offerTitle:'<essai>',optionLabel:'Séjour',available,full:available[0]===0n}));
  const html=tableau(harness(),d,stocks);
  for (const text of ['9007199254740993 XAF','Demandes annulées','Ventes annulées','Sans stock hôtelier',
    'Complet','1 place','date-3','&lt;essai>']) assert.ok(html.includes(text),text);
  assert.doesNotMatch(html,/undefined|<essai>/);
});
