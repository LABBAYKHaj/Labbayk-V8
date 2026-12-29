'use strict';
// LABBAYK V8 — Candidat de correctif sur le contrat v3.2.
// Usage local : node 3-essais/invariants-codes.cjs
// Variante prévue uniquement pour un banc PocketIC local préinstallé : --pocketic.
// Les trois ordonnancements simultanés utilisent le simulateur Node exclusivement.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {Principal} = require('@icp-sdk/core/principal');
const {IDL} = require('@icp-sdk/core/candid');
const {idlFactory} = require('../backend/Entreprise/build/Entreprise.idl.cjs');
const pocket = process.argv.includes('--pocketic');
const {PocketIc, PocketIcServer} = pocket ? require('@dfinity/pic') : require('./wasm-local.cjs');
const wasm = path.join(__dirname, '../backend/Entreprise/build/Entreprise.wasm');
const P = n => Principal.selfAuthenticating(new Uint8Array(32).fill(n));
const owner = P(1), admin = P(2);
const t0 = Date.parse('2027-01-01T00:00:00Z');
const validUntil = BigInt(t0 + 400 * 86400000) * 1000000n;
let runs = 0;
function pass(name) {
  console.log('OK', ++runs, name);
}
function ok(r) {
  if (!r || !('ok' in r)) throw Error('Réponse inattendue ' + Object.keys(r?.err || {})[0]);
  return r.ok;
}
function error(r, expected) {
  assert.equal(r && r.err && Object.keys(r.err)[0], expected);
}
async function run() {
  console.log(pocket ? 'PocketIC local' : 'Node / Wasm local, raw_rand simulé');
  console.log('Wasm SHA-256', createHash('sha256').update(fs.readFileSync(wasm)).digest('hex'));
  const server = await PocketIcServer.start();
  let pic;
  try {
    pic = await PocketIc.create(server.getUrl());
    await pic.setTime(t0);
    await pic.tick();
    async function make() {
      const id = await pic.createCanister({sender:owner, controllers:[owner], cycles:900_000_000_000_000n});
      await pic.installCode({sender:owner, canisterId:id, wasm, arg:IDL.encode([IDL.Principal], [admin])});
      return n => {
        const actor = pic.createActor({canisterId:id, idlFactory});
        actor.setPrincipal(P(n));
        return actor;
      };
    }
    const actor = await make(), platform = actor(2), first = actor(10), second = actor(12);
    async function complete(who, recovery) {
      const id = ok(await who.register());
      ok(await who.setRecovery(P(recovery)));
      return id;
    }
    const chief = await complete(first, 11), successor = await complete(second, 13);
    const a = ok(await platform.registerAgency({
      name:'Agence fictive Alpha', country:'CM', city:'Douala', reference:'REF-A', key:'cle-A', validUntil
    }));
    const version = async () => ok(await platform.agency(a)).version;
    ok(await platform.activate(a, await version()));
    ok(await first.acceptChief(ok(await platform.proposeChief(a, chief, 'direction-A'))));
    const role = {sales:null};
    const invite = async (head=first) => ok(await head.inviteMember(a, role)).code;
    const member = actor(20), memberId = ok(await member.redeem(await invite()));
    const relink = async (head=first) => ok(await head.issueRelink(a, memberId)).code;
    const device = async who => ok(await who.issueDeviceCode()).code;
    async function refused(code, reason) {
      const unused = actor(90);
      error(await unused.redeem(code), 'notFound');
      error(await unused.myAccount(), 'notFound');
      pass(reason);
    }

    // Une réactivation de rôle ne doit pas réactiver un ancien code.
    const beforeOff = await relink(), unaffected = await invite();
    let mv = ok(await first.revokeMember(a, memberId, 1n));
    error(await first.issueRelink(a, memberId), 'conflict');
    pass('Membre inactif, nouveau rattachement refusé');
    const otherId = ok(await actor(21).redeem(unaffected));
    assert.notEqual(memberId, otherId);
    pass('Le retrait individuel préserve une invitation indépendante');
    const tables = ['Accounts','Agencies','Members','Nominations','Policies','Events','Sponsors'];
    const meta = ok(await platform.exportMeta());
    const dump = {};
    for (const table of tables) {
      const page = ok(await platform['export'+table](0n, 100n));
      assert.equal(page.total, BigInt(page.items.length));
      dump[table] = page.items;
    }
    async function restore(members) {
      const copy = await make();
      const destination = copy(2);
      ok(await destination.restoreBegin(meta.schema));
      for (const table of tables) {
        ok(await destination['restore'+table](table === 'Members' ? members : dump[table]));
      }
      return {copy, result:await destination.restoreFinish(meta)};
    }
    const good = await restore(dump.Members);
    assert.equal(ok(good.result), true);
    assert.equal(ok(await good.copy(20).myAccount()).id, memberId);
    error(await good.copy(10).issueRelink(a, memberId), 'conflict');
    pass('Reprise admise avec membre parrainé inactif, sans rétablir ses droits');
    const orphan = await restore(dump.Members.filter(row => row.account !== memberId));
    assert.equal(orphan.result.err?.invalid, 'sponsorMember');
    error(await orphan.copy(20).myAccount(), 'unavailable');
    pass('Reprise refusée sans ligne du membre parrainé, instance toujours fermée');
    mv = ok(await first.restoreMember(a, memberId, mv));
    await refused(beforeOff, 'Rattachement caduc après retrait puis rétablissement du membre');

    const inv = await invite(), link = await relink();
    ok(await platform.suspendChief(a, await version()));
    error(await first.issueRelink(a, memberId), 'forbidden');
    ok(await platform.liftChiefSuspension(a, await version()));
    await refused(inv, 'Invitation caduque après suspension personnelle puis retour du chef');
    await refused(link, 'Rattachement caduc après suspension personnelle puis retour du chef');

    const onHold = await invite(), beforeRestrict = await relink();
    ok(await platform.setHold(a, true, await version()));
    error(await first.inviteMember(a, role), 'suspended');
    error(await actor(25).redeem(onHold), 'suspended');
    pass('Suspension simple de l’agence, invitation bloquée');
    mv = ok(await first.restrictMember(a, memberId, mv));
    ok(await platform.setHold(a, false, await version()));
    mv = ok(await first.restoreMember(a, memberId, mv));
    await refused(beforeRestrict, 'Rattachement caduc après restriction puis rétablissement');
    ok(await actor(25).redeem(onHold));
    pass('L’invitation redevient utilisable après une simple suspension d’agence');
    const mobileCode = await device(member);
    ok(await platform.setHold(a, true, await version()));
    const newPhone = actor(22);
    assert.equal(ok(await newPhone.redeem(await relink())), memberId);
    error(await member.myAccount(), 'notFound');
    pass('Rattachement maintenu sous suspension simple, ancien téléphone écarté');
    await refused(mobileCode, 'Code de second appareil caduc après rattachement');
    ok(await platform.setHold(a, false, await version()));

    if (!pocket) {
      // Le moteur local exécute l’écriture entre la demande d’aléa et son rappel.
      const inFlight = newPhone.issueDeviceCode();
      ok(await newPhone.addKey(P(23)));
      error(await inFlight, 'stale');
      pass('Appareil en cours d’émission, version du compte modifiée pendant l’attente');
      const pending = first.inviteMember(a, role);
      ok(await first.setRecovery(P(14)));
      error(await pending, 'stale');
      pass('Invitation en cours d’émission, version du chef modifiée pendant l’attente');
      const pendingLink = first.issueRelink(a, memberId);
      ok(await newPhone.removeKey(P(23)));
      error(await pendingLink, 'stale');
      pass('Rattachement en cours d’émission, version du destinataire modifiée pendant l’attente');
    }

    const oldInvite = await invite(), oldLink = await relink();
    ok(await second.acceptChief(ok(await platform.proposeChief(a, successor, 'direction-B'))));
    await refused(oldInvite, 'Invitation de l’ancienne direction caduque après succession');
    await refused(oldLink, 'Rattachement de l’ancienne direction caduc après succession');
    const closing = await relink(second), closingInvite = await invite(second);
    ok(await platform.closeAgency(a, await version()));
    await refused(closing, 'Rattachement caduc après clôture de l’agence');
    await refused(closingInvite, 'Invitation caduque après clôture de l’agence');

    const person = actor(40), id = ok(await person.register());
    ok(await person.addKey(P(41)));
    const remove = await device(actor(41));
    ok(await person.removeKey(P(41)));
    await refused(remove, 'Code d’appareil caduc après retrait de clé');
    const addRecovery = await device(person);
    ok(await person.setRecovery(P(42)));
    await refused(addRecovery, 'Code d’appareil caduc après ajout d’un secours');
    const removeRecovery = await device(person);
    ok(await person.removeRecovery(P(42)));
    await refused(removeRecovery, 'Code d’appareil caduc après retrait d’un secours');
    ok(await person.setRecovery(P(42)));
    const recover = await device(person);
    assert.equal(ok(await actor(42).recover(P(43))), id);
    error(await person.myAccount(), 'notFound');
    await refused(recover, 'Code d’appareil caduc après récupération');
    assert.equal(ok(await actor(44).redeem(await device(actor(43)))), id);
    pass('Un nouveau code reste utilisable depuis le compte récupéré');
    console.log(runs, 'contrôles réussis, données intégralement fictives.');
  } finally {
    if (pic) await pic.tearDown();
    await server.stop();
  }
}
run().catch(e => {console.error(e); process.exitCode=1;});
