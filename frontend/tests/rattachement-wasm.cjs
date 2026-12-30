'use strict';
// Registre installé en mémoire dans V8. Seul le transport est remplacé dans l'interface.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {createHash} = require('node:crypto');
const {IDL} = require('@icp-sdk/core/candid');
const {Principal} = require('@icp-sdk/core/principal');
const {idlFactory} = require('../reference/Entreprise.idl.cjs');
const client = new Map(require('../src/registry.cjs').idlFactory({IDL})._fields);
const root = resolve(__dirname, '..');
const read = path => readFileSync(resolve(root, path));
const hash = (data, format='hex') => createHash('sha256').update(data).digest(format);
globalThis.fetch = () => { throw Error('Réseau interdit'); };

function html() {
  const page = read('dist/index.html').toString();
  assert.ok(page.includes("connect-src 'none'"));
  const contents = `
    import {Actor,HttpAgent} from '@icp-sdk/core/agent';
    import {IDL} from '@icp-sdk/core/candid';
    HttpAgent.create = async opt => ({identity:opt.identity, invalidateIdentity(){}});
    Actor.createActor = (idl,{agent}) => {
      const methods = new Map(idl({IDL})._fields);
      return new Proxy({}, {get:(_, method) => async (...args) => {
        const f = methods.get(method), identity = agent.identity;
        const bytes = IDL.encode(f.argTypes, args);
        if (identity) await identity.sign(bytes);
        const principal = identity?.getPrincipal().toText();
        const out = await window.testCall({principal,method,arg:Array.from(bytes)});
        return IDL.decode(f.retTypes, Uint8Array.from(out))[0];
      }});
    };
    require('./src/app.js');`;
  const bundle = require('esbuild').buildSync({
    stdin:{contents,resolveDir:root}, define:{__DESTINATION__:JSON.stringify({
      origin:'https://rattachement.invalid',registry:'fictif'
    })}, bundle:true,write:false,target:'es2022',platform:'browser'
  }).outputFiles[0].text;
  process.stdout.write(page.split('<script>')[0].replace(/script-src [^;]+;/,
    "script-src 'sha256-"+hash(bundle,'base64')+"';")+'<script>'+bundle+'</script></body></html>');
}

async function run() {
  const wasm = read('inscription/Entreprise-45B.wasm');
  assert.equal(hash(wasm),'c6eb6e4acf4abb5fe83086b90cf2b078d9663873138aa4f58f9f5470886f92f9');
  const lab = require('../inscription/wasm-local.cjs').PocketIc.create();
  const P = n => Principal.selfAuthenticating(new Uint8Array(32).fill(n));
  const sender = P(1), canisterId = lab.createCanister({sender});
  lab.installCode({sender, canisterId, wasm, arg:IDL.encode([IDL.Principal],[P(2)])});
  const actor = lab.createActor({canisterId,idlFactory});
  const ok = async (who, method, ...args) => {
    actor.setPrincipal(who);
    const value = await actor[method](...args);
    assert.ok('ok' in value, method);
    return value.ok;
  };
  const owner = P(2), chief = P(3), second = P(4);
  await ok(owner,'setSetting','signup.free',1n);
  const head = await ok(chief,'register');
  await ok(owner,'setSetting','signup.free',0n);
  const agency = await ok(owner,'registerAgency',{
    name:'Agence Essai', city:'Bangui', country:'CF', reference:'R16',
    key:'ag16', validUntil:BigInt(lab.getTime()+31536000000)*1000000n
  });
  await ok(owner,'activate',agency,1n);
  const nomination = await ok(owner,'proposeChief',agency,head,'n16');
  await ok(chief,'setRecovery',P(9));
  await ok(chief,'acceptChief',nomination);
  const keys = [];
  async function handle({step,principal,method,arg}) {
    if (step === 'invite') return (await ok(chief,'inviteMember',agency,{sales:null})).code;
    if (step === 'relink') {
      assert.equal(keys.length,1);
      const device = await ok(keys[0],'issueDeviceCode');
      assert.equal(await ok(second,'redeem',device.code),2n);
      assert.equal((await ok(keys[0],'myAccount')).keys.length,2);
      return (await ok(chief,'issueRelink',agency,2n)).code;
    }
    if (step === 'verify') {
      assert.equal(keys.length,2);
      for (const old of [keys[0],second]) {
        actor.setPrincipal(old);
        assert.deepEqual(await actor.myAccount(),{err:{notFound:null}});
        assert.deepEqual(await actor.myMemberships(),[]);
      }
      const account = await ok(keys[1],'myAccount');
      assert.equal(account.id,2n);
      assert.deepEqual(account.keys.map(k=>k.toText()),[keys[1].toText()]);
      const [member] = await actor.myMemberships();
      assert.ok(member.active && member.agency === agency && 'sales' in member.role);
      const events = (await ok(owner,'exportEvents',0n,100n)).items;
      assert.equal(events.filter(e=>e.action==='code.relinkUsed').length,1);
      return true;
    }
    const f = client.get(method);
    assert.ok(f);
    const who = principal ? Principal.fromText(principal) : Principal.anonymous();
    actor.setPrincipal(who);
    if (method === 'redeem') keys.push(who);
    const result = await actor[method](...IDL.decode(f.argTypes, Uint8Array.from(arg)));
    return Array.from(IDL.encode(f.retTypes, [result]));
  }
  try {
    for await (const line of require('node:readline').createInterface({input:process.stdin}))
      console.log(JSON.stringify(await handle(JSON.parse(line))));
  } finally { lab.tearDown(); }
}
if (process.argv.includes('--html')) html();
else run().catch(e=>{console.error(e); process.exitCode=1; process.stdin.destroy();});
