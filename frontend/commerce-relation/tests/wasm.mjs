// Deux modules locaux exécutés par V8. Identités fictives et horloge isolée.
// Aucune passerelle, aucune clé réelle, aucun service extérieur.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {parcours, screen} from './parcours.mjs';
import {publics} from '../avis.js';
import {agrement} from '../agrement.js';
import {reclamations} from '../reclamations.js';

const require = createRequire(import.meta.url);
const {IDL} = require('@icp-sdk/core/candid');
const {Principal} = require('@icp-sdk/core/principal');
const {PocketIc: Local} = require('../../inscription/wasm-local.cjs');
const root = new URL('../../../', import.meta.url);
const hashes = JSON.parse(readFileSync(new URL('backend/EMPREINTES.json', root)));
const fixture = label => Principal.selfAuthenticating(Buffer.from('relation-lab-' + label));
const ok = result => {
  assert.ok(Object.hasOwn(result, 'ok'), 'Préparation refusée : ' + Object.keys(result.err ?? {}).join());
  return result.ok;
};

function moduleLocal(name, contract) {
  const prefix = 'backend/' + name + '/build/' + name;
  const read = ext => {
    const file = prefix + ext;
    const bytes = readFileSync(new URL(file, root));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), hashes[file], file);
    return bytes;
  };
  assert.deepEqual(read('.did'), readFileSync(new URL('contrat/' + contract + '.did', root)));
  return {wasm:read('.wasm'), idlFactory:require(fileURLToPath(new URL(prefix + '.idl.cjs', root))).idlFactory};
}

// Le banc en mémoire n'ordonnance pas les minuteries. Comme dans le suivi
// 3a, passer par sa file pour les rappels au registre et la réserve de reçus.
async function refresh(sim, service) {
  sim.advanceTime(21000);
  const target = sim.service(service.canisterId);
  const exports = target.e;
  target.e = {...exports, 'canister_update __timer':() => {
    exports.canister_global_timer();
    target.ctx.replied = true;
  }};
  try {
    await sim.invoke(target, '__timer', Buffer.from(service.canisterId.toUint8Array()), Buffer.alloc(0));
  } finally {
    target.e = exports;
  }
}

export async function avecVente(run) {
  const sim = Local.create();
  const now = Date.UTC(2027,0,2,12);
  const sender = fixture('initialisation');
  function setup(module, initial) {
    const canisterId = sim.createCanister({sender});
    const arg = IDL.encode([IDL.Principal], [initial]);
    sim.installCode({sender, canisterId, wasm:module.wasm, arg});
    return {canisterId, idlFactory:module.idlFactory};
  }
  function actor(service, role) {
    const a = sim.createActor(service);
    a.setPrincipal(role === 'public' ? Principal.anonymous() : fixture(role));
    return a;
  }
  try {
    sim.setTime(now);
    const registry = setup(moduleLocal('Entreprise','Entreprise'), fixture('admin'));
    const commerce = setup(moduleLocal('Commerce','Commerce-lot3b'), registry.canisterId);
    const admin = actor(registry,'admin'), chief = actor(registry,'seller');
    ok(await admin.setService(commerce.canisterId, true));
    const account = async role => {
      const a = actor(registry,role);
      const id = ok(await a.register());
      ok(await a.setRecovery(fixture('secours-' + role)));
      return id;
    };
    const chef = await account('seller');
    const agency = ok(await admin.registerAgency({
      name:'Agence Alpha', key:'Alpha', reference:'TEST-A', country:'CF', city:'Bangui',
      validUntil:BigInt(now + 200*86400000)*1000000n
    }));
    ok(await admin.activate(agency, ok(await admin.agency(agency)).version));
    ok(await chief.acceptChief(ok(await admin.proposeChief(agency, chef, 'chef-alpha'))));
    const actors = {};
    for (const role of ['commercial','files','accounting','logistics','readOnly']) {
      const key = role === 'commercial' ? 'sales' : role;
      ok(await chief.setMember(agency, await account(role), {[key]:null}, 0n));
      actors[role] = actor(commerce, role);
    }
    const policy = ok(await admin.publishPolicy('Charte fictive', 'exemple-local'));
    ok(await chief.acceptPolicy(agency, policy));
    await account('pilgrim');
    for (const role of ['pilgrim','seller','admin','public']) actors[role] = actor(commerce, role);
    await refresh(sim, commerce);
    const seller = {agency}, shop = actors.seller;
    ok(await shop.setPaymentInfo(seller, 0n, 'Paiement fictif au guichet'));
    const hotel = ok(await shop.createHotel(seller, 'hotel-1', {
      name:'Hôtel Essai', city:{makkah:null}, gps:[], declaredDistanceM:[500n], about:'Hôtel fictif'
    }));
    const offer = ok(await shop.createOffer(seller, 'offre-1', {
      kind:{omra:null}, rubric:{lodging:null}, tier:[], title:'Séjour Essai', about:'Séjour fictif',
      departure:[20270301], return:[20270315], depositXaf:[],
      options:[{id:[], optionLabel:'La Mecque', hotels:[hotel], bedsMax:[],
        prices:[{beds:[2], priceXaf:200000n, breakdown:[]}]}]
    }));
    ok(await shop.setPlaces(offer, hotel, 1n, 10n));
    ok(await shop.publishOffer(offer, 1n));
    ok(await admin.setSetting('public.browse', 1n));
    await refresh(sim, commerce);
    const fiche = ok(await actors.public.publicOffer(offer));
    const reservation = ok(await actors.pilgrim.reserve('vente-locale', {
      offer, offerVersion:fiche.version, option:fiche.options[0].id, beds:[2], couples:1,
      contact:'Contact fictif', note:'', travelers:[
        {gender:{man:null}, name:'Voyageur 1'}, {gender:{woman:null}, name:'Voyageuse 2'}]
    }));
    ok(await shop.markSold(reservation, 1n, 100000n));
    const context = {agency, offer, reservation, seller, today:20270102};
    await run(actors, context, async () => {
      ok(await admin.setSetting('public.browse', 0n));
      await refresh(sim, commerce);
    });
  } finally {
    sim.tearDown();
  }
}

export async function verifier() {
  await avecVente(async (actors, context, fermerVisite) => {
    await parcours(actors, context);
    // Même vue que les autres lecteurs, mais le registre décide pour ce compte.
    const denied = screen(actors.readOnly, 'commercial', context);
    await assert.rejects(denied.render(reclamations), {code:'forbidden', reset:true});
    assert.deepEqual(await actors.commercial.mySellerCases(context.seller,0n,8n), {err:{forbidden:null}});
    await fermerVisite();
    const visitor = screen(actors.public, 'public', context);
    for (const view of [publics, agrement]) {
      await assert.rejects(visitor.render(view), {code:'browseClosed'});
    }
    ok(await actors.pilgrim.hello());
    assert.match(await screen(actors.pilgrim, 'pilgrim', context).render(publics), /Réponse fictive/);
    console.log('Lot 3b · vues sur Wasm locaux, reprise, quatre lecteurs, lecture seule refusée et visite fermée OK');
  });
}
