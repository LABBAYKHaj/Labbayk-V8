'use strict';
// Entrée/sortie standard réservée à la répétition navigateur. Aucun serveur.
// Les appels passent par R4 recompilé et Commerce lot 2 gelé et leurs interfaces Candid.
// V8 simule l'API IC, les identités de test et l'horloge, sans filtre d'entrée
// de la réplique, consensus, signature ni essai de coût. Rejouer sur PocketIC.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {createInterface} = require('node:readline');
const {Principal} = require('@icp-sdk/core/principal');
const {IDL} = require('@icp-sdk/core/candid');
const {PocketIc: Local} = require('../../inscription/wasm-local.cjs');

globalThis.fetch = () => { throw Error('Réseau interdit'); };
const root = path.resolve(__dirname, '../../..');
const hashes = require('../../../backend/EMPREINTES.json');
function load(dir, name, contract, interfaceHash) {
  const base = 'backend/' + dir + '/build/' + name;
  const file = path.join(root, base);
  const wasm = fs.readFileSync(file + '.wasm');
  const digest = data => createHash('sha256').update(data).digest('hex');
  assert.equal(digest(wasm), hashes[base + '.wasm'], base + '.wasm');
  assert.equal(digest(fs.readFileSync(file + '.did')), hashes[contract], contract);
  assert.equal(digest(fs.readFileSync(file + '.idl.cjs')), interfaceHash, base + '.idl.cjs');
  const {idlFactory} = require(file + '.idl.cjs');
  return {wasm, idlFactory, methods: new Map(idlFactory({IDL})._fields)};
}
const registry = load('essai-1c/Entreprise', 'Entreprise', 'contrat/Entreprise.did',
  '543b06beac22e05a39e0e9fca8ee2886f4d8d50215c68f8fa50f6393db8899fb');
const lot2 = require('../lot2.cjs')();
const {idlFactory} = require('../../reference/Commerce-lot2.idl.cjs');
const commerce = {wasm: lot2, idlFactory, methods: new Map(idlFactory({IDL})._fields)};
assert.equal(commerce.methods.size, 46);
const sim = Local.create();
const principal = text => Principal.fromText(text);
const bytes = value => Buffer.from(value.toUint8Array());
const oneKey = x => x && typeof x === 'object' && Object.keys(x).length === 1;
function parse(k, x) {
  if (oneKey(x)) {
    if (typeof x.$n === 'string') return BigInt(x.$n);
    if (typeof x.$p === 'string') return principal(x.$p);
    if (typeof x.$bytes === 'string') return Uint8Array.from(Buffer.from(x.$bytes, 'base64'));
  }
  return x;
}
function encode(k, v) {
  const x = this[k];
  if (typeof x === 'bigint') return {$n: String(x)};
  if (x instanceof Uint8Array) return {$bytes: Buffer.from(x).toString('base64')};
  if (x instanceof Principal) return {$p: x.toText()};
  return v;
}
function ok(result) {
  if (!Object.hasOwn(result, 'ok')) throw Error('Préparation refusée ' + JSON.stringify(result, encode));
  return result.ok;
}
function actor(service, who) {
  const instance = sim.createActor(service);
  instance.setPrincipal(who);
  return instance;
}

// Le banc de la tranche 1 ne déclenche pas les minuteries. Sur le seul
// adaptateur JS, confier l'export système à la même file de rappels que les
// appels Candid. L'événement système ne renvoie pas de réponse à un client.
async function timer() {
  const target = sim.service(commerce.canisterId);
  const original = target.e;
  target.e = {...original, 'canister_update __timer': () => {
    original.canister_global_timer();
    target.ctx.replied = true;
  }};
  try {
    await sim.invoke(target, '__timer', bytes(commerce.canisterId), Buffer.alloc(0));
  } finally {
    target.e = original;
  }
}

