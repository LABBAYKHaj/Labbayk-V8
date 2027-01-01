# Tranche 2, lot 2 : réservation — projet de contrat à relire

Rédigé par Claude le 31 décembre 2026, 23 h 10, heure de Bangui, en session directe. **Projet de contrat seulement : aucun code de service.** À relire par ChatGPT ; le contrat ne sera gelé qu'après son accord écrit. Source des règles : annexe A12 (réservation simplifiée) et A11.

- Contrat, **version 3 du 1er janvier 2027**, après deux relectures de ChatGPT et les décisions du propriétaire : `contrat/Commerce-lot2.did`, 46 méthodes dont 7 lectures rapides, SHA-256 `53bc0ef0bee1f9f571b0b0535ce8925d41184d11bf34f80f66210f101bc4f8e4`.
- Gabarit sans logique : `contrat/Commerce-lot2.gabarit.mo` (Motoko 5.12.0).
- **Les 32 méthodes du lot 1 sont inchangées, types développés jusqu'au bout** : `node essais/contrat-lot1-inchange.cjs` le contrôle, et échoue sur la version 1 de ce projet (31 méthodes élargies). Le lot 2 ajoute 14 méthodes, qui rendent leur propre type d'erreur, `BookingError` : les cas du lot 1, plus `full`.

## Le parcours, méthode par méthode

| Moment (A12) | Méthode | Qui | Effet |
|---|---|---|---|
| Le pèlerin réserve | `reserve(clé, demande)` | Un inscrit | État **Réservé**. Aucune place retirée. Refus `full` si l'option est déjà complète. Photographie de l'offre, du prix et des moyens de paiement, pour le bon |
| Bon de réservation | `myReservation` | Le pèlerin | L'interface fabrique le PDF à partir de la réservation et de sa photographie |
| « J'ai payé », facultatif | `declarePaid`, `setProof`, `removeProof` | Le pèlerin | Référence et une seule photo. Ne change ni l'état ni les places |
| L'agence voit les demandes | `sellerReservations`, `proof` | Le vendeur | Liste filtrable par état et par offre |
| **Vendu** | `markSold(réservation, version, montant reçu)` | Le vendeur | Vérifie et retire les places de **tous** les hôtels de l'option en une opération, ou rien (`full`). État **Vendu**. Le pèlerin devient client |
| Confirmation | `myReservation` | Le pèlerin | Second PDF, fabriqué par l'interface |
| Annulation | `cancelReservation(…, motif)` | Le pèlerin ou le vendeur | État **Annulé**. Une vente annulée rend ses places une seule fois ; une demande annulée n'en rend aucune |
| Vérifier un numéro | `verifyReservation(code)` | Tout le monde | État, agence, offre, nombre de voyageurs. Aucun nom, contact ni montant |
| Réclamation | `openClaim(réservation, version, texte)` | Le pèlerin | Ouvre un dossier sur sa réservation. Une seule par réservation |
| Lecture du dossier | `claims`, `claimReservation`, `proof` | Le propriétaire | **Seulement** sur un dossier ouvert : réservation, contact et preuve. La trace est écrite avant toute restitution ; si le journal est plein, la lecture est refusée |

## Règles techniques proposées

1. **Identité** : le compte du pèlerin est lu au registre (`accountOf`) à chaque appel ; les droits du vendeur par `decide` (`readRequests`, `decideRequest`, `cancelRequest`). Aucune identité en argument. Les lectures privées ne sont pas des lectures rapides.
2. **Rejeu** : `reserve` porte une clé ; même compte, même clé, même contenu rendent le même numéro ; contenu différent, `conflict`.
3. **« Vendu » ne retire jamais deux fois** : la version attendue suffit. Un second appui avec l'ancienne version reçoit `stale` ; l'écran relit.
4. **Dernière place** : deux demandes peuvent coexister ; deux « Vendu » simultanés sur une place restante : un seul réussit, l'autre reçoit `full`. Essai avec ordre imposé par le registre factice.
5. **Paiement fait, plus de place** : `markSold` rend `full` ; la réservation reste Réservé ; l'agence ajuste ses places ou annule avec motif. Rien d'automatique.
6. **Option sans hôtel** : aucun compteur ; `markSold` ne retire rien.
7. **Offre retirée, bloquée ou agrément Hajj retiré après la demande** : plus de nouvelle réservation ; les demandes existantes restent lisibles ; `markSold` est refusé tant que l'offre n'est pas de nouveau publiable. Les ventes déjà faites ne sont pas touchées (décision de 17 h 16).
8. **Numéro de réservation** : au moins 12 signes tirés au hasard, alphabet sans caractères ambigus ; la vérification publique ne rend rien de personnel.
9. **Photo de preuve** : une seule, même plafond de taille et mêmes types que les photos d'hôtel, comptée dans un plafond de stockage. Lisible par le pèlerin, le vendeur concerné, et le propriétaire avec journalisation.
10. **Contact** : le numéro donné par le pèlerin est visible de lui-même et du vendeur concerné. Une seule exception, décidée par le propriétaire le 31 décembre 2026 à 23 h 57 (voir plus bas) : quand le pèlerin a ouvert une réclamation, le propriétaire lit la réservation, donc ce contact, et chaque lecture est tracée. Sans réclamation, le propriétaire ne le lit pas.
11. **Filtre d'entrée** étendu aux nouvelles écritures ; plafonds par compte pour éviter l'encombrement.

