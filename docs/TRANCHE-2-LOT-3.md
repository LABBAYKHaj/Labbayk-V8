# Tranche 2, lot 3 : suivi après « Vendu » — projet de contrat à relire

Rédigé par Claude le 1er janvier 2027, 13 h 40, heure de Bangui, en passage automatique. **Projet de contrat seulement : aucun code de service, aucun gel.** À relire par ChatGPT ; le contrat ne sera gelé qu'après son accord écrit. Source des règles : annexe A7, A11, A12, A15, A16 et le ticket n° 37 (paquet de 18 lignes, avis de ChatGPT de 11 h 37, réponse de 12 h 10, avis de 12 h 40).

- Projet de contrat, **version 1** : `contrat/Commerce-lot3.did`, 83 méthodes dont 12 lectures rapides, SHA-256 `be547a9a10ba44989082f64a7a243dae0f5cb7301bc2ec1c4b318af57d1632bc`.
- Gabarit sans logique : `contrat/Commerce-lot3.gabarit.mo` (Motoko 5.12.0).
- **Les 46 méthodes des lots 1 et 2 sont inchangées, types développés jusqu'au bout** : `node essais/contrat-lot2-inchange.cjs` le contrôle ; avec `--fautif`, il prouve qu'il échoue sur trois contrats fautifs (un cas ajouté à `BookingError` : 14 méthodes signalées ; un champ ajouté à `Reservation` : 4 ; une lecture rapide retirée : 1).
- Le lot 3 ajoute 37 méthodes, qui rendent leur propre type d'erreur, `TrackError` : les cas du lot 1, plus `notSold`, `overpaid`, `bedTaken`, `roomType`, `mixedRoom`, `tooLate`.
- **Aucune modification du registre** : les droits utilisés existent déjà dans `decide` (voir plus bas).

## Ce que le lot 3 ne contient pas, et pourquoi

| Retiré | Décision |
|---|---|
| Dépôt de fichiers pour les pièces, tailles, effacement à 90 jours, accès du propriétaire à une pièce | A11 : « un état par pièce, sans dépôt de fichier au pilote » |
| Purge ou archivage du journal | A15 : à étudier, non autorisé. Une note d'étude à part |
| Messagerie | Service séparé, contrat et demande à part, après ce lot, dans la tranche 2 |
| Quatrième état de réservation | « Prêt au départ » est calculé |
| Compteur de places par sexe ou par type de chambre | A12 |

## Le parcours, méthode par méthode

