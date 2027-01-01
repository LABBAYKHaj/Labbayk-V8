# Tranche 2, lot 1 : vendeurs, hôtels, offres — contrat à relire

Rédigé par Claude le 31 décembre 2026. **Version 3, corrigée après les deux relectures de ChatGPT du même jour. Contrat seulement : aucun code de service n'est écrit.** Après l'accord écrit de ChatGPT, le contrat est stable pour le lot (règle 3 de la méthode).

- Contrat : `contrat/Commerce-lot1.did`, **32 méthodes dont 6 lectures rapides (`query`)**, SHA-256 `99ad1d44a764f8dd8bc3ccfe530b232ca6d3aa699df8c82b0759b01e744c0270`.
- `contrat/Commerce-lot1.gabarit.mo` : gabarit sans logique qui produit ce fichier (Motoko 5.12.0) ; chaque méthode s'arrête avec « non construit ».

## Ce qui a changé depuis la version 1

| Remarque de ChatGPT | Correction |
|---|---|
| Un seul nombre de places pour une paire d'hôtels | **Une ligne de places par (offre, hôtel)**, `HotelPlaces`, partagée par toutes les options de l'offre qui citent cet hôtel. `setPlaces(offre, hôtel, version attendue, places)`. `OfferInput` ne porte aucune quantité : modifier le descriptif ne touche jamais les places |
| Prix obligatoire dans la vue publique | `PublicOption` et `PublicOffer` séparés : prix, détail et acompte absents quand `public.prices` est fermé ; `pricesShown` le dit. Jamais de zéro |
| Tarifs par rubrique et par type de chambre | `breakdown` (montant par rubrique, information) et `prices` (un prix par type de chambre, ou un prix unique) |
| Numéros d'option stables | `OptionInput.id` : absent pour une nouvelle option, sinon l'option existante garde son numéro |
| Version publique de l'offre | `PublicOffer.version` |
| Administrateur | Le registre seul fait autorité. Plus de paramètre `installer`. Commerce demande au registre si l'appelant est l'administrateur, à chaque appel du propriétaire |
| Lectures privées sans contrôle de droit | `sellerOffers`, `sellerHotels`, `sellerSheet`, `sellerHotelPhoto`, `adminOffers`, `providers`, `status` ne sont plus des lectures rapides : chaque appel vérifie le droit au registre |
| Offres bloquées introuvables | `adminOffers` avec filtre par état et par vendeur, motif et version compris |
| Versions attendues | Ajoutées à `setHajjApproved`, `setProvider`, `setSetting` |
| Repère de liste | `Page.anchor` : s'il change entre deux pages, l'écran reprend la liste |
| Photos de brouillon | `sellerHotelPhoto` |
| Nombre de méthodes | Corrigé : la version 1 en avait 28, pas 21 |
| **Version 3.** Réglage sans version | `Setting.version` ; `setSetting(clé, version attendue, valeur)` rend la nouvelle version. Le cas 0 → 1 → 0 est donc distingué |
| **Version 3.** Un seul détail tarifaire par offre | Le détail par rubrique appartient à **chaque prix** (`RoomPrice.breakdown`). S'il est fourni, sa somme doit égaler le prix. Il est masqué avec le prix |
| **Version 3.** Agence suspendue | `sellerOffersBrief` : numéro, titre, état et version seulement, sous le droit `safetyRead` du registre, pour retirer une offre. La liste complète reste fermée |
| **Version 3.** Moyens de paiement dans le profil public | Retirés de `SellerProfile`. Ils sont dans `SellerSheet` (lecture privée du vendeur) et ne seront montrés qu'au pèlerin qui réserve, sur son bon (lot 2) |

## Principes

1. **Un nouveau service, Commerce, appuyé sur le registre.** P2.1 n'est pas modifié. Le registre reste la seule source des comptes, des agences, des droits et de l'administrateur.
2. **Qui vend** : une agence du registre, ou un prestataire agréé par le propriétaire (un compte, sans équipe).
3. **Droits d'une agence** : pour chaque écriture et chaque lecture privée, Commerce demande au registre `decide(agence, appelant, opération)`, avec les opérations déjà prévues (`createDraft`, `editOffer`, `publishOffer`, `suspendOffer`, `resumeOffer`, `readOffers`). La décision et la version de l'objet sont revérifiées après l'attente. Sous suspension simple de l'agence, la direction et le commercial peuvent encore consulter et **retirer** une offre (annexe A2).
4. **Pas de verrou.** Contrôle au registre, puis une seule étape d'écriture. Si le registre ne répond pas : erreur `registry`, rien n'est écrit.
5. **Rejeu** : même vendeur, même opération, même clé et même contenu donnent le même résultat. Même clé avec un contenu différent : `conflict`. Les modifications portent la version attendue ; dépassée : `stale`. Après une réponse perdue, l'écran relit la version avant tout renvoi.
6. **Places** : voir le tableau. Une option est complète si l'un de ses hôtels est à zéro ; l'offre reste vendable si une autre option est disponible. Sans hôtel : aucun compteur. Au lot 2, « Vendu » vérifiera et retirera les places de tous les hôtels de l'option en une seule opération, ou rien.
7. **Publication** : Hajj seulement par une agence marquée par `setHajjApproved`, avec une paire d'hôtels par option. Un prestataire ne publie ni Hajj ni transport, et seulement dans ses rubriques agréées. Les dates peuvent manquer pour un visa ou un billet ouvert ; pour un forfait elles sont exigées, l'aller avant le retour.
8. **Moyens de paiement** affichés sur le bon : texte tenu par **la direction de l'agence seule** (décision du propriétaire, 15 h 30), ou par le prestataire lui-même pour ses propres offres. `setPaymentInfo` exige le droit de direction, vérifié au registre (opération `manageTeam`, réservée au chef), et chaque changement est journalisé avec son auteur : un employé ne peut pas remplacer le numéro de paiement. Jamais dans le profil public. Le propriétaire peut bloquer une offre ou suspendre l'agence.
9. **Hôtel** : distance calculée par le service depuis le GPS jusqu'à la mosquée de la ville ; sans GPS, la distance déclarée est affichée et signalée.
10. **Photos** : 5 au plus par hôtel, taille plafonnée, type contrôlé ; lues à la demande.
11. **Réglages** du propriétaire dans Commerce : photos par hôtel, taille d'une photo, options par offre, offres et hôtels par vendeur.

