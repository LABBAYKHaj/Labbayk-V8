import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {architecture, sources, site, inventory} from '../essai19/site.mjs';

const sha=(x,encoding='hex')=>createHash('sha256').update(x).digest(encoding);
const manifest=readFileSync(new URL('../hebergement/site/.well-known/ic-architecture',import.meta.url));
test('19 · manifeste de la copie uniquement, refus des substitutions et doublons',()=>{
  const before=JSON.parse(manifest), after=JSON.parse(architecture(manifest));
  assert.equal(after.canisters.length,4);
  assert.deepEqual(after.canisters.slice(0,3),before.canisters);
  const last=after.canisters[3];
  assert.equal(last.id,'hbujo-4iaaa-aaaau-ahnjq-cai');
  assert.equal(last.name,'commerce');
  assert.throws(()=>architecture(JSON.stringify(after)));
  assert.throws(()=>architecture(manifest.toString().replace('registre','autre')));
});

test('19 · session R4 unique, sans identité locale et refus après perte de session',()=>{
  const {shell,entry,connection}=sources();
  assert.doesNotMatch(shell+entry,/public19|localId|éphémère|registre local/);
  assert.match(connection,/shouldFetchRootKey:false,verifyQuerySignatures:true,retryTimes:0/);
  assert.match(connection,/commerceActor\(s.agent,dest.commerce\)/);
  assert.match(connection,/for\(const fn of changes\)fn\(\)/);
  assert.match(connection,/checkSession\(s\);\s+return unpackCommerce/);
  assert.match(connection,/!s.principal&&!publicCalls.has/);
  assert.doesNotMatch(connection,/shouldFetchRootKey:true|Ed25519KeyIdentity/);
});

test('19 · site D4 construit hors ligne, références, CSP et inventaire du candidat',async()=>{
  const files=await site();
  assert.equal(files.length,8);
  const map=new Map(files);
  const page=map.get('index.html').toString();
  assert.match(page,/connect-src https:\/\/icp-api\.io;/);
  assert.match(page,/manifest-src 'self'/);
  assert.match(page,/name="labbayk-version"/);
  assert.doesNotMatch(page,/passerelle locale|simulation locale/i);
  assert.match(page,/Le service Commerce ne répond pas/);
  assert.match(page,/Offres et réservations/);
  assert.ok(!page.includes('pbxds-kqaaa-aaaam-ajwca-cai'));
  for(const tag of ['style','script']){
    const code=page.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
    assert.ok(page.includes(tag+"-src 'sha256-"+sha(code,'base64')+"'"));
  }
  assert.equal(sha(map.get('_headers')),'f4d40fe9d9eaa159c42aceeb0c6c1a05fad842b4c87704ae36ca1676e79216e9');
  assert.deepEqual(map.get('.well-known/ic-architecture'),architecture(manifest));
  console.log('LAB19 inventaire SHA256',sha(inventory(files)));
  for(const [name,data] of files)console.log('LAB19',name,sha(data),data.length);
});

test('19 · textes du site distincts du banc local',()=>{
  const {shell,rights}=sources();
  assert.doesNotMatch(shell,/simulation locale|120 secondes/i);
  assert.match(shell,/heure automatique/);
  assert.match(rights,/Le service Commerce ne répond pas/);
  assert.doesNotMatch(rights,/passerelle locale/i);
});

