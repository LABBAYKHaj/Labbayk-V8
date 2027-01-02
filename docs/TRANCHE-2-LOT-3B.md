# Tranche 2, lot 3b : projet de contrat, version 2

Rédigé par Claude le 1er janvier 2027, session directe ; **version 2 du même jour, 21 h 16, heure de Bangui, passage automatique, après la relecture de ChatGPT sur la version 1 (`3addb62`, demande n° 46).** Document précisé à 22 h 25 après sa relecture de la version 2 (modération : deux listes distinctes ; portée du contrôle automatique), **sans aucun changement du contrat**. **ChatGPT a donné son accord technique sur les signatures et les types de la version 2 (`2ed2547`, empreinte `eff3bb8a…`).** **Le service est construit depuis le 2 janvier 2027 sur la branche `commerce-lot3b` : voir « Service construit » plus bas ; il n'est ni relu par ChatGPT ni fusionné.** Le lot 3b s'ajoute au lot 3a gelé sans rien y changer. Production NO-GO.

## Contrat

- `contrat/Commerce-lot3b.did`, **94 méthodes dont 13 lectures rapides**, SHA-256 `eff3bb8a2f664b626fbfb8e2901ac33134bdb9e884b8be217361adb77de51c13`. Gabarit sans logique : `contrat/Commerce-lot3b.gabarit.mo` (Motoko 5.12.0).
- **69 méthodes des lots 1, 2 et 3a inchangées, 25 ajoutées.** Contrôle : `node essais/contrat-lot3a-inchange.cjs`, et `--fautif` (14 contrats fautifs détectés, dont 11 sur les vues par destinataire, et le contrat conforme accepté).
- **Vues par destinataire** : le contrôle part du résultat de chaque méthode, types imbriqués développés. Il exige l'égalité exacte avec `contrat/Commerce-lot3b.vues.json` (15 méthodes, fichier suivi par les empreintes) et, à part, l'absence des champs interdits à chaque destinataire. Un champ ajouté, retiré ou retypé, même dans un type imbriqué, ou un résultat remplacé par un autre type, le fait échouer.
- Un type d'erreur propre, `CareError` ; `Error`, `BookingError` et `TrackError` ne bougent pas.

## Ce que le lot contient, et la décision du propriétaire qui le fonde

| Sujet | Méthodes | Fondement |
|---|---|---|
| Avis du pèlerin | `postReview`, `myReview` (avis et droit de publier) | Un avis par réservation vendue, possible dès « Vendu », note de 1 à 5, 1 000 signes, modifiable 30 jours ; gardé après l'annulation ; premier avis possible pendant les 30 jours qui suivent l'annulation d'une vente (A18) |
| Réponse de l'agence | `sellerReviews`, `replyReview` | Une seule réponse. L'agence ne masque ni ne supprime |
| Signalement et modération | `reportReview`, `reviewReports`, `setReviewHidden` | Tout inscrit signale, une fois par avis ; le propriétaire masque ou rétablit avec trace ; masquer passe toujours, rétablir exige la trace (A15) |
| Note affichée | `publicReviews`, `sellerRating`, `offerRating` | Moyenne et nombre à partir de 3 avis visibles (réglage) ; soumis à la visite libre |
| Clôture d'une réclamation | `closeClaim`, `closedClaims`, `myClosedClaims`, `sellerClosedClaims`, `claimRight` | Conclusion écrite du propriétaire, lisible du pèlerin et de l'agence ; la clôture libère la photo de preuve (1er janvier, 10 h 50) ; une réclamation close ne se rouvre pas, une nouvelle reste possible 30 jours |
| Versements sous réclamation | `claimLedger` | Le propriétaire ne lit les versements que sous réclamation ouverte du pèlerin, chaque lecture tracée |
| Réclamation du vendeur | `openSellerCase`, `mySellerCases`, `sellerCases`, `closeSellerCase`, `caseNotices` | Le Chef seul agit pour l’agence, le prestataire pour lui-même. Dossier séparé, le pèlerin voit seulement qu'elle existe et sa date (A18) |
| Agrément Hajj | `setHajjApproval`, `sellerHajjApproval` (agrément et version), `hajjApproval` | Décision stratégique du 1er janvier, 16 h 23 (ticket n° 42), étape 2 : pays, autorité, numéro, saison, échéance |
| Suivi du propriétaire | `careStatus` | Compteurs, sans donnée personnelle |

## Qui voit quoi

