import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rightsSignature,lifetime} from '../droits.js';

test('La visite libre ne ferme pas un dossier connecté ni la vue administrateur',()=>{
  for(const [account,admin] of [[7n,false],[null,true],[8n,true]]){
    assert.equal(rightsSignature(account,admin,true,[],null),
      rightsSignature(account,admin,false,[],null));
  }
});

test('Pour le visiteur, fermer la visite libre invalide la vue',()=>{
  assert.notEqual(rightsSignature(null,false,true,[],null),
    rightsSignature(null,false,false,[],null));
});

test('Un changement effectif de compte, rôle, permissions ou activité invalide la vue',()=>{
  const member={agency:2n,active:true,permissions:[{sell:null}]};
  const provider={account:7n,active:true,name:'LAB'};
  const sign=(id=7n,admin=false,members=[member],p=provider)=>rightsSignature(id,admin,true,members,p);
  for(const next of [sign(9n),sign(7n,true),sign(7n,false,[]),
    sign(7n,false,[{...member,permissions:[]}]),sign(7n,false,[{...member,active:false}]),
    sign(7n,false,[member],{...provider,active:false})])assert.notEqual(next,sign());
});

test('Une signature stable ne prolonge pas une autorisation expirée',()=>{
  const info={account:[7n],admin:false,browseOpen:true,validUntil:120000000000n};
  assert.equal(lifetime(info,7n,false,0,1000),60000);
  assert.throws(()=>lifetime({...info,browseOpen:false},7n,false,0,60000),{code:'registry'});
  assert.throws(()=>lifetime({...info,account:[]},7n,false,0,1000),{code:'locked'});
});