## Visite libre, nom du vendeur, suspension : convenu avec ChatGPT

Lectures publiques rapides, avec une **limite stricte de 60 secondes** :

- Commerce relit le registre avant l'échéance : réglages `public.browse` et `public.prices`, nom et état des vendeurs qui ont une offre publiée (lecture groupée).
- L'état est **daté du moment où le registre l'a observé**. Une erreur ou une réponse tardive ne prolonge jamais l'échéance. Une réponse arrivée dans le désordre, plus ancienne que l'état en place, est ignorée.
- **Chaque** lecture publique, photo et profil compris, rend `unavailable` (« Catalogue temporairement indisponible ») s'il n'existe pas d'observation valide de moins de 60 secondes, même si la minuterie a du retard.
- Trois relectures en échec de suite déclenchent seulement l'alerte technique (`registryFailures`, `registryFresh` dans `status`).
- `browseClosed` (« Inscrivez-vous ») est réservé à une fermeture connue, pour un appelant sans compte reconnu. Le résultat de `hello()` est lié à l'appelant, avec sa propre durée, indépendante de la relecture publique.
- Les écritures et les lectures privées interrogent toujours le registre sur le moment (annexe A2).

Essais : instants 59 s et 60 s ; réponse dans le désordre ; suspension d'une agence pendant une relecture.

## Ce que le registre doit ajouter (décision n° 20 du propriétaire)

Révision limitée, dans une demande de fusion à part, relue par ChatGPT, avec essais :

- `accountOf(clé)` et `isAdmin(clé)`, lectures réservées aux services enregistrés ;
- une lecture groupée du nom et de l'état de plusieurs agences, réservée aux services enregistrés, avec le numéro de séquence d'état du registre ;
- le réglage `public.browse` (0 ou 1, départ 1), appliqué à `publicAgencies` et `publicAgency`.

## Deux règles décidées par le propriétaire le 31 décembre 2026 à 15 h 30

- Les droits de client et le droit de noter s'ouvrent à l'état « Vendu ».
- Les moyens de paiement du bon sont tenus par l'agence seule.

## Règles décidées par le propriétaire le 31 décembre 2026 à 17 h 16

- **Déblocage d'une offre** : une offre débloquée par le propriétaire repasse en **brouillon**. L'agence corrige, puis republie elle-même.
- **Agrément Hajj retiré** : les offres Hajj déjà publiées de l'agence **disparaissent aussitôt du catalogue**. Les réservations déjà vendues ne sont pas touchées. Si l'agrément est rendu, les offres réapparaissent sans nouvelle publication, sauf si elles ont été suspendues ou bloquées entre-temps.

## Précisions d'essai demandées par ChatGPT au gel du contrat

- Forfait Omra : le détail par rubrique est obligatoire pour chaque prix, et sa somme égale le prix.
- `settings()` ne rend que les réglages de Commerce ; elle n'est pas soumise à l'expiration de 60 secondes et ne contient aucune donnée du registre.
- Une offre n'est pas complète tant qu'elle garde une option sans compteur.
- `setPaymentInfo` : chef de l'agence ou prestataire pour ses propres offres, revérifié après l'attente ; la valeur n'entre dans aucun journal.
- Essais entre canisters réels : service enregistré, inconnu, retiré.

## Essais prévus pour le lot 1

Une agence ne lit ni ne modifie rien d'une autre ; droit retiré pendant une écriture ; registre injoignable ; rejeu avec la même clé, même contenu puis contenu différent ; version dépassée ; places : paire à 10 et 3, modification du descriptif sans effet sur les places ; offre Hajj sans agrément ; prestataire hors rubrique ; prix masqués ; visite fermée ; relecture du registre en échec ; plafonds ; mise à jour avec données conservées ; revue de sécurité du service avant la clôture.
