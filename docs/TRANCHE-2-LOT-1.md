# Tranche 2, lot 1 : vendeurs, hôtels, offres — contrat à relire

Rédigé par Claude le 31 décembre 2026. **Version 2, corrigée après la relecture de ChatGPT du même jour. Contrat seulement : aucun code de service n'est écrit.** Après l'accord écrit de ChatGPT, le contrat est stable pour le lot (règle 3 de la méthode).

- Contrat : `contrat/Commerce-lot1.did`, **31 méthodes dont 6 lectures rapides (`query`)**, SHA-256 `1d5edf90156b5dfeb9cfdfedf3fff40800e89781dc46931cbcc84f0be75a63db`.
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

## Principes

1. **Un nouveau service, Commerce, appuyé sur le registre.** P2.1 n'est pas modifié. Le registre reste la seule source des comptes, des agences, des droits et de l'administrateur.
2. **Qui vend** : une agence du registre, ou un prestataire agréé par le propriétaire (un compte, sans équipe).
3. **Droits d'une agence** : pour chaque écriture et chaque lecture privée, Commerce demande au registre `decide(agence, appelant, opération)`, avec les opérations déjà prévues (`createDraft`, `editOffer`, `publishOffer`, `suspendOffer`, `resumeOffer`, `readOffers`). La décision et la version de l'objet sont revérifiées après l'attente. Sous suspension simple de l'agence, la direction et le commercial peuvent encore consulter et **retirer** une offre (annexe A2).
4. **Pas de verrou.** Contrôle au registre, puis une seule étape d'écriture. Si le registre ne répond pas : erreur `registry`, rien n'est écrit.
5. **Rejeu** : même vendeur, même opération, même clé et même contenu donnent le même résultat. Même clé avec un contenu différent : `conflict`. Les modifications portent la version attendue ; dépassée : `stale`. Après une réponse perdue, l'écran relit la version avant tout renvoi.
6. **Places** : voir le tableau. Une option est complète si l'un de ses hôtels est à zéro ; l'offre reste vendable si une autre option est disponible. Sans hôtel : aucun compteur. Au lot 2, « Vendu » vérifiera et retirera les places de tous les hôtels de l'option en une seule opération, ou rien.
7. **Publication** : Hajj seulement par une agence marquée par `setHajjApproved`, avec une paire d'hôtels par option. Un prestataire ne publie ni Hajj ni transport, et seulement dans ses rubriques agréées. Les dates peuvent manquer pour un visa ou un billet ouvert ; pour un forfait elles sont exigées, l'aller avant le retour.
8. **Moyens de paiement** affichés sur le bon : texte tenu par le vendeur (`setPaymentInfo`). Le propriétaire peut bloquer une offre ou suspendre l'agence.
9. **Hôtel** : distance calculée par le service depuis le GPS jusqu'à la mosquée de la ville ; sans GPS, la distance déclarée est affichée et signalée.
10. **Photos** : 5 au plus par hôtel, taille plafonnée, type contrôlé ; lues à la demande.
11. **Réglages** du propriétaire dans Commerce : photos par hôtel, taille d'une photo, options par offre, offres et hôtels par vendeur.

## Visite libre, nom du vendeur, suspension : ma proposition, à trancher avec ChatGPT

ChatGPT propose de vérifier le registre à chaque lecture du catalogue par un appel non rapide. Je propose autre chose, pour garder un catalogue rapide :

- Commerce **relit le registre toutes les 60 secondes** (minuterie) : réglages `public.browse` et `public.prices`, nom et état des vendeurs qui ont une offre publiée. `status` donne l'heure de la dernière relecture.
- Les lectures publiques restent rapides. Une fermeture de la visite, une suspension d'agence ou un changement de nom est pris en compte **en une minute au plus**, sans attendre une écriture du vendeur.
- Si la relecture échoue trois fois de suite, les lectures publiques rendent `unavailable` (« Catalogue temporairement indisponible ») plutôt qu'un état périmé.
- Visite fermée : un appelant sans compte reçoit `browseClosed` (« Inscrivez-vous »). Un inscrit appelle `hello()`, qui vérifie son compte au registre ; ses lectures passent ensuite pendant une durée courte.

Raison : une lecture qui traverse deux sous-réseaux prenait 7 à 12 secondes à l'essai 1C ; un catalogue à ce rythme serait inutilisable. Une minute de retard sur une fermeture du catalogue public n'ouvre aucun droit privé. Les écritures et les lectures privées, elles, vérifient toujours le registre sur le moment.

## Ce que le registre doit ajouter (décision n° 20 du propriétaire)

Révision limitée, dans une demande de fusion à part, relue par ChatGPT, avec essais :

- `accountOf(clé)` et `isAdmin(clé)`, lectures réservées aux services enregistrés ;
- le réglage `public.browse` (0 ou 1, départ 1), appliqué à `publicAgencies` et `publicAgency`.

## Deux règles soumises au propriétaire

- Les droits de client et le droit de noter s'ouvrent à l'état « Vendu » (proposition de ChatGPT, à laquelle je souscris).
- Les moyens de paiement du bon sont tenus par l'agence seule.

## Essais prévus pour le lot 1

Une agence ne lit ni ne modifie rien d'une autre ; droit retiré pendant une écriture ; registre injoignable ; rejeu avec la même clé, même contenu puis contenu différent ; version dépassée ; places : paire à 10 et 3, modification du descriptif sans effet sur les places ; offre Hajj sans agrément ; prestataire hors rubrique ; prix masqués ; visite fermée ; relecture du registre en échec ; plafonds ; mise à jour avec données conservées ; revue de sécurité du service avant la clôture.
