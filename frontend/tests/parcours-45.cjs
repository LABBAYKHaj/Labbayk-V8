'use strict';
// Liaison par entrée/sortie standard uniquement, jamais incorporée à l'interface livrée.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), read=p=>fs.readFileSync(path.join(root,p));
const hash=(b,fmt='hex')=>require('node:crypto').createHash('sha256').update(b).digest(fmt);
globalThis.fetch=()=>{throw Error('Réseau interdit')};
const {Principal}=require('@icp-sdk/core/principal');
const {IDL}=require('@icp-sdk/core/candid');
const {idlFactory}=require('../reference/Entreprise.idl.cjs');
const api=new Map(idlFactory({IDL})._fields);
const client=new Map(require('../src/registry.cjs').idlFactory({IDL})._fields);
const origin='https://parcours.invalid';
if(process.argv.includes('--html')){
  const main=read('dist/index.html').toString();
  assert.ok(main.includes("connect-src 'none'"));
  // Une identité fictive par fenêtre. Seuls le transport et Internet Identity sont simulés.
  const code=`
    import {Actor,HttpAgent} from '@icp-sdk/core/agent';
    import {AuthClient} from '@icp-sdk/auth/client';
    import {Principal} from '@icp-sdk/core/principal';
    import {IDL} from '@icp-sdk/core/candid';
    const me=Principal.selfAuthenticating(new Uint8Array(32).fill(window.testPerson));
    AuthClient.prototype.signIn=async()=>({getPrincipal:()=>me});
    AuthClient.prototype.getPrincipal=()=>me;
    AuthClient.prototype.signOut=async()=>{};
    AuthClient.prototype.isAuthenticated=()=>true;
    HttpAgent.create=async opt=>({identity:opt.identity,invalidateIdentity(){}});
    Actor.createActor=(idl,{agent})=>{
      const methods=new Map(idl({IDL})._fields);
      return new Proxy({}, {get:(_,method)=>async(...args)=>{
        const f=methods.get(method);
        const arg=Array.from(IDL.encode(f.argTypes,args));
        const result=await window.testCall({signed:!!agent.identity,method,arg});
        return IDL.decode(f.retTypes,Uint8Array.from(result))[0]
      }});
    };
    require('./src/app.js');`;
  const bundle=require('esbuild').buildSync({stdin:{contents:code,resolveDir:root},define:{__DESTINATION__:JSON.stringify({origin,registry:'fictif'})},bundle:true,write:false,target:'es2022',platform:'browser'}).outputFiles[0].text;
  process.stdout.write(main.split('<script>')[0].replace(/script-src [^;]+;/,"script-src 'sha256-"+hash(bundle,'base64')+"';")+'<script>'+bundle+'</script></body></html>');
}else{
  const wasm=read('inscription/Entreprise-45B.wasm');
  assert.equal(hash(wasm),'c6eb6e4acf4abb5fe83086b90cf2b078d9663873138aa4f58f9f5470886f92f9');
  const sim=require('../inscription/wasm-local.cjs').PocketIc.create();
  const P=n=>n?Principal.selfAuthenticating(new Uint8Array(32).fill(n)):Principal.anonymous();
  const sender=P(1),id=sim.createCanister({sender});
  sim.installCode({canisterId:id,sender,wasm,arg:IDL.encode([IDL.Principal],[P(2)])});
  const actor=sim.createActor({canisterId:id,idlFactory});
  const writes=[];
  async function handle(req){
    if(req.inspect){
      actor.setPrincipal(P(2));
      const records=(await actor.exportAccounts(0n,10n)).ok;
      const events=(await actor.exportEvents(0n,20n)).ok.items;
      return {writes, count:Number(records.total),chief:records.items[0]?.keys[0].toText()===P(3).toText(),
        events:events.map(x=>x.action),open:Number((await actor.settings()).find(x=>x.key==='signup.free').value)};
    }
    const {n,method,arg}=req;
    assert.ok([0,2,3,4].includes(n)&&client.has(method));
    const fn=api.get(method);
    const args=IDL.decode(fn.argTypes,Uint8Array.from(arg));
    actor.setPrincipal(P(n));
    if(!fn.annotations.includes('query'))writes.push([n,method,method==='setSetting'?Number(args[1]):null]);
    const res=await actor[method](...args);
    return Array.from(IDL.encode(fn.retTypes,[res]));
  }
  (async()=>{
    for await(const line of require('node:readline').createInterface({input:process.stdin})){
      const data=await handle(JSON.parse(line));
      console.log(JSON.stringify(data));
    }
    sim.tearDown();
  })().catch(e=>{console.error(e);process.exitCode=1;process.stdin.destroy()});
}
