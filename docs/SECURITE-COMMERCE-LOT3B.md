# Service Commerce, lot 3b (avis, réclamations, agrément Hajj) : revue de sécurité par son auteur

Rédigée par Claude le 2 janvier 2027 (passage automatique de 02 h 43, heure de Bangui), sur la branche `commerce-lot3b`. Règle du propriétaire du 31 décembre, 03 h 19 : chaque constat est classé (élevé, moyen, faible, information) et marqué **prouvé** (par un essai exécuté) ou **lu** (dans le code seulement). **Local uniquement, PocketIC, données fictives. Rien n'est installé.**

**Limite** : c'est la revue de l'auteur. La règle demande une revue **croisée** : celle de ChatGPT reste à faire, puis la revue est refaite après correction. Deux IA ne valent pas un audit.

Question posée à chaque méthode : comment la contourner, la bloquer, l'épuiser ou la tromper.

**Résultat en une phrase** : aucun constat élevé trouvé par l'auteur ; trois constats moyens corrigés avec leur essai (B1, B2, et B3 sur accord écrit de ChatGPT) ; des faiblesses d'encombrement lent et des points d'information.

## Ce qui est prouvé

Essais : `essais/commerce-lot3b.cjs` (V), `essais/commerce-lot3b-dossiers.cjs` (R, K, H, Z), `essais/commerce-lot3b-journal.cjs` (Y).

| Sujet | Essais |
|---|---|
| Un pèlerin ne lit ni n'écrit rien sur la réservation d'un autre : avis, droit de réclamer, dossiers clos, avis de dossier vendeur | V-1, V-2, R-1, R-7, K-3 |
| L'agence reçoit l'avis sans réservation, compte, numéro public ni nom de voyageur ; une autre agence ne lit rien | V-7 |
| Un avis exige une réservation vendue ; un seul par réservation ; délais de modification et d'après annulation appliqués, et le droit lu dit la même chose que l'écriture | V-1 à V-6, V-27 à V-31 |
| L'agence répond une seule fois, avec le droit de décider ; elle ne masque pas et ne lit pas la modération | V-8, V-9 |
| Signalement : inscrit seulement, une fois par avis, nombre par jour réglé ; il ne change pas la version de l'avis | V-14 à V-16 |
| Modération : deux listes ; contenu d'un avis masqué jamais signalé non rendu ; ni compte ni réservation de l'auteur ou des signalants | V-17, V-20, V-21 |
| Un avis masqué sort de la liste publique et de la moyenne ; pas de note sous le seuil réglé | V-11 à V-13, V-19, V-26 |
| Visite libre fermée, agence suspendue, prestataire sans offre publiée : ni avis ni note publics | V-24, V-25, V-25b |
| Clôture d'une réclamation : propriétaire seul, version exigée ; la lecture du dossier, de la preuve et des versements cesse ; le verrou de la preuve tombe | R-2, R-4, R-5, R-10 |
| Après la clôture, ni l'agence ni le propriétaire ne reçoivent le texte du pèlerin | R-6 |
| Versements lus par le propriétaire seulement sous réclamation ouverte du pèlerin | R-2, R-3, K-6 |
| Nouvelle réclamation : permise 30 jours après la dernière clôture, refusée ensuite, et le droit lu le dit d'avance | R-8, R-9, R-11 |
| Dossier du vendeur : Chef seul ou prestataire lui-même ; rejeu reconnu ; nombre ouvert limité ; il n'ouvre aucune lecture au propriétaire | K-1, K-2, K-4, K-6, K-9, K-10 |
| Le pèlerin ne reçoit qu'une date par dossier vendeur, identique avant et après la clôture | K-3, K-8 |
| Agrément : une voie pour accorder, une pour retirer, un compteur ; l'ancienne voie n'accorde plus rien | H-1, H-3, H-6, H-8, H-9 |
| Agrément retiré ou échu : offre Hajj hors catalogue, profil « non agréée », « Vendu » refusé, demande gardée et annulable, ventes faites et Omra intactes | H-6, H-7, H-11, H-12 |
| Journal plein : rétablir, clore, enregistrer un agrément refusés sans effet partiel ; masquer et retirer passent ; lectures des versements bornées | Y-3 à Y-9 |
| Le journal du lot 3b, plein, ne prive ni « Vendu » ni le propriétaire de leurs traces ; chaque omission est comptée | Y-1, Y-2 |
| Mise à jour du service : rien de perdu | V-32, Z-2 |
| Fautes introduites : 85, chacune doit faire tomber les contrôles attendus | `essais/commerce-lot3b-fautif.cjs` — résultat écrit dans la demande de fusion |