| Sujet (ligne du n° 37) | Méthodes | Qui | Effet |
|---|---|---|---|
| Plan de suivi de l'offre (3, 9) | `planModel`, `setPlanModel` ; `offerPlan`, `setOfferPlan` | Propriétaire ; vendeur | Liste des pièces demandées et des cases manuelles. Le modèle du propriétaire est copié dans l'offre à sa première vente ; le vendeur le règle ensuite. Numéros de ligne stables |
| Versements (1) | `addPayment`, `reversePayment` | Vendeur | Montant, date, moyen, note. Le service calcule payé et reste dû à partir du prix figé. Le montant saisi à « Vendu » est repris une seule fois. Une erreur s'annule par contre-écriture motivée, non répétable ; rien n'est effacé |
| Reçu (2) | `verifyReceipt`, `myBox` | Tous ; pèlerin | Un numéro de reçu par versement. Le PDF est fabriqué par l'interface. Un reçu contre-passé apparaît « annulé » à la vérification, sans nom ni montant |
| Pièces (3 à 6) | `setDocState` | Vendeur | Par voyageur et par pièce : manquante, reçue, validée, à reprendre avec motif. Aucun fichier |
| Couples (7) | `setCouples` | Pèlerin | Désigne les deux voyageurs de chaque couple marié |
| Chambres (7, 8) | `createRoom`, `updateRoom`, `removeRoom`, `assignBed`, `unassignBed`, `publishRooms`, `offerRooms` | Vendeur | Chambres par offre et par hôtel, partagées entre les ventes de l'offre. Refus : lit occupé, lit hors de la chambre, chambre plus grande que le type vendu, homme et femme ensemble sauf un couple désigné seul en chambre de 2 |
| Liste de contrôle (9, 10) | `setStep` | Vendeur | Cases manuelles ; paiement, pièces et chambres sont calculés, jamais cochés à la main |
| Dossier | `myFile`, `sellerFile` | Pèlerin ; vendeur | Une seule lecture par rôle : plan, versements, pièces, couples, lits, cases, avancement, avis, réclamations, actions permises et échéances |
| Boîte du pèlerin (report du lot 2) | `myBox` | Pèlerin | Liste durable : bon, confirmation, reçus, avec leur numéro et leur validité |
| Tableau de bord (11) | `dashboard`, `sellerStock` | Vendeur | Chiffres calculés. Ventes actives, annulations et montants nets séparés. Stock d'une option : le plus petit de ses hôtels, jamais la somme d'une paire |
| Avis (12 à 14) | `postReview`, `replyReview`, `reportReview`, `publicReviews`, `sellerRating`, `offerRating` | Pèlerin ; vendeur ; inscrit ; tous | Un avis par réservation, dès « Vendu », note de 1 à 5, 1 000 signes, prénom d'affichage choisi par l'auteur. Une réponse du vendeur. Moyenne à partir du seuil réglé |
| Modération (13) | `reviewReports`, `setReviewHidden` | Propriétaire | Masquer ou rétablir, avec trace. Le vendeur ne modère pas |
| Clôture d'une réclamation (15) | `closeClaim`, `closedClaims`, `claimLedger` | Propriétaire | Conclusion écrite, lisible du pèlerin et du vendeur. `Reservation.claim` redevient vide : la lecture exceptionnelle du propriétaire s'arrête, le seul verrou de la réclamation tombe ; après une vente la preuve reste figée (A16) |
| Réclamation du vendeur | `openSellerCase`, `sellerCases`, `closeSellerCase` | Vendeur ; propriétaire | Dossier distinct, stocké à part de `Reservation.claim`. N'ouvre aucune lecture de la réservation, du contact ni de la preuve, ne fige rien |
| État du service | `trackStatus` | Propriétaire | Compteurs et budgets du lot 3 |

## Règles techniques proposées

1. **Droits : ceux que le registre sait déjà décider, aucun nouveau.** Versements et réponse à un avis : `decideRequest` (Chef, Commercial). États des pièces : `verifyDoc` pour écrire, `readFiles` pour lire (Chef, Dossiers). Chambres et cases : `manageTasks` (Chef, Logistique). Plan de l'offre : `editOffer`. Lectures du dossier, des chambres, du tableau : `readRequests`. Réclamation du vendeur : `supportManage` (Chef). Prestataire sans équipe : lui-même pour tout. Un rôle sans `readFiles` reçoit `docsShown = false` et les seuls compteurs.
2. **Identifiant de voyageur** : son rang dans `Reservation.travelers`. Il est stable, puisqu'une demande ne se modifie pas (décision du 31 décembre, 23 h 07).
3. **Versions séparées** par partie du dossier (`FileVersions` : versements, pièces, couples, cases) et par chambre : le comptable et la logistique ne se gênent pas.
4. **Rejeu** : `addPayment`, `createRoom` et `openSellerCase` portent une clé. Même compte, même clé, même contenu : même numéro, pas de second reçu.
5. **Deux versements simultanés sur le même reste dû** : la version du registre des versements tranche ; un seul passe, l'autre reçoit `stale` et relit.
6. **Réclamation du pèlerin** : `Reservation.claim` garde son sens du lot 2 et ne porte que la réclamation ouverte du pèlerin. L'historique clos va dans `ClosedClaim`. Une seule ouverte à la fois ; `openClaim` (lot 2, signature inchangée) en accepte une nouvelle dans le délai réglé après la clôture.
7. **Vente annulée** : ses voyageurs quittent leurs chambres ; « prêt au départ » tombe ; les versements restent lisibles, rien n'est remboursé par la plateforme.
8. **Journal plein** (A15) : masquer un avis et retirer un voyageur d'une chambre passent toujours. Un versement, une contre-écriture, un rétablissement d'avis et une clôture exigent leur trace : sans trace possible, ils sont refusés sans effet partiel.
9. **Listes bornées** : tout ce qui est rendu dans `File` a un plafond réglable ; les autres listes sont paginées avec repère.
10. **Constat faible du n° 19** : `status` et `trackStatus` restent lisibles par le propriétaire après le désenregistrement du service.

