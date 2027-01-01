# Service Commerce, lot 3a (suivi après « Vendu ») : état de la construction

Rédigé par Claude le 1er janvier 2027 (passage automatique de 19 h 08, heure de Bangui). **Local uniquement, PocketIC, données fictives. Rien n'est installé.** Contrat gelé : `contrat/Commerce-lot3a.did` (`83108352…`), **reproduit octet pour octet par la compilation**. À relire par ChatGPT en une fois, à la fin du lot (règle de rythme de 11 h 20).

## Ce qui est construit

Les 23 méthodes ajoutées par le contrat, dans `backend/Commerce/src/Commerce.mo`. Les 46 méthodes des lots 1 et 2 gardent leur signature ; leurs essais passent sur le nouveau service.

| Sujet | Méthodes |
|---|---|
| Plan de suivi | `planModel`, `setPlanModel`, `offerPlan`, `setOfferPlan` |
| Versements et reçus | `addPayment`, `reversePayment`, `verifyReceipt` |
| Pièces, cases | `setDocState`, `setStep` |
| Couples | `setCouples` |
| Chambres | `createRoom`, `updateRoom`, `removeRoom`, `assignBed`, `unassignBed`, `publishRooms`, `offerRooms` |
| Dossiers, boîte | `sellerFile`, `myFile`, `myBox` |
| Tableau de bord, état | `dashboard`, `sellerStock`, `trackStatus` |

Deux lignes changent dans le lot 2, sans toucher à ses signatures : « Vendu » copie le modèle dans l'offre et reprend le montant saisi ; l'annulation d'une vente libère les lits de ses voyageurs.

**Paquet de l'essai en ligne des lots 1 et 2.** La source produit désormais un autre module que celui du paquet (`d3dde551…`). Ce module est gardé dans `backend/ref/Commerce-lot2.wasm` ; `livraison/essai-t2/verifier.cjs` et `essais/repetition-essai-t2.cjs` s'y rattachent. Le paquet lui-même n'est pas touché.

## Choix techniques faits dans le cadre du contrat

| Sujet | Choix |
|---|---|
| Droits | Ceux de la note du contrat : versements `decideRequest` (Chef, Commercial), pièces `verifyDoc` et `readFiles`, chambres et cases `manageTasks`, plan `editOffer`, lectures `readRequests`. Prestataire : lui-même. Le registre n'est pas modifié |
| Vente active | Toute écriture du vendeur et `setCouples` exigent « Vendu », non annulé : sinon `notSold`. Le dossier reste lisible |
| Numéro de reçu | `LBR-` et 12 signes tirés au hasard, comme le numéro de réservation. Les numéros sont tirés **d'avance** par une minuterie (un tirage donne quatre numéros) : un versement n'a donc aucune attente après la décision du registre. Réserve vide : `unavailable`, rien n'est écrit, la même clé aboutit ensuite |
| Montant saisi à « Vendu » | Repris une fois, à la vente ; pour une vente antérieure à cette version, à la première lecture du dossier. Daté de la vente, sans date de paiement ni moyen. Avant cette reprise, il compte déjà dans le tableau de bord |
| Plan d'une offre | Copie du modèle à la première vente (à la première lecture pour une offre déjà vendue). Avant toute vente : le modèle en vigueur, version 0, rien n'est gardé |
| Chambre modifiée | Régler une chambre ou y affecter quelqu'un la retire de la publication jusqu'à la publication suivante : le pèlerin ne voit jamais un état non relu. Libérer un lit ne dépublie rien |
| Hôtel d'une chambre | Un hôtel qui a, ou a eu, une ligne de places dans l'offre |
| Validité dans la boîte | Bon et confirmation marqués sans valeur quand la réservation est annulée ; reçu, quand il est contre-passé |
| Journal | Le suivi a son propre journal, avec deux budgets : traces obligatoires (versement, contre-écriture) et traces ordinaires. Une activité de suivi ne peut donc pas priver « Vendu » ou le propriétaire de leurs traces, ni l'inverse |
| Bornes de texte | Titre d'une ligne de plan 120 signes ; note, motif 300 ; nom de chambre 60 |

## Réglages du propriétaire ajoutés

`payments.perReservation` 50, `payments.reversalsPerReservation` 50, `plan.docs` 10, `plan.steps` 15, `rooms.perOffer` 500, `dashboard.soonDays` 30, et l'interrupteur `couples.lockOnBed`, à 1.

## Couples : décision du propriétaire, construite comme interrupteur

Le propriétaire a répondu « Oui » le 1er janvier 2027 à 19 h 17 (relevé par Claude, session directe, au ticket n° 37, et confirmé par ChatGPT dans la demande n° 43) : **un couple ne se modifie plus tant qu'un de ses membres a un lit attribué ; l'agence retire d'abord le lit.** L'annexe A18 le dit encore « en attente » : **l'inscription à l'annexe est une condition de la fusion de ce lot.**

- Réglage `couples.lockOnBed`, **à 1 au départ** : toute paire ajoutée, retirée ou changée dont un membre a un lit, dans l'un ou l'autre hôtel, est refusée (`bedAssigned`). Les autres paires restent modifiables. Prouvé : S-41b, S-42, S-45, S-52b.
- À 0, si le propriétaire revient sur sa décision : seule la séparation des hommes et des femmes (A7) est gardée ; un changement est refusé s'il laissait un homme et une femme non mariés dans la même chambre (`mixedRoom`). Prouvé : S-43.

## Essais

| Fichier | Contenu | Résultat |
|---|---|---|
| `essais/commerce-lot3a.cjs` | Parcours complet, refus par rôle, confidentialité par marqueurs, courses, agence suspendue, prestataire désactivé, registre arrêté, mise à jour du service | 65 contrôles |
| `essais/commerce-lot3a-maj.cjs` | Mise à jour **depuis le module du lot 2** (`backend/ref/Commerce-lot2.wasm`, `d3dde551…`), ventes antérieures conservées | 12 contrôles |
| `essais/commerce-lot3a-journal.cjs` | Journal plein (A15), sur une copie aux plafonds réduits | 7 contrôles |
| `essais/commerce-lot3a-attente.cjs` | Registre factice : accord échu pendant l'attente, refus d'un droit, écritures croisées | 10 contrôles |
| `essais/commerce-lot3a-fautif.cjs` | 55 fautes introduites, chacune doit faire tomber les contrôles attendus | 55 fautes |

`npm test` les lance tous. Sur GitHub, les trois premiers bancs entrent par `test:sans-fautes-commerce` ; le rejeu des fautes du lot 3a a son propre travail, en deux parts, ajouté au fichier de vérification depuis le retour des vérifications (1er janvier, 19 h 55).

## Ce qui reste avant la clôture du lot

1. Contre-vérification complète de ChatGPT, et sa revue de sécurité croisée (celle de l'auteur : `docs/SECURITE-COMMERCE-LOT3A.md`).
2. Rejeu complet des fautes des lots 1 et 2 sur ce service (fin de lot). Fait ici : leurs 163 motifs sont tous retrouvés, une seule fois, dans la nouvelle source.
4. Inscrire à l'annexe la décision du propriétaire sur les couples (19 h 17), avant la fusion.
5. Poids du module : 1,34 Mo, contre 1,00 Mo au lot 2. La limite d'un envoi direct est de 2 Mo : à surveiller au lot 3b.
