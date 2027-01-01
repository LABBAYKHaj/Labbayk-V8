'use strict';
// Après le build des services, depuis la racine du dépôt
// node frontend/commerce-local/tests/parcours-wasm.cjs
// Même transport et mêmes modules que le parcours navigateur, sans interface.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {setTimeout: wait} = require('node:timers/promises');
const {Principal} = require('@icp-sdk/core/principal');
const [owner, chief, other, client] = [1, 2, 3, 4].map(n =>
  Principal.selfAuthenticating(new Uint8Array(32).fill(n)).toText());
const visitor = Principal.anonymous().toText();
const proc = spawn(process.execPath, [require.resolve('./banc.cjs')], {stdio: ['pipe','pipe','inherit']});
const replies = createInterface({input: proc.stdout})[Symbol.asyncIterator]();
let count = 0;
async function send(request) {
  const message = JSON.stringify(request, (_, x) => typeof x === 'bigint' ? {$n: String(x)} : x);
  proc.stdin.write(message + '\n');
  const line = await replies.next();
  assert.ok(!line.done, 'Banc arrêté avant la réponse');
  const response = JSON.parse(line.value, (_, x) => typeof x?.$n === 'string' ? BigInt(x.$n) : x);
  assert.ok(Object.hasOwn(response, 'ok'), response.error);
  count++;
  return response.ok;
}
const registry = (principal, method, ...args) => send({service: 'registry', principal, method, args});
const commerce = (principal, method, ...args) => send({service: 'commerce', principal, method, args});
async function accept(principal, method, ...args) {
  const result = await commerce(principal, method, ...args);
  assert.ok(Object.hasOwn(result, 'ok'), method + ' refusé');
  return result.ok;
}
async function refuse(error, principal, method, ...args) {
  const result = await commerce(principal, method, ...args);
  const expected = error === 'invalid' ? {invalid: 'status'} : {[error]: null};
  assert.deepEqual(result, {err: expected}, method + ' devait être refusé avec ' + error);
}

