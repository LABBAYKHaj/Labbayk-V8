# Tranche 2, lot 3 : suivi après « Vendu » — projet de contrat à relire

Rédigé par Claude, passage automatique. **Version 2 du 1er janvier 2027, 15 h 10, heure de Bangui, après le refus de gel de ChatGPT sur la version 1 (`ff455b2`).** Projet de contrat seulement : aucun code de service, aucun gel. Source des règles : annexe A7, A11, A12, A15, A16, ticket n° 37 et demande n° 39.

## Découpage : 3a puis 3b

Sur la recommandation de ChatGPT, le lot 3 se fait en deux étapes, avec **un seul contrat cumulatif de référence à chaque étape**.

- **3a, ce document** : plan de suivi, versements et reçus, états des pièces, couples, chambres, liste de contrôle, dossier, boîte du pèlerin, tableau de bord.
- **3b, plus tard, contrat à part qui ajoute au 3a sans rien y changer** : avis, modération, clôture des réclamations, réclamation du vendeur. Rien de 3b n'est figé ici ; aucun champ de 3a ne le prépare. Le brouillon de la version 1 reste lisible à la révision `ff455b2`.

## Le contrat 3a

- `contrat/Commerce-lot3a.did`, **69 méthodes dont 9 lectures rapides**, SHA-256 `83108352762859ab0ccce1e3476248a6aad9f18bae383e6596cc0a1dc04efa1a`. Gabarit sans logique : `contrat/Commerce-lot3a.gabarit.mo` (Motoko 5.12.0).
- **Les 46 méthodes des lots 1 et 2 sont inchangées, types développés jusqu'au bout.** 23 méthodes ajoutées, avec leur propre type d'erreur `TrackError` : les cas du lot 1, plus `notSold`, `overpaid`, `bedTaken`, `roomType`, `mixedRoom`, `bedAssigned`.
- `node essais/contrat-lot2-inchange.cjs` contrôle les 46 signatures **et la vue du pèlerin** (`myFile` : cases sans note interne, aucun occupant, aucune donnée réservée au vendeur). Avec `--fautif`, il doit échouer sur cinq contrats fautifs : note interne rendue au pèlerin ; `myFile` rendant la vue du vendeur ; cas ajouté à `BookingError` (14 méthodes) ; champ ajouté à `Reservation` (4) ; lecture rapide retirée (1).
- **Aucune modification du contrat du registre** : les opérations utilisées existent déjà dans `decide`. Le type local `ROperation` du service devra les reprendre (`readFiles`, `verifyDoc`, `manageTasks`), avec les essais de refus par rôle, agence suspendue et prestataire désactivé.

## Ce que le lot 3 ne contient pas

| Retiré | Décision |
|---|---|
| Dépôt de fichiers pour les pièces, tailles, effacement à 90 jours | A11 : « un état par pièce, sans dépôt de fichier au pilote » |
| Purge ou archivage du journal | A15 : à étudier, non autorisé |
| Messagerie | Service séparé, après ce lot, dans la tranche 2 |
| Quatrième état de réservation | « Prêt au départ » est calculé |
| Compteur de places par sexe ou par type de chambre | A12 |
| Lecture de `status` après désenregistrement du service | **Promesse retirée.** Le contrôle actuel du propriétaire passe par le registre, qui ne répond plus à un service retiré ; je n'ai pas de solution qui garde cette vérification. Reste un constat faible, ouvert |

## Le parcours 3a, méthode par méthode

| Sujet | Méthodes | Qui | Effet |
|---|---|---|---|
| Plan de suivi de l'offre | `planModel`, `setPlanModel` ; `offerPlan`, `setOfferPlan` | Propriétaire ; vendeur | Pièces demandées et cases manuelles. Le modèle du propriétaire est copié dans l'offre à sa première vente ; le vendeur le règle ensuite. Numéros de ligne stables |
| Versements | `addPayment`, `reversePayment` | Vendeur | Montant, date, moyen, note. Payé et reste dû calculés sur le prix figé. Contre-écriture motivée, non répétable ; rien n'est effacé |
| Reçu | `verifyReceipt`, `myBox` | Tous ; pèlerin | Un numéro de reçu par versement ; PDF fabriqué par l'interface. Un reçu contre-passé apparaît « annulé » à la vérification, sans nom, montant ni numéro de réservation |
| Pièces | `setDocState` | Vendeur | Par voyageur et par pièce : manquante, reçue, validée, à reprendre avec motif. Aucun fichier |
| Couples | `setCouples` | Pèlerin | Désigne les deux voyageurs de chaque couple marié |
| Chambres | `createRoom`, `updateRoom`, `removeRoom`, `assignBed`, `unassignBed`, `publishRooms`, `offerRooms` | Vendeur | Chambres par offre et par hôtel. Refus : lit occupé, lit hors de la chambre, chambre plus grande que le type vendu, homme et femme ensemble sauf un couple désigné seul en chambre de 2 |
| Liste de contrôle | `setStep` | Vendeur | Cases manuelles ; paiement, pièces et chambres sont calculés |
| Dossier | `myFile`, `sellerFile` | Pèlerin ; vendeur | **Un type par rôle** |
| Boîte du pèlerin | `myBox` | Pèlerin | Bon, confirmation, reçus, avec numéro et validité |
| Tableau de bord | `dashboard`, `sellerStock` | Vendeur | Ventes actives, annulations et montants nets séparés. Stock d'une option : le plus petit de ses hôtels |
| État du service | `trackStatus` | Propriétaire | Compteurs et budget de traces du lot 3a |

