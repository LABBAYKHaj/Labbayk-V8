// Processus privé du test Chromium. Aucune écoute réseau. Le registre et le
// choix des refus à simuler restent hors de portée des commandes de la page.
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
import {avecVente} from './wasm.mjs';

globalThis.fetch = () => { throw Error('Réseau interdit'); };
const readers = ['sellerClosedClaims'];
const methods = new Map([
  ['public', ['publicReviews','offerRating','sellerRating','hajjApproval']],
  ['pilgrim', ['settings','myReview','postReview','myReservation','claimRight',
    'caseNotices','myClosedClaims','openClaim']],
  ['seller', ['settings','sellerReviews','replyReview','mySellerCases','openSellerCase']],
  ['admin', ['careStatus','claims','claimReservation','claimLedger','closeClaim',
    'closedClaims','sellerHajjApproval','setHajjApproval','setHajjApproved']],
  ...['commercial','files','accounting','logistics'].map(role => [role, readers])
]);
const send = value => process.stdout.write(JSON.stringify(value,
  (_, x) => typeof x === 'bigint' ? {$nat:String(x)} : x) + '\n');

await avecVente(async (actors, context, fermerVisite) => {
  const lines = createInterface({input:process.stdin, crlfDelay:Infinity});
  let deposits = 0, denied = false;
  send({agency:String(context.agency), offer:String(context.offer),
    reservation:String(context.reservation)});
  try {
    for await (const line of lines) {
      // Ces deux signaux viennent du pilote Python, jamais du navigateur.
      if (line === 'lecture-seule') {
        denied = true;
        send(true);
        continue;
      }
      if (line === 'fermer') {
        await fermerVisite();
        send(true);
        continue;
      }
      const [role, method, args] = JSON.parse(line, (_, x) =>
        x && typeof x === 'object' && Object.hasOwn(x, '$nat') ? BigInt(x.$nat) : x);
      assert.ok(methods.get(role)?.includes(method) && Array.isArray(args), 'Appel hors parcours');
      if (method === 'setHajjApproved') assert.equal(args[2], false);
      const actor = denied && role === 'commercial' ? actors.readOnly : actors[role];
      const result = await actor[method](...args);
      if (method === 'openSellerCase') {
        assert.equal(++deposits, 1, 'Dépôt envoyé plusieurs fois');
        assert.ok(Object.hasOwn(result, 'ok'));
        // La perte intervient seulement après le succès confirmé du service.
        send({perdue:true});
      } else {
        send({result});
      }
    }
  } finally {
    lines.close();
  }
});
