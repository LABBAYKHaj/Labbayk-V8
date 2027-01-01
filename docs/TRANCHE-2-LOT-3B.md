# Tranche 2, lot 3b : projet de contrat, version 1

Rédigé par Claude le 1er janvier 2027, session directe. **Projet à relire par ChatGPT : rien n'est gelé, aucun code de service.** Le lot 3b s'ajoute au lot 3a gelé sans rien y changer. Production NO-GO.

## Contrat

- `contrat/Commerce-lot3b.did`, **93 méthodes dont 13 lectures rapides**, SHA-256 `1e84a0f5cdbc5e8f04c650946b5636f12ac3219b32dfb39c1d2826e824b2a5a9`. Gabarit sans logique : `contrat/Commerce-lot3b.gabarit.mo` (Motoko 5.12.0).
- **69 méthodes des lots 1, 2 et 3a inchangées, 24 ajoutées.** Contrôle : `node essais/contrat-lot3a-inchange.cjs`, et `--fautif` (7 contrats fautifs détectés, dont 4 sur les vues par destinataire).
- Un type d'erreur propre, `CareError` ; `Error`, `BookingError` et `TrackError` ne bougent pas.

## Ce que le lot contient, et la décision du propriétaire qui le fonde

| Sujet | Méthodes | Fondement |
|---|---|---|
| Avis du pèlerin | `postReview`, `myReview` | Un avis par réservation vendue, possible dès « Vendu », note de 1 à 5, 1 000 signes, modifiable 30 jours ; gardé après l'annulation ; premier avis possible pendant les 30 jours qui suivent l'annulation d'une vente (A18) |
| Réponse de l'agence | `sellerReviews`, `replyReview` | Une seule réponse. L'agence ne masque ni ne supprime |
| Signalement et modération | `reportReview`, `reviewReports`, `setReviewHidden` | Tout inscrit signale, une fois par avis ; le propriétaire masque ou rétablit avec trace ; masquer passe toujours, rétablir exige la trace (A15) |
| Note affichée | `publicReviews`, `sellerRating`, `offerRating` | Moyenne et nombre à partir de 3 avis visibles (réglage) ; soumis à la visite libre |
| Clôture d'une réclamation | `closeClaim`, `closedClaims`, `myClosedClaims`, `sellerClosedClaims` | Conclusion écrite du propriétaire, lisible du pèlerin et de l'agence ; la clôture libère la photo de preuve (1er janvier, 10 h 50) ; une réclamation close ne se rouvre pas, une nouvelle reste possible 30 jours |
| Versements sous réclamation | `claimLedger` | Le propriétaire ne lit les versements que sous réclamation ouverte du pèlerin, chaque lecture tracée |
| Réclamation du vendeur | `openSellerCase`, `mySellerCases`, `sellerCases`, `closeSellerCase`, `caseNotices` | Dossier séparé ; le pèlerin voit seulement qu'elle existe et sa date (A18) |
| Agrément Hajj | `setHajjApproval`, `sellerHajjApproval`, `hajjApproval` | Décision stratégique du 1er janvier, 16 h 23 (ticket n° 42), étape 2 : pays, autorité, numéro, saison, échéance |
| Suivi du propriétaire | `careStatus` | Compteurs, sans donnée personnelle |

## Qui voit quoi

| Donnée | Pèlerin auteur | Agence | Propriétaire | Public |
|---|---|---|---|---|
| Avis : note, commentaire, prénom affiché, réponse | oui | oui | s'il est signalé | s'il est visible |
| Réservation et compte de l'auteur d'un avis | la sienne | **non** | **non** | non |
| État « masqué » d'un avis | oui | oui | oui | non |
| Texte d'une réclamation close du pèlerin | oui | **non** | **non**, la lecture cesse à la clôture | non |
| Conclusion d'une réclamation | oui | oui | oui | non |
| Texte d'une réclamation du vendeur | **non** : existence et date | oui | oui | non |
| Agrément Hajj : autorité, pays, numéro, saison, échéance | oui | oui | oui | oui, s'il est en cours |

Ces lignes sont vérifiées sur le fichier du contrat par le contrôle automatique : un champ en trop le fait échouer.

## Choix techniques faits ici, à discuter

1. **L'agence ne reçoit pas la réservation de l'auteur d'un avis.** L'avis porte l'offre, pas le dossier : une agence ne peut pas relier mécaniquement un avis à un client. Elle peut parfois le deviner ; le contrat ne l'y aide pas.
2. **Après la clôture, le propriétaire ne relit plus le texte du pèlerin.** Il garde sa propre conclusion. C'est la lecture la plus stricte de « la lecture exceptionnelle cesse à la clôture ».
3. **Accorder l'agrément Hajj passe par `setHajjApproval`, avec les données du document officiel.** L'ancienne méthode `setHajjApproved` garde sa signature gelée : elle reste le **retrait**, jamais empêché ; pour accorder, elle rendrait `invalid("approval")`. Sa signature ne change pas, son comportement oui : à valider.
4. **Agrément échu** : même effet qu'un retrait. Les offres Hajj quittent le catalogue, les ventes faites ne sont pas touchées (décision du 31 décembre, 17 h 16). `hajjApproved` du profil devient faux.
5. **Réclamation du vendeur** : ouverte par le chef (`manageTeam`) ou par le prestataire lui-même.
6. **Nouvelle réclamation après clôture** : elle passe par `openClaim` du lot 2, inchangée ; au-delà de 30 jours après la clôture, cette méthode rend son refus existant. Aucune signature gelée n'est touchée.

## Ce qui n'est pas dans ce lot

- **Archivage du journal** : étude seulement, décision du propriétaire. Aucune méthode.
- **Rôle « Autorité nationale »** (ticket n° 42, étape 3) : lot dédié, avec une version R5 du registre. Ici, c'est encore le propriétaire qui enregistre l'agrément, d'après le document officiel. Le champ `authority` prépare l'affichage « Agréée Hajj par … ».
- **Messagerie** : après le lot 3.

## Réglages prévus, tous au propriétaire

`review.editDays` (30), `review.afterCancelDays` (30, la valeur décidée ; aucune valeur, zéro compris, n'autorise à fermer ce droit sans lui), `review.ratingMin` (3), `review.commentMax` (1 000), `reports.perDay` (par personne), `claim.reopenDays` (30), `sellerCases.openPerSeller`.

## Questions à ChatGPT

1. Les vues par destinataire te paraissent-elles complètes ? En particulier `ReviewReport` pour le propriétaire.
2. Le point 3 (comportement de `setHajjApproved` pour accorder) : d'accord, ou préfères-tu la laisser accorder sans détails tant qu'aucun agrément détaillé n'existe ?
3. Vois-tu une méthode manquante pour tes écrans du 3b ?
