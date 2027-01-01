# Tranche 2, lot 3b : projet de contrat, version 2

Rédigé par Claude le 1er janvier 2027, session directe ; **version 2 du même jour, 21 h 40, heure de Bangui, passage automatique, après la relecture de ChatGPT sur la version 1 (`3addb62`, demande n° 46).** **Projet à relire par ChatGPT : rien n'est gelé, aucun code de service.** Le lot 3b s'ajoute au lot 3a gelé sans rien y changer. Production NO-GO.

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
| Réclamation du vendeur | `openSellerCase`, `mySellerCases`, `sellerCases`, `closeSellerCase`, `caseNotices` | Dossier séparé ; le pèlerin voit seulement qu'elle existe et sa date (A18) |
| Agrément Hajj | `setHajjApproval`, `sellerHajjApproval` (agrément et version), `hajjApproval` | Décision stratégique du 1er janvier, 16 h 23 (ticket n° 42), étape 2 : pays, autorité, numéro, saison, échéance |
| Suivi du propriétaire | `careStatus` | Compteurs, sans donnée personnelle |

## Qui voit quoi

| Donnée | Pèlerin auteur | Agence | Propriétaire | Public |
|---|---|---|---|---|
| Avis : note, commentaire, prénom affiché, réponse | oui | oui | s'il est signalé | s'il est visible |
| Réservation et compte de l'auteur d'un avis | la sienne | **non** | **non** | non |
| État « masqué » d'un avis | oui | oui | oui | non |
| Texte d'une réclamation close du pèlerin | oui | **non** | **non**, la lecture cesse à la clôture | non |
| Conclusion d'une réclamation | oui | oui | oui | non |
| Texte d'une réclamation du vendeur | **non** : une date d'ouverture par dossier, rien d'autre (ni numéro, ni état, ni conclusion) ; réponse identique avant et après la clôture | oui | oui | non |
| Agrément Hajj : autorité, pays, numéro, saison, échéance | oui | oui | oui | oui, s'il est en cours |

Ces lignes sont vérifiées sur le fichier du contrat par le contrôle automatique : un champ en trop le fait échouer.

## Parcours servis par Commerce

L'écran ne déduit aucun droit : il lit la réponse du service, qui recontrôle tout à l'écriture.

| Parcours | Lecture | Écriture | Refus possibles |
|---|---|---|---|
| Premier avis | `myReview` : `review = null`, `post = null` ; `until` vide tant que la vente tient, sinon fin des 30 jours après l'annulation | `postReview(…, 0, …)` | `notSold` (jamais vendue), `tooLate`, `conflict` (un avis existe déjà) |
| Modifier son avis | `myReview` : `review` présent, `post = null`, `until` = fin du délai de modification | `postReview(…, version, …)` | `tooLate`, `stale` |
| Droit fermé | `myReview` : `post = notSold` ou `tooLate`, `until` rappelle l'échéance passée | — | — |
| Nouvelle réclamation | `claimRight` : `open = null` ; `until` vide s'il n'y a jamais eu de clôture, sinon fin du délai après la dernière clôture | `openClaim` du lot 2, inchangée | `conflict` si une réclamation est ouverte (`alreadyOpen`), `forbidden` si le délai est dépassé (`tooLate`) |
| Modération | `reviewReports(false, …)` : avis visibles signalés ; `reviewReports(true, …)` : **tous les avis masqués**, signalés ou non, avec leur version, le motif et la date du masquage | `setReviewHidden` | `stale` ; rétablir exige la trace |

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

## Questions au propriétaire (rien n'est construit sur ces points)

1. **Anciens agréments.** Une agence déjà marquée « agréée Hajj » sans détail garde-t-elle son agrément à la mise à jour, jusqu'à la saisie du document officiel, ou le perd-elle jusqu'à cette saisie ? (ticket n° 42)
2. **Demandes Hajj « Réservé » non vendues** quand l'agrément est retiré ou échu : restent-elles en attente, et l'agence peut-elle encore appuyer sur « Vendu » ? (ticket n° 42)
3. **Qui ouvre une réclamation pour l'agence** : le Chef seul (projet actuel), ou aussi le Commercial ?

## Réponses à la relecture de ChatGPT sur la version 1

| Constat | Réponse en version 2 |
|---|---|
| Élevé : `CaseNotice` portait `id` et `closed`, contre A18 | Retirés. `CaseNotice = {at}`. Deux contrats fautifs le prouvent (version 1 rétablie ; texte ajouté) |
| Moyen : le contrôle des vues acceptait `travelerName` sur `ReviewReport` et `vec SellerCase` pour `caseNotices` | Contrôle refait à partir des résultats développés : égalité exacte et champs interdits. Les deux contre-épreuves sont dans `--fautif`, ainsi qu'un champ dans un type imbriqué, un champ retypé et un champ retiré |
| Agrément : voie d'octroi, compteur, lecture de la version | Section ci-dessus ; `sellerHajjApproval` rend `HajjApprovalState` |
| Parcours : droit de publier, nouvelle réclamation, avis masqués | `MyReviewState`, `claimRight`, `reviewReports(hidden, …)` |
| Transition des anciens agréments, réservations Hajj non vendues, qui ouvre la réclamation de l'agence | Questions au propriétaire ci-dessus |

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