async function init(req) {
  const people = [req.owner, req.chief, req.other, req.client].map(principal);
  assert.equal(new Set(people.map(x => x.toText())).size, 4);
  assert.ok(!people.some(x => x.isAnonymous()));
  const [owner, chief, other] = people;
  sim.setTime(Date.now());
  for (const service of [registry, commerce]) {
    service.canisterId = sim.createCanister({sender: owner});
    const arg = IDL.encode([IDL.Principal], [service === registry ? owner : registry.canisterId]);
    sim.installCode({sender: owner, canisterId: service.canisterId, wasm: service.wasm, arg});
  }
  const admin = actor(registry, owner);
  ok(await admin.setService(commerce.canisterId, true));
  // 45B démarre avec les inscriptions fermées. Seul le registre en mémoire
  // est ouvert. Le pèlerin restera sans compte jusqu'à l'inscription dans le portail.
  ok(await admin.setSetting('signup.free', 1n));
  const policy = ok(await admin.publishPolicy('Charte de test', 'exemple-local'));
  async function agencyFor(who, key) {
    const person = actor(registry, who);
    const account = ok(await person.register());
    ok(await person.setRecovery(Principal.selfAuthenticating(Buffer.from('secours-local-' + key))));
    const agency = ok(await admin.registerAgency({
      name: 'Agence Essai ' + key, key, reference: 'TEST-' + key, country: 'CF', city: 'Bangui',
      validUntil: BigInt(sim.getTime() + 200 * 86400000) * 1000000n
    }));
    ok(await admin.activate(agency, ok(await admin.agency(agency)).version));
    ok(await person.acceptChief(ok(await admin.proposeChief(agency, account, 'chef-' + key))));
    ok(await person.acceptPolicy(agency, policy));
    return {account, agency};
  }
  const a = await agencyFor(chief, 'Alpha');
  const b = await agencyFor(other, 'Beta');
  const sales = actor(commerce, chief);
  const seller = {agency: a.agency};
  ok(await actor(commerce, owner).setHajjApproved(a.agency, 0n, true));
  ok(await sales.setPaymentInfo(seller, 0n, 'Paiement fictif au guichet'));
  const hotel = ok(await sales.createHotel(seller, 'hotel-1', {
    name: 'Hôtel Essai', city: {makkah: null}, gps: [], declaredDistanceM: [500n], about: 'Hôtel fictif'
  }));
  const offer = ok(await sales.createOffer(seller, 'offre-1', {
    kind: {omra: null}, rubric: {lodging: null}, tier: [], title: 'Séjour Essai',
    about: 'Séjour fictif', departure: [20270301], return: [20270315], depositXaf: [100000n],
    options: [{id: [], optionLabel: 'La Mecque', hotels: [hotel], bedsMax: [],
      prices: [{beds: [], priceXaf: 200000n, breakdown: []}]}]
  }));
  ok(await sales.setPlaces(offer, hotel, 1n, 10n));
  ok(await sales.publishOffer(offer, 1n));
  sim.advanceTime(1);
  await timer();
  assert.equal(ok(await actor(commerce, Principal.anonymous()).publicOffer(offer)).id, offer);
  return {
    registry: registry.canisterId.toText(), commerce: commerce.canisterId.toText(),
    agency: a.agency, otherAgency: b.agency, offer, hotel, chiefAccount: a.account, otherAccount: b.account
  };
}

let ready = false;
async function handle(request) {
  if (request.init === true) {
    assert.ok(!ready, 'Relancez le processus pour un nouveau jeu de données');
    const ids = await init(request);
    ready = true;
    return ids;
  }
  assert.ok(ready, 'Initialisation requise');
  const {service, method, args} = request;
  const api = service === 'registry' ? registry : service === 'commerce' ? commerce : null;
  assert.ok(api?.methods.has(method) && Array.isArray(args), 'Appel inconnu');
  sim.setTime(Math.max(sim.getTime() + 1, Date.now()));
  await timer();
  return actor(api, principal(request.principal))[method](...args);
}
(async () => {
  try {
    for await (const line of createInterface({input: process.stdin})) {
      try {
        const ok = await handle(JSON.parse(line, parse));
        console.log(JSON.stringify({ok,serviceTime:BigInt(sim.getTime())*1000000n}, encode));
      } catch (error) {
        console.log(JSON.stringify({error: error.message}));
      }
    }
  } finally { sim.tearDown(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