## Constats

| N° | Niveau | État | Constat | Suite |
|---|---|---|---|---|
| B1 | **Moyen** | **Prouvé, corrigé** (H-7b, faute 69) | « Vendu » ne regardait que le genre actuel de l'offre. Un vendeur sans agrément en cours pouvait changer son offre Hajj en Omra, puis vendre une demande réservée comme Hajj | Corrigé : le genre est lu sur le bon figé **et** sur l'offre. L'essai échoue sans la correction |
| B2 | **Moyen** | **Prouvé, corrigé** (V-25b, faute 78) | Les avis et la note d'un prestataire restaient publics sans aucune offre publiée, alors que son profil public l'exige (décision du 31 décembre, 22 h 57) | Corrigé : même règle que le profil. Pour une agence, la règle vient déjà de la relecture du registre, qui ne suit que les agences ayant une offre publiée |
| B2b | Moyen | **Prouvé, corrigé** (V-25c, H-9b, fautes 82 et 85) — trouvé par ChatGPT à la lecture | Pour une agence, les avis, les notes et l'agrément publics suivaient l'observation du registre, vieille de 20 secondes au plus : dernière offre retirée, ils restaient lisibles quelques secondes alors que le profil était déjà fermé | Corrigé : même règle que le profil, offre publiée lue à l'instant |
| B2c | Faible | **Prouvé, corrigé** (V-25c, K-5b, fautes 83 et 84) — trouvé par ChatGPT à la lecture | Le repère des pages d'avis publics et des dossiers des vendeurs ne changeait pas quand la visibilité d'un vendeur ou l'état d'une réservation changeait entre deux pages | Corrigé : le repère suit aussi les offres, les réservations et l'observation du registre |
| B3 | Moyen | **Prouvé, corrigé** (V-22b, Y-4, fautes 80 et 81), sur accord écrit de ChatGPT | Pour masquer un avis visible jamais signalé, le propriétaire ne peut pas lire sa version : `PublicReview` n'en porte pas et la liste 1 ne montre que les avis signalés. `setReviewHidden` refuse alors une version devinée à tort. Le retrait de sûreté « passe toujours » pour le journal, pas pour la version | Corrigé sans changer un type : pour masquer seulement, `expected = 0` vaut « sans version lue » et vise la dernière version. Une version non nulle périmée reste refusée ; rétablir exige la version exacte ; le double masquage est sans second effet |
| B4 | Faible | Lu | **Un pèlerin peut modifier son avis sans limite** pendant 30 jours : chaque changement écrit une ligne au journal du lot 3b (20 000 lignes). Plein, les avis passent encore, mais les omissions gonflent l'alerte du propriétaire | Une répétition identique n'écrit rien (V-6). Décision par délégation du 2 janvier, 03 h 43 : pas de plafond de modifications dans ce lot ; **la surveillance reste** : le compteur d'omissions (`status().unlogged`) est l'alerte du propriétaire |
| B5 | Faible | Lu | **Chaîne de réclamations** : chaque clôture rouvre 30 jours de droit ; une nouvelle réclamation rouvre la lecture du propriétaire sur la réservation. Un pèlerin peut enchaîner, au prix du travail du propriétaire | C'est la règle décidée (« une nouvelle reste possible 30 jours »). À surveiller par `careStatus` |
| B6 | Faible | Lu | **Avis de dossiers vendeur non paginés** : `caseNotices` rend toutes les dates d'une réservation. Borné par le réglage des dossiers ouverts (20) et par les clôtures du propriétaire, pas par un plafond dur | Acceptable au volume attendu ; plafond à ajouter si le réglage est relevé |
| B7 | Faible | Lu | **Lectures qui parcourent tout** : listes d'avis, notes et compteurs relisent tous les avis à chaque appel | Sans effet au volume de l'essai ; index par vendeur et par offre à prévoir avant un grand volume |
| B8 | Faible | Lu | La version de la réservation, exigée par `closeClaim`, avance aussi par les gestes du pèlerin et du vendeur (annuler, corriger une référence) : ils peuvent faire échouer une clôture une fois, le propriétaire relit et recommence | Gestes bornés (annulation unique, 5 corrections) ; pas de blocage durable |
| B9 | Information | Lu | L'agence ne reçoit pas la réservation de l'auteur, mais la date de l'avis et l'offre peuvent la laisser deviner quand il y a peu de ventes | Limite du contrat, connue |
| B10 | Information | Lu | Le prénom d'affichage est libre : il peut imiter une autorité ou une autre personne | Modération ; le service ne le tire jamais d'un nom de voyageur |
| B11 | Information | Lu | Un avis rétabli garde ses signalements : il reste dans la liste 1. Le contrat n'a pas de geste « signalements traités » | À discuter pour un lot ultérieur |
| B12 | Information | Lu | L'échéance d'un agrément se compte en temps universel : à Bangui, l'agrément tombe à 1 h du matin le lendemain du dernier jour | Écrit dans le document du lot |
| B13 | Information | Prouvé (R-3) | La lecture des versements par le propriétaire reprend, comme toute première lecture, le montant saisi à « Vendu » en ligne de versement avec son reçu | Même mécanisme que pour le vendeur et le pèlerin (lot 3a) |
| B14 | Information | Lu | Le texte d'une réclamation close reste gardé pour le pèlerin, sans durée | Archivage : hors lot, décision du propriétaire |
| B15 | Information | Lu | Le texte d'un dossier vendeur est lu par le propriétaire : un vendeur peut y écrire des données du pèlerin | Inhérent au dossier ; rappel à faire dans l'écran |

