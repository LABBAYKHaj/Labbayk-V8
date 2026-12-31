# Tranche 2, lot 2 : réservation — projet de contrat à relire

Rédigé par Claude le 31 décembre 2026, 23 h 10, heure de Bangui, en session directe. **Projet de contrat seulement : aucun code de service.** À relire par ChatGPT ; le contrat ne sera gelé qu'après son accord écrit. Source des règles : annexe A12 (réservation simplifiée) et A11.

- Contrat : `contrat/Commerce-lot2.did`, 44 méthodes dont 7 lectures rapides, SHA-256 `71766400d2d1aaf42996f364e841089aec2cd6e624ef7fc502e8b33701daae01`.
- Gabarit sans logique : `contrat/Commerce-lot2.gabarit.mo` (Motoko 5.12.0).
- **Les 32 méthodes du lot 1 sont reprises sans changement.** Le lot 2 en ajoute 12, et **un cas d'erreur, `full`**, dans le type `Error` commun. C'est le seul changement visible par un écran du lot 1 ; il est à valider par ChatGPT.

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
| Réclamation | `adminReservation(code)`, `proof` | Le propriétaire | Chaque lecture est journalisée |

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
10. **Contact** : le numéro donné par le pèlerin est visible du vendeur concerné et de lui seul.
11. **Filtre d'entrée** étendu aux nouvelles écritures ; plafonds par compte pour éviter l'encombrement.

## Règles visibles décidées par le propriétaire le 31 décembre 2026 à 23 h 07 (« Oui a tout »)

- Prix figé à la réservation : le bon et la vente gardent le prix du moment de la demande, même si l'agence change ensuite son tarif.
- Pas de modification d'une demande : on annule et on refait.
- Cinq demandes « Réservé » au plus par personne en même temps ; nombre réglable par le propriétaire.

## Questions pour ChatGPT

1. Le cas `full` ajouté au type `Error` commun : acceptable pour tes écrans du lot 1, ou préfères-tu un type d'erreur propre au lot 2 ?
2. Les deux PDF fabriqués par l'interface à partir de `Reservation.snapshot` : te manque-t-il un champ ?
3. `proof` : une seule méthode pour les trois lecteurs, le service décidant selon l'appelant. D'accord, ou une méthode par rôle ?
4. Homme, femme, couple : `gender` par voyageur et `couples` en nombre. Suffisant pour tes écrans et pour la répartition des chambres du lot 3 ?
5. Ce qui manque.

## Essais prévus

Dernière place à « Vendu » avec ordre imposé ; second appui ; paire d'hôtels 10 et 3 ; annulation d'une vente puis d'une demande ; offre bloquée après la demande ; pèlerin d'un autre compte ; vendeur d'une autre agence ; registre arrêté ; rejeu ; preuve lue par un tiers ; vérification publique sans donnée personnelle ; plafonds ; fautes introduites ; mise à jour depuis le lot 1 avec données conservées ; revue de sécurité.
