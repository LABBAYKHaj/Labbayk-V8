import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Actor,Cbor,Expiry} from '@icp-sdk/core/agent';
import {Ed25519KeyIdentity} from '@icp-sdk/core/identity';
import {actors} from '../transport.js';

const config={
  gateway:'http://127.0.0.1:4980',origin:'http://127.0.0.1:4381',
  registry:'rrkah-fqaaa-aaaaa-aaaaq-cai',commerce:'r7inp-6aaaa-aaaaa-aaabq-cai'
};

test('Passerelle locale, limites des enveloppes signées aux bords de minute et perte de réponse',async t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'location');
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,'location',old);
    else delete globalThis.location;
  });
  globalThis.location={origin:config.origin};
  const minute=Date.UTC(2027,0,1);
  let phone=minute;
  t.mock.method(Date,'now',()=>phone);
  const paths=[],sent=[];
  // Le vrai SDK signe et encode. Aucune requête ne sort du processus.
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    paths.push(String(url));
    if(String(url)===config.gateway+'/api/v2/status')
      return new Response(Cbor.encode({root_key:new Uint8Array(96)}));
    sent.push(Cbor.decode(init.body));
    throw Error('Réponse perdue sur le banc.');
  });
  const api=await actors(config,Ed25519KeyIdentity.generate());
  t.after(()=>api.close());
  const agent=Actor.agentOf(api.commerce);
  assert.equal(agent,Actor.agentOf(api.registry));
  assert.equal(agent.config.verifyQuerySignatures,true);
  assert.equal(agent.config.retryTimes,0);
  assert.equal(paths.length,1);

  for(const skew of [-40,0,20,31,40,60,90]){
    for(const ms of [0,1,29999,30000,59998,59999]){
      phone=minute+ms;
      const service=phone-skew*1000;
      const start=sent.length;
      await assert.rejects(api.commerce.hello(),/Réponse perdue/);
      await assert.rejects(api.registry.info(),/Réponse perdue/);
      // La recherche des clés de nœuds se fait en parallèle de la requête.
      await new Promise(resolve=>setImmediate(resolve));
      const batch=sent.slice(start);
      assert.deepEqual(batch.map(e=>e.content.request_type).sort(),['call','query','read_state']);
      for(const {content,sender_sig} of batch){
        assert.ok(sender_sig.length>0);
        const left=Number(content.ingress_expiry/1000000n)-service;
        assert.equal(left,180000+skew*1000-ms);
        assert.ok(left>80000 && left<=270000);
      }
      if(skew===90)
        assert.ok(Number(Expiry.fromDeltaInMilliseconds(300000).toBigInt()/1000000n)-service>300000);
    }
  }
  const allowed=new Set([config.gateway+'/api/v2/status',
    config.gateway+'/api/v4/canister/'+config.commerce+'/call',
    ...['query','read_state'].map(p=>config.gateway+'/api/v3/canister/'+config.registry+'/'+p)]);
  assert.ok(paths.every(path=>allowed.has(path)));
});
