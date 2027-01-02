import {readFileSync} from 'node:fs';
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
  const info={account:[7n],admin:false,browseOpen:true,certifiedAt:1000000000n,validUntil:121000000000n};
  assert.equal(lifetime(info,7n,false,0,1000),60000);
  assert.throws(()=>lifetime({...info,browseOpen:false},7n,false,0,60000),{code:'expired'});
  assert.throws(()=>lifetime({...info,account:[]},7n,false,0,1000),{code:'locked'});
});

test('Même durée pour la visite et le compte, quelle que soit l’heure du téléphone',t=>{
  const server=1798761600123456789n;
  const clock=t.mock.method(Date,'now');
  for(const skew of [-40,0,10,20,40,120,121]){
    clock.mock.mockImplementation(()=>Number(server/1000000n)+skew*1000);
    for(const id of [null,7n]){
      const info={account:id?[id]:[],admin:false,certifiedAt:server,validUntil:server+15000999999n};
      assert.equal(lifetime(info,id,false,500,700),15500);
      assert.throws(()=>lifetime(info,id,false,500,15500),{code:'expired'});
    }
  }
  assert.equal(clock.mock.callCount(),0);
});

test('Un hello en cache ne repousse pas la limite, même après un trajet plus rapide',()=>{
  const info={account:[7n],admin:false,certifiedAt:100000000000n,validUntil:115000000000n};
  const previous={validUntil:info.validUntil,until:lifetime(info,7n,false,0,500)};
  const cached={...info,certifiedAt:110000000000n};
  assert.equal(lifetime(cached,7n,false,10200,10300,previous),15000);
  assert.throws(()=>lifetime(cached,7n,false,10200,15000,previous),{code:'expired'});
  assert.throws(()=>lifetime({...info,validUntil:114000000000n},7n,false,1000,1500,previous),{code:'expired'});
  assert.equal(lifetime({...info,certifiedAt:116000000000n,validUntil:176000000000n},
    7n,false,16000,17000,previous),76000);
});

test('Aucune durée de secours quand le temps du service manque ou que la réponse a expiré',()=>{
  const base={account:[],admin:false,validUntil:115000000000n};
  for(const certifiedAt of [undefined,null,0n,-1n,100000]){
    assert.throws(()=>lifetime({...base,certifiedAt},null,false,100,500),{code:'registry'});
  }
  for(const certifiedAt of [115000000000n,116000000000n,114700000000n]){
    assert.throws(()=>lifetime({...base,certifiedAt},null,false,100,500),{code:'expired'});
  }
});

test('Le portail explique la marge d’avance avant connexion sans prolonger les droits',()=>{
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const start=read('portail.html').match(/<section id="start19"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  const help=start?.match(/<details>\s*<summary>Heure du téléphone<\/summary>([\s\S]*?)<\/details>/)?.[1];
  assert.ok(help,'Aide sur l’heure absente avant connexion');
  assert.match(help,/heure automatique/i);
  assert.match(help,/simulation locale/i);
  // À la seconde zéro, l’arrondi ne retranche rien à la durée des enveloppes.
  const minutes=Number(read('transport.js').match(/ingressExpiryInMinutes:\s*(\d+)/)?.[1]);
  assert.equal(Number(help.match(/(\d+) secondes d’avance/)?.[1]),300-60*minutes);
});
