import test from 'node:test';
import assert from 'node:assert/strict';
import {adminUI} from '../src/admin.js';
import {error} from '../src/policy.js';

function fixture(){
  const events=[];
  const s={p:{principal:'identifiant-essai',ii:true,admin:false,account:null},
    admin:false,linked:false,connected:true,events};
  s.read=async key=>{
    if(key==='myAdmin')return s.admin;
    assert.equal(key,'myAccount');
    if(!s.linked)throw error('notFound','');
    return {id:1n};
  };
  s.write=async()=>{s.admin=true;return true};
  const render=(...xs)=>xs.join(' ');
  const ui=adminUI({
    read:k=>{events.push(k);return s.read(k)},
    write:(...args)=>{assert.deepEqual(args,['acceptAdmin']);events.push(args[0]);return s.write()},
    dialog:(title,body,id,button)=>{s.modal={title,body,id,button}},
    refresh:async page=>{assert.equal(page,'account');events.push('refresh');ui.clear();s.modal=null},
    isCurrent:p=>s.connected&&p===s.p,
    say:text=>{s.notice=text},esc:render,link:render,row:render,mainBtn:render,note:render
  });
  s.ui=ui;
  s.open=()=>{
    ui.action('adm-open','',s.p);
    const fd=new FormData();
    fd.set('request',s.modal.body.match(/name="request" value="(\d+)"/)[1]);
    return fd;
  };
  s.submit=(fd,p=s.p)=>ui.submit('adm-accept',fd,p);
  return s;
}

test('Administration réservée à une identité Internet Identity distincte sans compte',()=>{
  const s=fixture();
  assert.match(s.ui.menu(s.p),/adm-open/);
  for(const bad of [{ii:false},{account:{id:1n}},{admin:true},{principal:''},{principal:'2vxsx-fae'}]){
    const f=fixture();Object.assign(f.p,bad);
    assert.equal(f.ui.menu(f.p),'');
    assert.throws(()=>f.open(),{code:'admin'});
    assert.deepEqual(f.events,[]);
  }
  const fd=s.open();
  assert.equal(s.modal.id,'adm-accept');
  assert.match(s.modal.body,/identifiant-essai/);
  assert.match(s.modal.body,/contrôleurs des canisters restent inchangés/);
  assert.match(s.modal.body,/perd ce rôle/);
  assert.equal(s.modal.button,'Accepter l’administration');
  assert.deepEqual(s.events,[]);
  assert.equal(fd.has('principal'),false);
});

test('Administration confirmée une fois et relue depuis le registre',async()=>{
  const s=fixture(),fd=s.open();
  const first=s.submit(fd);
  await assert.rejects(s.submit(fd),{code:'admin'});
  await first;
  assert.deepEqual(s.events,['myAdmin','myAccount','acceptAdmin','myAdmin','refresh']);
  assert.match(s.notice,/confirmé/);
  await assert.rejects(s.submit(fd),{code:'admin'});
});

test('Annulation, session changée ou ancien formulaire empêchent l’envoi',async()=>{
  const s=fixture(),old=s.open(),fd=s.open();
  await assert.rejects(s.submit(old),{code:'admin'});
  await assert.rejects(s.submit(fd,{...s.p}),{code:'admin'});
  s.connected=false;
  await assert.rejects(s.submit(fd),{code:'admin'});
  s.connected=true;s.ui.clear();
  await assert.rejects(s.submit(fd),{code:'admin'});
  assert.deepEqual(s.events,[]);
  const send=s.submit(s.open());
  s.ui.clear();
  await send;
  assert.deepEqual(s.events,['myAdmin']);
});

test('Un rôle déjà actif, un compte apparu ou une lecture indisponible bloquent l’écriture',async()=>{
  const s=fixture();s.admin=true;
  await s.submit(s.open());
  assert.deepEqual(s.events,['myAdmin','refresh']);
  const f=fixture();f.linked=true;
  await f.submit(f.open());
  assert.equal(f.modal.title,'Transfert refusé');
  assert.deepEqual(f.events,['myAdmin','myAccount']);
  const g=fixture();g.read=async()=>{throw error('network','')};
  await g.submit(g.open());
  assert.equal(g.modal.title,'Vérification indisponible');
  assert.deepEqual(g.events,['myAdmin']);
});

test('Le registre refuse une proposition absente ou adressée à une autre identité',async()=>{
  for(const code of ['notFound','forbidden']){
    const s=fixture();s.write=async()=>{throw error(code,'')};
    const fd=s.open();await s.submit(fd);
    assert.equal(s.modal.title,'Transfert refusé');
    assert.equal(s.modal.id,undefined);
    assert.equal(s.notice,undefined);
    await assert.rejects(s.submit(fd),{code:'admin'});
    assert.deepEqual(s.events,['myAdmin','myAccount','acceptAdmin']);
  }
});

test('Réponse perdue après acceptation, seul le rôle relu permet la confirmation',async()=>{
  for(const state of [true,false,null]){
    const s=fixture();s.write=async()=>{
      if(state===null)s.read=async()=>{throw error('network','')};
      else s.admin=state;
      throw error('unknown','');
    };
    const fd=s.open();await s.submit(fd);
    await assert.rejects(s.submit(fd),{code:'admin'});
    assert.deepEqual(s.events,['myAdmin','myAccount','acceptAdmin','myAdmin',...(state?['refresh']:[])]);
    if(state)assert.match(s.notice,/confirmé/);
    else{
      assert.equal(s.notice,undefined);
      assert.equal(s.modal.title,'Vérification indisponible');
      assert.equal(s.modal.id,undefined);
      assert.match(s.modal.body,/sans renvoyer/);
    }
  }
});

test('Réponse tardive après fermeture, aucune confirmation dans une autre session',async()=>{
  const s=fixture();
  s.write=async()=>{s.connected=false;s.ui.clear();return true};
  await s.submit(s.open());
  assert.deepEqual(s.events,['myAdmin','myAccount','acceptAdmin']);
  assert.equal(s.notice,undefined);
});
