import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rightsUI} from '../src/rights.js';
import {error} from '../src/policy.js';

function fixture(state='active',n=2){
  const acc={id:1n,version:1n,keys:[{toText:()=> 'essai'}]};
  const agency={agency:3n,active:true,role:{chief:null},agencyState:{[state]:null},
    permissions:[{readProfile:null},...(state==='active'?[{manageTeam:null}]:[])],name:'Essai'};
  const p={ii:true,admin:false,principal:'essai',account:acc,memberships:[agency]};
  const people=Array.from({length:n},(_,i)=>({account:BigInt(i+1),active:true,role:i?{files:null}:{chief:null},version:10n,since:1n}));
  const t={p,agency,acc,people,log:[],writes:[],seq:44n,valid:true};
  const read=async(method,id,q)=>{
    t.log.push(method);
    if(t.offline)throw error('network','');
    if(method==='myAccount')return acc;
    if(method==='myMemberships')return [structuredClone(agency)];
    assert.equal(method,'members');assert.equal(id,3n);
    assert.deepEqual(q,{offset:q.offset,limit:100n,role:[],activeOnly:false});
    const page=people.slice(Number(q.offset),Number(q.offset+q.limit));
    return {total:BigInt(people.length),changeSeq:t.seq+(q.offset&&t.split?1n:0n),items:structuredClone(page)};
  };
  const write=async(...args)=>{
    t.writes.push(args);
    if(t.custom)return await t.custom(...args);
    const [op,agency,who,v]=args;
    assert.equal(agency,3n);assert.notEqual(who,1n);
    const m=people.find(x=>x.account===who);
    assert.equal(v,m.version);m.active=op==='restoreMember';m.version++;
    return m.version;
  };
  const render=(...a)=>a.join(' ');
  const ui=rightsUI({read,write,row:render,note:render,link:render,esc:render,mainBtn:render,kind:o=>Object.keys(o)[0],
    isCurrent:x=>x===p&&t.valid,
    dialog:(title,body,id)=>{t.modal={title,body,id};t.log.push(title)}});
  t.ui=ui;
  t.open=()=>ui.action('rights-open','3',p);
  t.pick=async(who='2')=>{await ui.action('rights-pick',who,p);const fd=new FormData();
    fd.set('request',t.modal.body.match(/name="request" value="(\d+)"/)[1]);t.fd=fd};
  t.submit=()=>ui.submit('rights-confirm',t.fd,p);
  t.recheck=()=>ui.action('rights-check','',p);
  return t;
}
test('direction II uniquement, agence correspondante, accès fermés en cas de suspension du chef',async()=>{
  const t=fixture();
  for(const p of [{...t.p,ii:false},{...t.p,admin:true},{...t.p,account:null},null])assert.equal(t.ui.menu(p),'');
  await assert.rejects(t.ui.action('rights-open','44',t.p));
  t.agency.permissions=[];assert.equal(t.ui.menu(t.p),'');await assert.rejects(t.open());
  assert.deepEqual(t.writes,[]);
});
test('200 membres, deuxième page, pas de retrait du chef ni de cible arbitraire',async()=>{
  const t=fixture('active',200);await t.open();assert.match(t.modal.body,/Compte nº 200/);
  await assert.rejects(t.pick('1'));await assert.rejects(t.pick('201'));await t.pick('200');
  await t.submit();assert.deepEqual(t.writes,[['revokeMember',3n,200n,10n]]);
  assert.equal(t.modal.title,'Retrait confirmé');assert.ok(t.log.indexOf('Retrait demandé')<t.log.indexOf('Retrait confirmé'));
});
test('deux pages lues sur des versions différentes interrompent la sélection',async()=>{
  const t=fixture('active',200);t.split=true;await t.open();
  assert.equal(t.modal.title,'Vérification indisponible');assert.deepEqual(t.writes,[]);
});
test('agence suspendue, en attente ou expirée, seul le retrait est possible',async()=>{
  for(const state of ['suspended','pending','expired']){
    const t=fixture(state);await t.open();await t.pick();await t.submit();
    assert.deepEqual(t.writes,[['restrictMember',3n,2n,10n]]);
    await t.open();assert.doesNotMatch(t.modal.body,/rights-pick/);await assert.rejects(t.pick());
  }
  const t=fixture('closed');assert.equal(t.ui.menu(t.p),'');
});
test('rétablissement uniquement après une nouvelle confirmation explicite',async()=>{
  const t=fixture();t.people[1].active=false;await t.open();await t.pick();t.ui.clear();
  await assert.rejects(t.submit());assert.deepEqual(t.writes,[]);
  await t.open();await t.pick();await t.submit();
  assert.deepEqual(t.writes,[['restoreMember',3n,2n,10n]]);assert.equal(t.modal.title,'Rétablissement confirmé');
});
test('changement de version, de rôle ou de direction entre sélection et confirmation',async()=>{
  for(const change of [t=>t.people[1].version++,t=>t.people[1].role={sales:null},t=>t.agency.permissions=[],t=>t.agency.agencyState={suspended:null}]){
    const t=fixture();await t.open();await t.pick();change(t);await t.submit();
    assert.notEqual(t.modal.title,'Retrait confirmé');assert.deepEqual(t.writes,[]);
  }
});
test('pas de double envoi ni de validation tardive si la session a changé',async()=>{
  const t=fixture();await t.open();await t.pick();
  let release;t.custom=()=>new Promise(r=>{release=r});
  const pending=t.submit();await new Promise(r=>setImmediate(r));
  assert.equal(t.modal.title,'Retrait demandé');await assert.rejects(t.submit());
  t.valid=false;t.ui.clear();release(11n);await pending;assert.equal(t.writes.length,1);
  assert.ok(!t.log.includes('Retrait confirmé'));
});
test('réponse perdue, panne puis relecture manuelle sans nouvelle écriture',async()=>{
  const t=fixture();await t.open();await t.pick();
  t.custom=()=>{t.people[1].active=false;t.people[1].version++;t.offline=true;throw error('unknown','')};
  await t.submit();assert.equal(t.modal.title,'Vérification indisponible');
  await t.recheck();assert.equal(t.modal.title,'Vérification indisponible');
  t.offline=false;await t.recheck();assert.equal(t.modal.title,'Retrait confirmé');assert.equal(t.writes.length,1);
});
test('réponse positive avec relecture incohérente ou plus récente, aucune fausse confirmation',async()=>{
  for(const change of [m=>{},m=>{m.active=false;m.version+=3n},m=>{m.active=false;m.version++;m.role={logistics:null}}]){
    const t=fixture();await t.open();await t.pick();
    t.custom=()=>{change(t.people[1]);return 11n};
    await t.submit();assert.equal(t.modal.title,'Vérification indisponible');
    await t.recheck();assert.equal(t.modal.title,'Vérification indisponible');assert.equal(t.writes.length,1);
  }
});
test('refus du registre distinct d’une confirmation perdue',async()=>{
  const t=fixture();await t.open();await t.pick();
  t.custom=()=>{throw error('stale','')};await t.submit();
  assert.equal(t.modal.title,'Demande refusée');assert.equal(t.writes.length,1);await assert.rejects(t.recheck());
});
