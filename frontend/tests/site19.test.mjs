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