| Donnée | Pèlerin auteur | Agence | Propriétaire | Public |
|---|---|---|---|---|
| Avis : note, commentaire, prénom affiché, réponse | oui | oui | s'il est visible et signalé ; s'il est masqué : voir « Modération, deux listes » | s'il est visible |
| Réservation et compte de l'auteur d'un avis | la sienne | **non** | **non** | non |
| État « masqué » d'un avis | oui | oui | oui | non |
| Texte d'une réclamation close du pèlerin | oui | **non** | **non**, la lecture cesse à la clôture | non |
| Conclusion d'une réclamation | oui | oui | oui | non |
| Texte d'une réclamation du vendeur | **non** : une date d'ouverture par dossier, rien d'autre (ni numéro, ni état, ni conclusion) ; réponse identique avant et après la clôture | oui | oui | non |
| Agrément Hajj : autorité, pays, numéro, saison, échéance | oui | oui | oui | oui, s'il est en cours |

**Ce que le contrôle automatique prouve, et ce qu'il ne prouve pas.** Il vérifie la forme : les champs et les types exacts que chaque méthode peut rendre à son destinataire ; un champ en trop, en moins ou retypé le fait échouer. Il ne vérifie pas le filtrage : quels avis, quels dossiers et à qui le service les rend réellement (par exemple « s'il est signalé », « la sienne », « la lecture cesse à la clôture »). Ces lignes-là se prouvent par les essais du service : voir « Service construit ».

## Modération, deux listes