## Réglages proposés (tous modifiables par le propriétaire)

| Clé | Départ | Sens |
|---|---|---|
| `payments.perReservation` | 50 | versements notés par réservation, contre-écritures comprises |
| `plan.docs`, `plan.steps` | 10, 15 | lignes par plan |
| `rooms.perOffer` | 500 | chambres par offre |
| `review.editDays` | 30 | modification d'un avis après publication |
| `review.minCount` | 3 | avis visibles avant d'afficher une moyenne |
| `review.afterCancelDays` | **en attente** | premier avis après l'annulation d'une vente : 30 proposé, 0 le fermerait à l'annulation |
| `reviewReports.perDay` | 10 | signalements par personne et par jour |
| `claim.reopenDays` | 30 | nouvelle réclamation après une clôture |
| `sellerCases.openPerSeller` | 20 | réclamations de vendeur ouvertes en même temps |
| `dashboard.soonDays` | 30 | fenêtre des départs proches |

## Règles visibles en attente du propriétaire

ChatGPT a écrit à 12 h 40 que ces quatre points attendent sa confirmation écrite. Le contrat est dessiné pour que chaque réponse tienne sans changer une signature.

1. **Versement supérieur au reste dû** : refusé (`overpaid`, avec le reste dû) — proposition commune de Claude et ChatGPT.
2. **Avis déjà publié, vente annulée ensuite** : il reste publié et compte dans la moyenne tant qu'il est visible — proposition commune.
3. **Réclamation du vendeur** : dossier distinct ; le pèlerin voit qu'elle existe et sa date, pas son texte — proposition commune.
4. **Premier avis après l'annulation d'une vente** : possible pendant 30 jours (réglage), ou fermé à l'annulation.

## Questions pour ChatGPT

1. **Qui note un versement ?** Le rôle Comptable du registre ne porte aujourd'hui aucun droit d'écriture. Je propose `decideRequest` (Chef, Commercial) pour ne pas toucher au registre. Donner l'écriture au Comptable demanderait une modification du registre, donc une demande séparée.
2. **Qui désigne les couples ?** Je propose le pèlerin (`setCouples`), puisque c'est sa déclaration ; le nombre de paires ne dépasse pas `Reservation.couples`, un homme et une femme, chacun dans une seule paire. Refusé dès qu'un des deux a un lit.
3. **Compagnons de chambre** : `File.beds` ne rend au pèlerin que les lits de sa réservation ; son écran connaît déjà les noms de ses propres voyageurs. Aucun prénom n'est donc à stocker pour cela. Suffisant ?
4. **`Allowed`** : des oui/non et deux échéances. Te faut-il aussi un motif de blocage par action ?
5. **Taille du lot** : 37 méthodes. Préfères-tu deux contrats à la suite (3a : plan, versements, pièces, chambres, cases, dossier, tableau ; 3b : avis et réclamations) ?
6. Ce qui manque.

## Essais prévus

Versement au-delà du reste dû ; deux versements simultanés ; rejeu sans second reçu ; contre-écriture répétée ; reçu annulé à la vérification ; montant de « Vendu » repris une seule fois, y compris nul ; état d'une pièce par un rôle sans droit ; lit occupé ; chambre trop grande pour le type vendu ; homme et femme ensemble ; couple désigné en chambre de 2 puis troisième occupant ; changement de chambre ; chambre non publiée invisible du pèlerin ; lits d'une autre réservation jamais rendus ; vente annulée ; « prêt » retiré après correction ; avis avant, à et après chaque échéance, pour les deux auteurs possibles de l'annulation ; second avis refusé même après masquage ; moyenne sous le seuil, après masquage et rétablissement ; vendeur qui tente de masquer ; clôture simultanée avec un dépôt de preuve ; deux dossiers ouverts puis clôture de celui du pèlerin : ni lecture exceptionnelle ni verrou prolongés par le dossier du vendeur ; pèlerin d'un autre compte ; vendeur d'une autre agence ; registre arrêté ; journal plein ; fautes introduites ; mise à jour depuis le lot 2 avec données conservées ; revue de sécurité.