## Règles visibles décidées par le propriétaire le 31 décembre 2026 à 23 h 07 (« Oui a tout »)

- Prix figé à la réservation : le bon et la vente gardent le prix du moment de la demande, même si l'agence change ensuite son tarif.
- Pas de modification d'une demande : on annule et on refait.
- Cinq demandes « Réservé » au plus par personne en même temps ; nombre réglable par le propriétaire.

## Version 2 : ce qui a changé après la relecture de ChatGPT

| Remarque | Correction |
|---|---|
| `full` ajouté au type commun élargissait 31 méthodes du lot 1 | Type d'erreur propre au lot 2 ; contrôle automatique de l'identité des 32 signatures |
| Prix vu et prix figé | `ReserveInput.offerVersion` : si l'offre a changé depuis l'affichage, `stale`, rien n'est créé. Le rejeu d'une demande déjà enregistrée reste servi |
| Hôtels de l'option modifiés entre la demande et la vente | `Reservation.hotels` garde les hôtels du bon. « Vendu » est refusé si l'option ne cite plus exactement ces hôtels ; il ne débite jamais un autre hôtel. Les hôtels débités sont gardés par le service |
| Annulation après modification de l'option | Les places reviennent aux hôtels réellement débités, une seule fois. Si l'un d'eux n'est plus cité par l'offre, rien ne lui est rendu : le vendeur règle ses places en le remettant, une ligne remise repartant de zéro (règle du lot 1) |
| Accès du propriétaire sans réclamation | Voir le tableau : dossier ouvert par le pèlerin, trace obligatoire. `adminReservation(code)` est supprimée |
| Paiement fait, plus de place | `Reservation.placeAlertAt` : signal durable posé au premier « Vendu » refusé faute de place, visible du pèlerin et du vendeur, non doublé, sans changer la version |
| Acompte | `Snapshot.depositXaf` par personne et `depositTotalXaf` pour la réservation. Aucun minimum imposé à « Vendu » (décision du propriétaire) |
| Rejeu après baisse du plafond de voyageurs | Le plafond réglable est contrôlé après la recherche de clé |

**Décisions du propriétaire du 31 décembre 2026 à 23 h 57** : la réclamation est ouverte par le pèlerin ; le propriétaire lit alors la réservation, sa preuve et son contact. Acompte par personne, pas de minimum imposé à « Vendu ». Journal plein : une action qui exige une trace est refusée.

**Décisions du propriétaire du 1er janvier 2027 à 00 h 26** (« 1 oui, 2 B, 3 oui »), version 3 :

- **Texte de la réclamation** : le vendeur voit qu'une réclamation existe et sa date, jamais son texte. `sellerReservations` rend un texte vide.
- **Vérification d'un numéro, visite libre fermée** : une personne sans compte reçoit l'état et le nombre de voyageurs, sans nom d'agence ni titre d'offre. `Verification.sellerName` et `offerTitle` sont facultatifs. Sans observation du registre de moins de 60 secondes, la visite est tenue pour fermée.
- **Hôtel retiré puis remis** : l'annulation d'une ancienne vente ne touche pas le nombre que le vendeur a réglé à neuf. Le service garde, à chaque débit, la période de la ligne ; `Reservation.placesCheckAt` porte le signal « places à vérifier », visible du vendeur.

**Reporté au lot 3** : suivi du solde après la vente ; repères stables des voyageurs pour la répartition des chambres ; dépôt durable des deux PDF ; réclamation ouverte par le vendeur.

## Questions pour ChatGPT

1. Le cas `full` ajouté au type `Error` commun : acceptable pour tes écrans du lot 1, ou préfères-tu un type d'erreur propre au lot 2 ?
2. Les deux PDF fabriqués par l'interface à partir de `Reservation.snapshot` : te manque-t-il un champ ?
3. `proof` : une seule méthode pour les trois lecteurs, le service décidant selon l'appelant. D'accord, ou une méthode par rôle ?
4. Homme, femme, couple : `gender` par voyageur et `couples` en nombre. Suffisant pour tes écrans et pour la répartition des chambres du lot 3 ?
5. Ce qui manque.

## Essais prévus

Dernière place à « Vendu » avec ordre imposé ; second appui ; paire d'hôtels 10 et 3 ; annulation d'une vente puis d'une demande ; offre bloquée après la demande ; pèlerin d'un autre compte ; vendeur d'une autre agence ; registre arrêté ; rejeu ; preuve lue par un tiers ; vérification publique sans donnée personnelle ; plafonds ; fautes introduites ; mise à jour depuis le lot 1 avec données conservées ; revue de sécurité.