async function parcours() {
  const ids = await send({init: true, owner, chief, other, client});
  const seller = {agency: ids.agency};
  const filter = {status: [], offer: []};
  const places = async () => (await accept(visitor, 'publicOffer', ids.offer)).options[0].available[0];
  assert.equal((await accept(owner, 'hello')).admin, true);
  const list = await accept(visitor, 'publicOffers', {seller: [], kind: [], rubric: [], city: []}, 0n, 30n);
  assert.equal(list.total, 1n);
  const offer = list.items[0];
  assert.equal(offer.id, ids.offer);
  assert.equal(await places(), 10n);
  assert.deepEqual((await accept(chief, 'hello')).account, [ids.chiefAccount]);
  assert.deepEqual((await registry(chief, 'myAccount')).ok.keys, [{$p: chief}]);
  const member = (await registry(chief, 'myMemberships'))[0];
  assert.equal(member.agency, ids.agency);
  assert.ok(member.permissions.some(p => 'readRequests' in p));
  assert.deepEqual((await accept(client, 'hello')).account, []);
  const account = (await registry(client, 'register')).ok;
  assert.equal(typeof account, 'bigint');
  assert.deepEqual((await accept(client, 'hello')).account, [account]);
  console.log('OK  Visite libre, agence, inscription 45B et même compte dans Commerce');

  const input = {
    offer: offer.id, offerVersion: offer.version, option: offer.options[0].id, beds: [],
    contact: '+23600000123', couples: 0, note: '', travelers: [{gender: {man: null}, name: 'Voyageur fictif'}]
  };
  const id = await accept(client, 'reserve', 'cle-locale', input);
  assert.equal(await accept(client, 'reserve', 'cle-locale', input), id);
  await refuse('conflict', client, 'reserve', 'cle-locale', {...input, note: 'autre'});
  const booked = await accept(client, 'myReservations', 0n, 50n);
  assert.equal(booked.total, 1n);
  const entry = booked.items[0];
  assert.equal(entry.id, id);
  assert.equal(entry.snapshot.totalXaf, 200000n);
  assert.equal(await places(), 10n);
  console.log('OK  Réservation, rejeu sans doublon, conflit et montant figé');

  assert.equal(await accept(client, 'declarePaid', id, 1n, ['TEST-1']), 2n);
  const picture = {$bytes: Buffer.from([0xff, 0xd8, 0xff, ...Array(1456).fill(1)]).toString('base64')};
  assert.equal(await accept(client, 'setProof', id, 2n, 'image/jpeg', picture), 3n);
  assert.deepEqual((await accept(chief, 'proof', id)).data, picture);
  await refuse('forbidden', owner, 'proof', id);
  await refuse('forbidden', other, 'proof', id);
  await refuse('forbidden', other, 'sellerReservations', seller, filter, 0n, 20n);
  await refuse('forbidden', other, 'markSold', id, 3n, 100000n);
  console.log('OK  Déclaration, preuve, refus au propriétaire sans réclamation et à une autre agence');

  assert.equal(await accept(chief, 'markSold', id, 3n, 100000n), 4n);
  assert.equal(await places(), 9n);
  const sale = await accept(visitor, 'verifyReservation', entry.code);
  assert.deepEqual(sale.status, {sold: null});
  assert.deepEqual(Object.keys(sale).sort(), ['code','offerTitle','sellerName','soldAt','status','travelers']);
  assert.equal(await accept(client, 'cancelReservation', id, 4n, 'Annulation fictive'), 5n);
  assert.equal(await places(), 10n);
  await refuse('invalid', client, 'cancelReservation', id, 5n, 'Reprise');
  assert.equal(await places(), 10n);
  console.log('OK  Vente, vérification publique, restitution unique des places');

  assert.equal(await accept(client, 'openClaim', id, 5n, 'Confidentiel'), 6n);
  assert.equal((await accept(owner, 'claimReservation', id)).claim[0].text, 'Confidentiel');
  assert.deepEqual((await accept(owner, 'proof', id)).data, picture);
  const visible = await accept(chief, 'sellerReservations', seller, filter, 0n, 20n);
  assert.equal(visible.items[0].claim[0].text, '');
  await refuse('invalid', client, 'removeProof', id, 6n);
  await refuse('invalid', client, 'setProof', id, 6n, 'image/jpeg', picture);
  // Isoler le gel dû à la réclamation seule, indépendamment de la vente.
  const pending = await accept(client, 'reserve', 'cle-sans-vente', input);
  assert.equal(await accept(client, 'setProof', pending, 1n, 'image/jpeg', picture), 2n);
  assert.equal(await accept(client, 'openClaim', pending, 2n, 'Dossier ouvert avant vente'), 3n);
  await refuse('invalid', client, 'removeProof', pending, 3n);
  await refuse('invalid', client, 'setProof', pending, 3n, 'image/jpeg', picture);
  console.log('OK  Texte de la réclamation privé et preuve figée');

  const version = (await registry(owner, 'agency', ids.agency)).ok.version;
  assert.ok((await registry(owner, 'suspendChief', ids.agency, version)).ok);
  const revoked = (await registry(chief, 'myMemberships'))[0];
  assert.equal(revoked.active, true);
  assert.deepEqual(revoked.permissions, []);
  await refuse('forbidden', chief, 'sellerReservations', seller, filter, 0n, 20n);
  await refuse('forbidden', chief, 'proof', id);
  console.log('OK  Droits retirés malgré une ligne de personnel encore active');

  assert.equal((await registry(owner, 'setSetting', 'public.browse', 0n)).ok, 0n);
  // Relecture du registre toutes les 20 s par Commerce. L'adaptateur réveille
  // la minuterie à la prochaine requête, sans fabriquer de réponse.
  await wait(21000);
  await refuse('browseClosed', visitor, 'publicOffer', ids.offer);
  assert.equal((await accept(owner, 'status')).registryFresh, true);
  console.log('OK  Visite fermée après relecture du registre par Commerce');
  console.log(count, 'échanges sur les deux Wasm dans V8, hors réseau. PocketIC reste à vérifier.');
}

parcours().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => proc.stdin.end());