// Même code de connexion, sans charger le SDK ni exposer de réseau au module.
const registryInfo=()=>({service:'entreprise',contract:3n,schema:1n});
function bench(info=registryInfo){
  const {connection,rights}=sources();
  const policy=readFileSync(new URL('../src/policy.js',import.meta.url),'utf8');
  const script=s=>s.replace(/^import .*$/gm,'').replace(/^export /gm,'');
  const win={isSecureContext:true};win.top=win.self=win;
  let agents=0, calls=0, finish;
  const key={toText:()=>'test',isAnonymous:()=>false};
  const identity={getPrincipal:()=>key};
  class AuthClient{
    signIn(){return new Promise(resolve=>{finish=()=>resolve(identity)})}
    isAuthenticated(){return true}
    getPrincipal(){return key}
    async signOut(){}
  }
  const api=runInNewContext(`
    ${script(policy)}
    const {failure,mutations,methods,publicCalls,unpackCommerce}=(()=>{
      ${script(rights)}
      return {failure,mutations,methods,publicCalls,unpackCommerce};
    })();
    ${script(connection)}
    ({acquire,read,session,logout,signInII,commerce,connectDevice})
  `,{
    window:win,location:{origin:'https://test.invalid',protocol:'https:'},
    __DESTINATION__:{origin:'https://test.invalid',registry:'registre',commerce:'commerce'},
    HttpAgent:{async create(){agents++;return {invalidateIdentity(){}}}},
    idlFactory:{},Actor:{createActor:()=>({info})},
    AuthClient,MemoryCredentialStorage:class {},MemoryStateStorage:class {},
    commerceActor:()=>({hello:async()=>{calls++;throw Error()},reserve:async()=>{calls++;throw Error()}})
  },{timeout:2000});
  return {...api,finish:()=>finish(),agents:()=>agents,calls:()=>calls,identity};
}
test('19 · deux visites simultanées partagent un agent et une session',async()=>{
  const b=bench();
  const [a,c]=await Promise.all([b.acquire(),b.acquire()]);
  assert.equal(a,c);assert.equal(b.agents(),1);
  await assert.rejects(b.commerce(a,'reserve'),{code:'unauthenticated'});
  await assert.rejects(b.commerce(a,'hello'),{code:'network',message:'Le service Commerce ne répond pas.'});
  assert.equal(b.calls(),1);
});
test('19 · la visite ne supplante pas une identification en cours',async()=>{
  const b=bench(), signing=b.signInII();
  await assert.rejects(b.acquire(),{code:'locked'});
  await assert.rejects(b.read('info'),{code:'locked'});
  b.finish();await signing;
  const s=await b.acquire();
  assert.equal(s.principal,'test');assert.equal(b.agents(),1);
  await assert.rejects(b.commerce(s,'reserve'),{code:'unknown'});
  assert.equal(b.calls(),1);
  b.logout();
  await assert.rejects(b.commerce(s,'reserve'),{code:'locked'});
  assert.equal(b.calls(),1);
});
test('19 · une ouverture tardive ne remplace pas la nouvelle session',async()=>{
  const b=bench(), old=b.acquire();
  const rejected=assert.rejects(old,{code:'locked'});
  const device=b.connectDevice(b.identity);
  await assert.rejects(b.acquire(),{code:'locked'});
  await Promise.all([device,rejected]);
  assert.equal((await b.acquire()).principal,'test');
});

test('19 · après verrouillage un visiteur repart avec un autre agent',async()=>{
  const b=bench();
  const old=b.acquire();
  b.logout();
  const fresh=b.acquire();
  await assert.rejects(old,{code:'locked'});
  assert.equal((await fresh).principal,'');
  assert.equal(b.agents(),2);
});

// Une barrière par réponse, sans attente chronométrée ni accès au réseau.
function delayed(){
  const entered=Promise.withResolvers(), reply=Promise.withResolvers();
  return {started:entered.promise,release:()=>reply.resolve(registryInfo()),
    fail:()=>reply.reject(Error('registre fictif indisponible')),
    info(){entered.resolve();return reply.promise}};
}
test('19 · après une ouverture partagée en échec une nouvelle visite est possible',async()=>{
  const first=delayed();
  let count=0;
  const b=bench(()=>++count===1?first.info():registryInfo());
  const a=b.acquire(), c=b.acquire();
  await first.started;
  first.fail();
  await Promise.all([assert.rejects(a,/registre fictif/),assert.rejects(c,/registre fictif/)]);
  assert.equal(b.agents(),1);
  assert.equal((await b.acquire()).principal,'');
  assert.equal(b.agents(),2);
});
test('19 · appareil refusé puis réouverture anonyme',async()=>{
  const first=delayed();
  let count=0;
  const b=bench(()=>++count===1?first.info():registryInfo());
  const device=b.connectDevice(b.identity);
  await first.started;
  await assert.rejects(b.acquire(),{code:'locked'});
  assert.equal(b.agents(),1);
  first.fail();
  await assert.rejects(device,/registre fictif/);
  assert.equal(b.session(),null);
  assert.equal((await b.acquire()).principal,'');
  assert.equal(b.agents(),2);
});
test('19 · appareil précédent terminé pendant une autre connexion',async()=>{
  const first=delayed(), second=delayed(), queue=[first,second];
  const b=bench(()=>queue.shift()?.info()??registryInfo());
  const a=b.connectDevice(b.identity);
  await first.started;
  const c=b.connectDevice(b.identity);
  await second.started;
  await assert.rejects(b.acquire(),{code:'locked'});
  first.release();
  await assert.rejects(a,{code:'locked'});
  await assert.rejects(b.acquire(),{code:'locked'});
  assert.equal(b.agents(),2);
  second.release();
  await c;
  const current=await b.acquire();
  assert.equal(current.identity,b.identity);
  assert.equal(current.ii,false);
});
