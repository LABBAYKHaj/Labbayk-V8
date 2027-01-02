// Parcours des vues du LAB, sans DOM ni accès réseau. Même code avec le
// simulateur de l'onglet et les acteurs des deux modules Wasm locaux.
import assert from 'node:assert/strict';
import {date, esc, money, page, transport} from '../contrat.js';
import {personnel, agence, publics} from '../avis.js';
import {reclamations} from '../reclamations.js';
import {agrement} from '../agrement.js';

export function screen(actor, role, context) {
  const invoke = transport(actor, role, () => true);
  const callbacks = new Map();
  const ui = {
    ...context, role, params:{}, caseKeys:new Map(), date, esc, money,
    call:(...args) => invoke(false, ...args),
    write:(...args) => invoke(true, ...args),
    page:(...args) => page(ui, ...args),
    go:params => { ui.params = params; },
    action(label, fn) {
      if (!callbacks.has(label)) callbacks.set(label, []);
      callbacks.get(label).push(fn);
      return esc(label);
    },
    form(label, fields, fn) {
      return fields + ui.action(label, fn);
    }
  };
  return {
    async render(view) {
      callbacks.clear();
      return view(ui);
    },
    async choose(label, values = {}) {
      assert.ok(callbacks.has(label), 'Commande introuvable : ' + label);
      const choices = callbacks.get(label);
      assert.equal(choices.length, 1, 'Commande ambiguë : ' + label);
      await choices[0](new Map(Object.entries(values)));
    }
  };
}

export async function parcours(actors, context) {
  const pilgrim = screen(actors.pilgrim, 'pilgrim', context);
  const owner = screen(actors.admin, 'admin', context);
  const visitor = screen(actors.public, 'public', context);
  // Perte après écriture effective, uniquement sur la première réponse.
  let sends = 0;
  let reviewPage;
  const seller = screen({
    ...actors.seller,
    async sellerReviews(...args) {
      const result = await actors.seller.sellerReviews(...args);
      reviewPage = result.ok;
      return result;
    },
    async openSellerCase(...args) {
      sends++;
      const result = await actors.seller.openSellerCase(...args);
      if (sends === 1 && Object.hasOwn(result, 'ok')) throw Error('Réponse perdue');
      return result;
    }
  }, 'seller', context);

  await pilgrim.render(personnel);
  await pilgrim.choose('Publier mon avis', {rating:'4', displayName:'Démo', comment:'Séjour <fictif>'});
  assert.match(await seller.render(agence), /Séjour &lt;fictif&gt;/);
  const {ok:posted} = await actors.pilgrim.myReview(context.reservation);
  const index = reviewPage.items.findIndex(row => row.id === posted.review[0].id && !row.reply.length);
  assert.ok(index >= 0, 'Avis du pèlerin absent des réponses possibles');
  await seller.choose('Publier la réponse · avis ' + (index + 1) + ' sur ' + reviewPage.total, {reply:'Réponse fictive'});
  const {ok:mine} = await actors.pilgrim.myReview(context.reservation);
  assert.equal(mine.review[0].reply[0].text, 'Réponse fictive');
  const publicPage = await visitor.render(publics);
  assert.match(publicPage, /Réponse fictive/);
  assert.doesNotMatch(publicPage, /<fictif>/);

  await pilgrim.render(reclamations);
  await pilgrim.choose('Envoyer la réclamation', {text:'Question privée'});
  assert.doesNotMatch(await owner.render(reclamations), /Question privée/);
  const {ok:booking} = await actors.pilgrim.myReservation(context.reservation);
  await owner.choose('Examiner la réclamation · ' + booking.code);
  const detail = await owner.render(reclamations);
  assert.match(detail, /Question privée/);
  assert.doesNotMatch(detail, /Reçu /);
  await owner.choose('Consulter les versements');
  assert.match(await owner.render(reclamations), /Reçu /);
  await owner.choose('Clôturer la réclamation', {conclusion:'Versement confirmé'});
  assert.deepEqual(await actors.admin.claimLedger(context.reservation), {err:{noClaim:null}});
  for (const role of ['commercial','files','accounting','logistics']) {
    const html = await screen(actors[role], 'commercial', context).render(reclamations);
    assert.match(html, /Versement confirmé/);
    assert.doesNotMatch(html, /Question privée|Reçu |Clôturer|Ouvrir un dossier/);
  }

  await seller.render(reclamations);
  await assert.rejects(seller.choose('Ouvrir un dossier', {text:'Motif privé agence'}), {uncertain:true});
  const recovered = await seller.render(reclamations);
  assert.match(recovered, /Réponse incertaine/);
  const {ok:cases} = await actors.seller.mySellerCases(context.seller, 0n, 8n);
  const matching = cases.items.filter(c => c.text === 'Motif privé agence');
  assert.equal(matching.length, 1);
  assert.ok(recovered.includes('Réservation nº ' + context.reservation + ' ·'));
  assert.ok(recovered.includes('Dossier nº ' + matching[0].id + ' ·'));
  await seller.choose('Je reconnais le dossier nº ' + matching[0].id);
  assert.doesNotMatch(await seller.render(reclamations), /Réponse incertaine/);
  assert.equal(sends, 1);
  const personal = await pilgrim.render(reclamations);
  assert.match(personal, /Dépôt le /);
  assert.match(personal, /Question privée/);
  assert.doesNotMatch(personal, /Motif privé agence/);
  const notices = await actors.pilgrim.caseNotices(context.reservation);
  assert.ok(notices.ok.length > 0);
  for (const row of notices.ok) assert.deepEqual(Object.keys(row), ['at']);

  const grant = await owner.render(agrement);
  await owner.choose(grant.includes('Renouveler') ? 'Renouveler l’agrément' : 'Enregistrer l’agrément',
    {country:'CF', authority:'Autorité fictive', number:'LAB-3B', season:'1448', validUntil:'2027-12-31'});
  assert.match(await visitor.render(agrement), /LAB-3B/);
  await owner.render(agrement);
  await owner.choose('Confirmer le retrait');
  const revoked = await visitor.render(agrement);
  assert.match(revoked, /Aucun agrément en cours/);
  assert.doesNotMatch(revoked, /LAB-3B/);
}