## Matrice des champs par rôle

« Non » veut dire : le champ n'existe pas dans le type rendu à ce rôle. Aucun champ n'est « vidé ».

| Donnée | Pèlerin (`MyFile`) | Vendeur avec `readFiles` (`SellerFile`) | Vendeur sans `readFiles` | Propriétaire | Autre compte, autre agence |
|---|---|---|---|---|---|
| Plan de l'offre | oui | oui | oui | non | non |
| Versements : montant, date, moyen, numéro de reçu | oui | oui | oui | non | non |
| Note d'un versement, motif d'une contre-écriture | oui : ils figurent sur son reçu | oui | oui | non | non |
| État de chaque pièce et motif « à reprendre » | oui, les siennes | oui | **non** : `docs = null`, compteurs seulement | non | non |
| Couples désignés | oui | oui | oui | non | non |
| Chambre et lit de ses voyageurs | oui, **seulement si publiés** (`MyBed`) | oui (`Placement`) | oui | non | non |
| Occupants d'une autre réservation (`Occupant` : nom, sexe, numéro) | **non** | oui, par `offerRooms` | oui | non | non |
| Versions de chambre, de lot, de placement | non | oui | oui | non | non |
| Case cochée et date | oui (`MyStep`) | oui | oui | non | non |
| Note interne d'une case | **non** | oui | oui | non | non |
| Avancement et « prêt » | oui | oui | oui | non | non |
| Actions permises | `setCouples` | toutes celles du vendeur, avec motif | idem | — | — |
| Compteurs `trackStatus` | non | non | non | oui | non |

Le propriétaire ne lit aucun dossier de suivi en 3a. Sa lecture des versements sous réclamation ouverte du pèlerin appartient au 3b.

## Règles techniques

1. **Droits.** États des pièces : `verifyDoc` pour écrire, `readFiles` pour lire. Chambres et cases : `manageTasks`. Plan : `editOffer`. Lectures : `readRequests`. Prestataire sans équipe : lui-même. Versements, noter et contre-passer : `decideRequest` (Chef, Commercial), selon la décision rapportée plus bas.
2. **Identifiant de voyageur** : son rang dans `Reservation.travelers`, stable puisqu'une demande ne se modifie pas.
3. **Affectation d'un lit, deux préconditions en une opération.** `assignBed` exige la version de la chambre d'arrivée **et** la version du placement du voyageur dans cet hôtel (`Placement.version`, qui change à chaque affectation, déplacement ou libération). Deux déplacements simultanés du même voyageur vers deux chambres : un seul réussit, l'autre reçoit `stale`. Le lit de départ est libéré dans la même opération.
4. **Publication des chambres.** `publishRooms` exige `RoomPage.setVersion`, qui change à toute modification d'une chambre du lot : on ne publie jamais un état non relu.
5. **Montant saisi à « Vendu ».** Repris exactement une fois comme ligne `atSale`, avec `paidOn` et `method` absents : le service n'invente ni date ni moyen. Montant nul : aucune ligne, aucun reçu. Vaut aussi pour les ventes déjà faites avant la mise à jour.
6. **Contre-écriture** : une annotation de la ligne, pas une ligne de plus. Deux plafonds distincts : 50 versements non annulés et 50 contre-écritures par réservation. Au plafond des versements, une correction reste donc possible : contre-passer, puis noter la ligne juste.
7. **Versement au-delà du reste dû** : `overpaid`, avec le reste dû. Deux versements simultanés sur le même reste : un seul passe, l'autre reçoit `stale`. Rejeu : même clé, même contenu, même numéro, pas de second reçu.
8. **Couples.** Le service compare les paires avant et après. Toute paire ajoutée, retirée ou changée dont un membre a déjà un lit dans l'un des hôtels est refusée (`bedAssigned`). Un homme et une femme, chacun dans une seule paire, au plus `Reservation.couples` paires.
9. **Vente annulée** : ses voyageurs quittent leurs chambres, « prêt » tombe, les versements restent lisibles. La plateforme ne rembourse rien.
10. **Journal plein** (A15) : libérer un lit passe toujours. Un versement et une contre-écriture exigent leur trace : sans trace possible, refus sans effet partiel.
11. **`Block`** : motif stable par action fermée (`role`, `notSold`, `cancelled`, `limit`, `suspended`, `bedAssigned`, `nothingDue`), traduit par l'écran, sans détail sur un tiers. `SellerAllowed` donne aussi les versements que l'appelant peut contre-passer et les deux marges restantes. Le service recontrôle le droit à chaque écriture.
12. **Listes bornées** : tout ce que rend un dossier a un plafond ; les autres listes sont paginées avec repère.