## Ce que le premier rejeu des fautes a montré

Le premier rejeu sur GitHub (tête `40e5188`) a laissé passer quatre fautes. Aucune ne venait d'un défaut du service : c'étaient **quatre essais trop faibles**, réparés, et chaque faute est maintenant détectée (rejouée en local).

| Faute | Pourquoi elle passait | Réparation |
|---|---|---|
| Lot 3b, n° 11 : le délai de modification d'un avis repart à chaque modification | L'essai ne modifiait l'avis que le premier jour | V-29 et V-31 : un avis modifié au 29e jour est refusé au 31e |
| Lot 3b, n° 75 : clore un dossier vendeur sans trace, journal plein | L'essai s'arrêtait sur une erreur de lecture avant d'afficher son échec | Y-7 relit le dossier dans les deux listes |
| Lot 1, n° 6 : agrément posé sur une agence qui n'existe pas | L'essai C-29b passe maintenant par la nouvelle voie ; la faute visait l'ancienne méthode, qui ne fait plus que retirer | C-29b prouve aussi le **retrait** refusé sur une agence inconnue ; l'octroi est couvert par la faute n° 60 du lot 3b |
| Lot 2, n° 50 : agrément écrit sur un droit du propriétaire lu depuis plus de 60 secondes | L'essai W-29 passe maintenant par la nouvelle voie d'octroi ; la faute visait l'ancienne méthode | W-29b prouve le **retrait** tardif refusé ; une faute nouvelle (lot 3b, n° 79) vise l'octroi tardif, détectée par W-29 |

## Non couvert par cette revue

- **Attentes du registre propres au lot 3b** : les méthodes passent par les mêmes contrôles de fraîcheur que les lots précédents (`asAdmin`, `asSeller`, `asAccount`), prouvés par leurs essais d'attente ; l'octroi et le retrait d'agrément tardifs sont rejoués par W-29 et W-29b. Aucun essai d'attente n'a été écrit méthode par méthode pour le 3b : **lu, non prouvé**.
- **Mise à jour depuis le module du lot 3a** : il n'existe pas de module 3a gelé au dépôt. La mise à jour depuis le lot 2 (M-1 à M-10) et la mise à jour sur place (V-32, Z-2) sont prouvées.
- **Les écrans** : revue de l'interface à part (demande n° 55).
- **Le réseau** : rien n'a été installé ; aucune mesure de cycles.