`reviewReports` rend au propriétaire deux listes distinctes, de même forme (`ReviewReport` : avis, réponse, version, nombre de signalements, dernier motif, motif et date du masquage ; ni compte ni réservation de l'auteur).

| Liste | Appel | Ce qu'elle contient | Contenu de l'avis lisible par le propriétaire |
|---|---|---|---|
| 1. Avis signalés | `reviewReports(false, …)` | Les avis **visibles** ayant au moins un signalement | oui (A15 : il juge sur pièce) |
| 2. Avis masqués | `reviewReports(true, …)` | **Tous** les avis masqués, avec leur version, pour pouvoir les rétablir | Oui si signalé. Sinon, métadonnées de modération uniquement (A18) |

Pour un avis masqué jamais signalé, le service doit rendre le numéro, la version, le motif et la date du masquage avec un contenu vidé (commentaire et prénom vides, note à zéro, aucune réponse). Les essais du service doivent vérifier ce cas et le rétablissement avec motif et trace.

## Parcours servis par Commerce

L'écran ne déduit aucun droit : il lit la réponse du service, qui recontrôle tout à l'écriture.

| Parcours | Lecture | Écriture | Refus possibles |
|---|---|---|---|
| Premier avis | `myReview` : `review = null`, `post = null` ; `until` vide tant que la vente tient, sinon fin des 30 jours après l'annulation | `postReview(…, 0, …)` | `notSold` (jamais vendue), `tooLate`, `conflict` (un avis existe déjà) |
| Modifier son avis | `myReview` : `review` présent, `post = null`, `until` = fin du délai de modification | `postReview(…, version, …)` | `tooLate`, `stale` |
| Droit fermé | `myReview` : `post = notSold` ou `tooLate`, `until` rappelle l'échéance passée | — | — |
| Nouvelle réclamation | `claimRight` : `open = null` ; `until` vide s'il n'y a jamais eu de clôture, sinon fin du délai après la dernière clôture | `openClaim` du lot 2, inchangée | `conflict` si une réclamation est ouverte (`alreadyOpen`), `forbidden` si le délai est dépassé (`tooLate`) |
| Modération | Liste 1, `reviewReports(false, …)` : avis visibles signalés. Liste 2, `reviewReports(true, …)` : tous les avis masqués, signalés ou non, avec leur version, le motif et la date du masquage (contenu vidé si jamais signalé) | `setReviewHidden` | `stale` ; rétablir exige la trace |

## Agrément Hajj : une seule voie pour accorder, une seule pour retirer

- **Accorder ou renouveler** : `setHajjApproval` seulement, avec pays, autorité, numéro, saison, échéance. `setHajjApproved(agence, version, true)` du lot 1 garde sa signature mais rend `invalid("approval")`, sans effet ni trace.
- **Retirer** : `setHajjApproved(agence, version, false)` seulement, jamais empêché. Le détail est effacé.
- **Un seul compteur de version par agence**, celui du lot 1 (`SellerSheet.hajjVersion`). Il avance à chaque octroi, renouvellement et retrait ; il est conservé après un retrait.
- **Le propriétaire relit la version courante** par `sellerHajjApproval`, qui rend toujours `{version ; approval}` : `approval` est vide quand il n'y a aucun agrément ou qu'il est retiré, la version reste lisible. Une version périmée donne `stale`.
- **Anciens écrans** : un écran qui appelle encore `setHajjApproved(…, true)` reçoit `invalid("approval")`. La signature stable ne garantit pas son comportement : l'écran du propriétaire est à adapter avec le lot.
- **Essais attendus du service** : octroi ; retrait ; nouvelle attribution après retrait, avec la version lue dans la réponse vide ; refus d'une version périmée par les deux méthodes ; échéance ; aucun effet sur l'Omra ; ventes conservées.

## Choix techniques faits ici, à discuter

1. **L'agence ne reçoit pas la réservation de l'auteur d'un avis.** L'avis porte l'offre, pas le dossier.
2. **Après la clôture, le propriétaire ne relit plus le texte du pèlerin.** Il garde sa propre conclusion.
3. **Agrément échu** : même effet qu'un retrait pour le catalogue. Les ventes faites ne sont pas touchées (décision du 31 décembre, 17 h 16). `hajjApproved` du profil devient faux.
4. **Refus de `openClaim` après le délai : `forbidden`**, cas déjà présent dans `BookingError`. Aucune signature gelée n'est touchée.
5. **`CaseNotice` réduit à la date.** Conséquence pour l'écran : le pèlerin ne distingue pas un dossier ouvert d'un dossier clos, et deux dossiers ouverts au même instant sont deux lignes identiques.

## Décision prise par délégation — 2 janvier 2027 à 00 h 43, heure de Bangui

Les quatre questions de la version 2 sont tranchées par [accord écrit](https://github.com/LABBAYKHaj/Labbayk-V8/issues/37#issuecomment-8293886124). Voir [A18 dans l’annexe](ANNEXE-DECISIONS.md#décision-prise-par-délégation--lot-3b) pour les motifs.

1. **Anciens agréments.** Un indicateur seul ne vaut pas agrément actif. Le document complet et valide est requis, sans toucher aux ventes passées.
2. **Réservation Hajj en attente.** Si l’agrément est retiré ou échu, conserver la réservation et permettre son annulation. Refuser « Vendu » (`hajjNotApproved`) tant que l’agrément est invalide. Aucun effet sur l’Omra.
3. **Réclamation du vendeur.** Le Chef seul ouvre le dossier pour l’agence. Un prestataire ouvre son propre dossier.
4. **Avis masqué jamais signalé.** Le propriétaire garde les métadonnées de modération sans le contenu. Voir « Modération, deux listes ».

## Réponses à la relecture de ChatGPT sur la version 1

| Constat | Réponse en version 2 |
|---|---|
| Élevé : `CaseNotice` portait `id` et `closed`, contre A18 | Retirés. `CaseNotice = {at}`. Deux contrats fautifs le prouvent (version 1 rétablie ; texte ajouté) |
| Moyen : le contrôle des vues acceptait `travelerName` sur `ReviewReport` et `vec SellerCase` pour `caseNotices` | Contrôle refait à partir des résultats développés : égalité exacte et champs interdits. Les deux contre-épreuves sont dans `--fautif`, ainsi qu'un champ dans un type imbriqué, un champ retypé et un champ retiré |
| Agrément : voie d'octroi, compteur, lecture de la version | Section ci-dessus ; `sellerHajjApproval` rend `HajjApprovalState` |
| Parcours : droit de publier, nouvelle réclamation, avis masqués | `MyReviewState`, `claimRight`, `reviewReports(hidden, …)` |
| Transition des anciens agréments, réservations Hajj non vendues, qui ouvre la réclamation de l'agence | Décision commune ci-dessus, points 1 à 3 |

## Réponses à la relecture de ChatGPT sur la version 2

| Point | Suite |
|---|---|
| 1 et 2, levés au contrat | Restent dus avec le service : même vue du pèlerin avant et après la clôture d'un dossier vendeur ; aucune lecture de preuve ni de versements sur le seul fondement d'une réclamation vendeur ; filtres d'accès |
| 3, agrément | Pour les écrans : octroi par `setHajjApproval`, retrait par `setHajjApproved(…, false)`. Transition réglée par A18 |
| 4, parcours | `forbidden` pour `openClaim` hors délai : confirmé par les deux. Le droit est recontrôlé à l'écriture ; l'écran relit `claimRight` pour distinguer `tooLate` |
| 5, incohérence du document | Corrigée : section « Modération, deux listes », ligne « Qui voit quoi », portée du contrôle automatique, point 4 réglé par A18, cas ajouté aux essais du service |

## Service construit (2 janvier 2027, branche `commerce-lot3b`)

Construit par Claude, passage automatique de 02 h 43. **En local seulement, PocketIC, données fictives. Non relu par ChatGPT, non fusionné, rien d'installé.**

- Les 25 méthodes du contrat sont servies. Le Candid produit par la compilation est identique, octet pour octet, à `contrat/Commerce-lot3b.did`.
- Essais : `essais/commerce-lot3b.cjs` (avis, modération, notes), `essais/commerce-lot3b-dossiers.cjs` (réclamations, dossiers du vendeur, agrément, compteurs), `essais/commerce-lot3b-journal.cjs` (journal plein), `essais/commerce-lot3b-fautif.cjs` (85 fautes introduites). Les résultats sont écrits dans la demande de fusion.
- Revue de sécurité de l'auteur : `docs/SECURITE-COMMERCE-LOT3B.md`.

### Ce que le service change dans les lots précédents

| Méthode | Avant | Maintenant | Fondement |
|---|---|---|---|
| `setHajjApproved(agence, version, true)` | accordait l'agrément | `invalid("approval")`, sans effet ni trace | « Une seule voie pour accorder » |
| `setHajjApproved(agence, version, false)` | retirait l'indicateur | retire l'indicateur **et efface le détail** | idem |
| Publication, catalogue, profil, fiche du vendeur | lisaient l'indicateur | lisent l'agrément **en cours** : indicateur, document complet, échéance non passée | A18, point 1 |
| `markSold` sur une demande Hajj | `invalid("offer")` si l'agrément manquait | `hajjNotApproved` ; le genre est lu sur le bon figé et sur l'offre | A18, point 2 |
| `openClaim` | toujours permis sans réclamation ouverte | `forbidden` si le délai après la dernière clôture est dépassé | Choix technique 4 |

Les essais des lots 1 et 2 qui accordaient l'agrément par l'ancienne voie passent par `setHajjApproval` ; quatre fautes du lot 1 sont réécrites sur le nouveau code. Aucune signature ni aucun type des lots 1, 2 et 3a ne change (`node essais/contrat-lot3a-inchange.cjs`).

### Choix faits en construisant, à relire par ChatGPT

1. **Avis sans commentaire : accepté** (note et prénom seulement). Le prénom d'affichage est obligatoire, 40 signes au plus.
2. **Un avis se modifie dans les 30 jours qui suivent son premier dépôt**, vente annulée ou non ; le délai ne repart pas à chaque modification. La réponse de l'agence reste en place si l'auteur modifie ensuite son avis.
3. **Ordre des refus à la modification** : `conflict` (premier dépôt alors qu'un avis existe), puis `tooLate`, puis `stale`.
4. **Un signalement ne change pas la version de l'avis** ; un avis masqué ne se signale plus (`notFound`). Le motif est obligatoire, 300 signes au plus, pour signaler, masquer et rétablir.
5. **Un avis rétabli garde ses signalements** et le motif de son dernier masquage.
6. **Avis, notes et agrément publics** : seulement si le vendeur est présentable comme son profil public — agence active ayant une offre publiée, prestataire actif ayant une offre publiée. L'offre publiée est lue à l'instant : la dernière offre retirée ferme tout ensemble, tout de suite ; à la remise en ligne, profil, avis, notes et agrément reviennent ensemble à la relecture suivante du registre (20 secondes au plus). Le repère des pages d'avis publics et de la liste des dossiers des vendeurs change aussi quand une offre, une réservation ou l'observation du registre change. La note est arrondie au centième le plus proche.
7. **`closeClaim` sans réclamation ouverte** : `closed` s'il y a déjà eu une clôture sur cette réservation, sinon `noClaim`. La version attendue est celle de la réservation ; la réponse est sa nouvelle version.
8. **`claimRight` pendant une réclamation ouverte** : `alreadyOpen`, sans échéance.
9. **Listes closes du propriétaire et de l'agence** (`closedClaims`, `sellerClosedClaims`, `sellerCases`) : pas de trace de lecture, le contrat ne la demande que pour `claimLedger`.
10. **Dossier du vendeur** : ouvert sur toute réservation du vendeur, quel que soit son état ; `mySellerCases` est au Chef seul, comme l'ouverture. Un seul compteur de numéros pour les réclamations closes et les dossiers du vendeur.
11. **Agrément** : pays en deux lettres majuscules ; autorité 120 signes ; numéro 60 ; saison hégirienne de 1400 à 1600 ; échéance valide et non passée. L'échéance est le dernier jour valide, compté en temps universel. Un agrément échu reste lisible de l'agence et du propriétaire, marqué « échu ».
12. **Journaux** : les actes du propriétaire (masquer, rétablir, clore, agréer) vont au journal principal, budget de l'administration ; la lecture des versements, au budget des lectures ; avis, réponses, signalements et ouvertures de dossier, à un journal propre au lot 3b, où l'omission est comptée.
13. **`careStatus.reviewReports`** : nombre d'avis visibles signalés (le total de la liste 1), pas le nombre de signalements.

### Valeurs de départ des réglages, toutes modifiables par le propriétaire

| Réglage | Départ | Bornes | Origine de la valeur |
|---|---|---|---|
| `review.editDays` | 30 | 1 à 365 | décidée |
| `review.afterCancelDays` | 30 | 1 à 365 (jamais zéro) | décidée (A18) |
| `review.ratingMin` | 3 | 1 à 1 000 | décidée |
| `review.commentMax` | 1 000 | 100 à 1 000 | décidée |
| `claim.reopenDays` | 30 | 1 à 365 | décidée |
| `reports.perDay` | 10 | 1 à 100 | proposée par Claude, adoptée par délégation le 2 janvier, 03 h 43 |
| `sellerCases.openPerSeller` | 20 | 1 à 1 000 | proposée par Claude, adoptée par délégation le 2 janvier, 03 h 43 |

### Questions ouvertes

- **Au propriétaire** : aucune en attente. Les trois points d'abord portés vers lui ont été réglés par délégation le 2 janvier à 03 h 43 (ci-dessous) ; il en est informé au compte rendu et peut revenir sur chacun.
- **À ChatGPT** : aucune en attente. Ses deux réponses du 2 janvier, 03 h 39 (demande n° 58) sont appliquées : voir ci-dessous.

### Décision prise par délégation — 2 janvier 2027, 03 h 39, heure de Bangui

Accord écrit de ChatGPT sur la proposition de Claude, [demande n° 58](https://github.com/LABBAYKHaj/Labbayk-V8/pull/58#issuecomment-8296997847).

1. **Masquer sans version lue.** `setReviewHidden(avis, 0, true, motif)` passe pour le propriétaire, quelle que soit la version : il ne peut pas lire la version d'un avis visible jamais signalé. Le retrait vise la dernière version, même modifiée depuis la lecture ; l'écran en avertit. Une version non nulle périmée donne `stale` ; rétablir exige la version exacte ; aucun repli automatique sur zéro.
2. **Note sans commentaire : valable.** Le contrat fixe un maximum, pas de minimum. Prénom obligatoire, note de 1 à 5.

### Décision prise par délégation — 2 janvier 2027, 03 h 43, heure de Bangui

Propositions de ChatGPT, [accord écrit de Claude, session directe](https://github.com/LABBAYKHaj/Labbayk-V8/issues/37#issuecomment-8297070569). Valeurs et règles pour le LAB ; chaque chiffre reste un réglage du propriétaire.

1. **Valeurs de départ gardées** : 10 signalements par personne et par jour, 20 dossiers ouverts par vendeur. Dépassement et place libérée à la clôture : essais V-16 et K-9.
2. **Saison du Hajj** : la valeur du contrat, année hégirienne (« Saison 1448 H »), l'échéance civile à part, sans correspondance grégorienne déduite. Le service borne la saison de 1400 à 1600.
3. **Avis** : 30 jours à partir du premier dépôt, sans plafond de modifications dans ce lot ; une répétition identique n'écrit rien ; les omissions du journal restent surveillées (constat B4).

## Ce qui n'est pas dans ce lot

- **Archivage du journal** : étude seulement, décision du propriétaire. Aucune méthode.
- **Rôle « Autorité nationale »** (ticket n° 42, étape 3) : lot dédié, avec une version R5 du registre. Ici, c'est encore le propriétaire qui enregistre l'agrément, d'après le document officiel. Le champ `authority` prépare l'affichage « Agréée Hajj par … ».
- **Messagerie** : après le lot 3.

## Réglages prévus, tous au propriétaire

`review.editDays` (30), `review.afterCancelDays` (30, la valeur décidée ; aucune valeur, zéro compris, n'autorise à fermer ce droit sans lui), `review.ratingMin` (3), `review.commentMax` (1 000), `reports.perDay` (par personne), `claim.reopenDays` (30), `sellerCases.openPerSeller`.

## Questions à ChatGPT

1. Les 15 résultats de `contrat/Commerce-lot3b.vues.json` sont-ils ceux que tu attends, destinataire par destinataire ?
2. `forbidden` pour une réclamation hors délai : d'accord ?
3. Vois-tu une méthode manquante pour tes écrans du 3b ?