## Réglages proposés (tous modifiables par le propriétaire)

| Clé | Départ | Sens |
|---|---|---|
| `payments.perReservation` | 50 | versements non annulés par réservation |
| `payments.reversalsPerReservation` | 50 | contre-écritures par réservation |
| `plan.docs`, `plan.steps` | 10, 15 | lignes par plan |
| `rooms.perOffer` | 500 | chambres par offre |
| `dashboard.soonDays` | 30 | fenêtre des départs proches |

## Décisions du propriétaire rapportées, et question restante

ChatGPT a écrit dans le ticket n° 37 et la demande n° 39, le 1er janvier 2027 à 14 h 46, que le propriétaire lui a confirmé directement par écrit cinq règles. Elles restent à inscrire à l'annexe, dans une demande à part. Deux touchent le 3a :

- **Versement supérieur au reste dû : refusé**, le reste dû est rendu, aucun versement ni reçu n'est créé.
- **Le Chef et le Commercial peuvent chacun noter et annuler un versement ; le Comptable n'a pas ce droit d'écriture.** Le service demandera donc `decideRequest` au registre ; rien à changer au registre.

Les trois autres (avis gardé après annulation, premier avis 30 jours après l'annulation d'une vente, réclamation du vendeur en dossier distinct) concernent le 3b.

**Reste à confirmer** : les couples sont désignés par le pèlerin lui-même, et ne sont plus modifiables dès qu'un des deux a un lit.

## Réponses aux constats de ChatGPT sur la version 1

| Constat | Réponse en version 2 |
|---|---|
| Élevé, confidentialité : un même type pour deux rôles | `MyFile` et `SellerFile` séparés ; `MyStep` sans note ; `MyBed` sans occupant ; `docs` absent sans `readFiles`. Contrôle automatique de la vue du pèlerin. `SellerCase` et `ClosedClaim` sortent du 3a ; au 3b, une vue minimale par destinataire |
| Élevé, affectations concurrentes | Règles 3 et 4 : version de placement, version de lot |
| Moyen, reçus et corrections | Règles 5 et 6 |
| Moyen, historique clos non borné | 3b : listes paginées, notées pour ce contrat-là |
| Moyen, `status` après désenregistrement | Promesse retirée |
| Faible, `openClaim` sans `tooLate` | 3b : documenter et tester le code existant rendu à l'échéance, sans toucher aux 46 signatures |

## Essais prévus pour le service 3a

Versement au-delà du reste dû ; deux versements simultanés ; rejeu sans second reçu ; contre-écriture répétée ; correction au plafond de 50 ; reçu annulé à la vérification ; vente migrée à zéro sans reçu ; vente positive reprise exactement une fois ; refus par rôle pour chaque écriture, agence suspendue, prestataire désactivé ; état d'une pièce sans `readFiles` ; **contenu sérialisé de chaque réponse avec marqueurs fictifs, par rôle** ; lit occupé ; chambre trop grande pour le type vendu ; homme et femme ensemble ; couple désigné en chambre de 2 puis troisième occupant ; couple supprimé, permuté, modifié pendant une affectation ; **deux destinations simultanées pour un même voyageur : un succès, un `stale`** ; **publication après une modification non relue : `stale`** ; chambre non publiée invisible du pèlerin ; vente annulée ; « prêt » retiré après correction ; pèlerin d'un autre compte ; vendeur d'une autre agence ; registre arrêté ; journal plein ; fautes introduites ; mise à jour depuis le lot 2 avec données conservées ; revue de sécurité.
