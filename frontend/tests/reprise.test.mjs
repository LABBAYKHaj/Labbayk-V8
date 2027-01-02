import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleCreation,repriseAutorisee,saisieEnAttente} from '../commerce-local/reprise.js';

const page='offre-saisie',seller={agency:4n},snapshot={account:3n,signature:'droits'};
const draft={...snapshot,principal:'fictif',ref:'createOffer/agency/4'};

test('Reprise limitée à la même session, au même vendeur et à la même création',()=>{
  const can=(p,s,id,rights)=>repriseAutorisee(draft,p,s,id,rights);
  assert.equal(can(page,seller,'fictif',snapshot),true);
  for(const s of [{agency:5n},{provider:4n},null])
    assert.equal(can(page,s,'fictif',snapshot),false);
  for(const p of ['offre-hotel','dossiers','verifier'])
    assert.equal(can(p,seller,'fictif',snapshot),false);
  assert.equal(can(page,seller,'autre',snapshot),false);
  assert.equal(can(page,seller,'fictif',{...snapshot,account:8n}),false);
  assert.equal(can(page,seller,'fictif',{...snapshot,signature:'retrait'}),false);
});

test('Une création incertaine a priorité et ne copie aucun champ du formulaire',()=>{
  const root={querySelector(){throw Error('Lecture interdite')}};
  for(const [p,s,ref] of [[page,seller,'createOffer/agency/4'],
      ['offre-hotel',{provider:8n},'createHotel/provider/8']]){
    const pending=new Map([[ref,{token:'essai'}]]);
    assert.equal(cleCreation(p,s),ref);
    const saved=saisieEnAttente(root,p,{seller:s},pending);
    assert.equal(saved.ref,ref);
    assert.equal(saved.data,null);
    assert.equal(pending.get(ref).token,'essai');
  }
  for(const args of [{seller,offer:{}},{seller,hotel:{}}])
    assert.equal(saisieEnAttente(root,page,args,new Map()),undefined);
  assert.equal(saisieEnAttente(root,'dossiers',{seller},new Map()),undefined);
});
