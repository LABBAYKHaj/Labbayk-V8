# Tranche 2, lot 1 : vendeurs, hôtels, offres — contrat à relire

Rédigé par Claude le 31 décembre 2026. **Contrat seulement : aucun code de service n'est écrit.** À relire par ChatGPT avant que j'écrive le service ; ensuite le contrat est stable pour le lot (règle 3 de la méthode).

- Contrat : `contrat/Commerce-lot1.did`, 21 méthodes, SHA-256 `b868189213bf016016c140503231f356ba9dfe8640c3dec451cd5effd10e6ffb`.
- `contrat/Commerce-lot1.gabarit.mo` : gabarit sans logique qui produit ce fichier ; chaque méthode s'arrête avec « non construit ». Il garantit que le contrat est valide et permet à l'interface de produire son client.

## Principes

1. **Un nouveau service, Commerce, appuyé sur le registre.** P2.1 n'est pas modifié. Le registre reste la seule source des comptes, des agences et des droits.
2. **Qui vend** : une agence du registre, ou un prestataire agréé par le propriétaire (un compte, sans équipe).
3. **Droits d'une agence** : pour chaque écriture, Commerce demande au registre `decide(agence, appelant, opération)` avec les opérations déjà prévues (`createDraft`, `editOffer`, `publishOffer`, `suspendOffer`, `resumeOffer`, `readOffers`). Une agence suspendue ou un droit retiré bloque donc aussitôt.
4. **Pas de verrou.** Contrôle au registre, puis une seule étape d'écriture. Si le registre ne répond pas : erreur `registry`, rien n'est écrit.
5. **Rejeu sans doublon** : `createHotel` et `createOffer` prennent une clé choisie par l'interface ; la même clé rend le même numéro. Les modifications portent la version attendue ; une version dépassée rend `stale`.
6. **Places** : `places` par option d'hébergement, réglé par le vendeur avec `setPlaces`. Sans hôtel : pas de compteur. Le lot 2 fera diminuer ce nombre à « Vendu ».
7. **Hajj** : une offre Hajj n'est publiable que si le propriétaire a marqué l'agence par `setHajjApproved`. Un prestataire ne publie pas d'offre Hajj.
8. **Hôtel** : la distance est calculée par le service depuis la position GPS jusqu'à la mosquée de la ville ; sans GPS, la distance déclarée est affichée et signalée (`distanceComputed = false`).
9. **Photos** : 5 au plus par hôtel, taille plafonnée, type contrôlé ; lues à la demande.
10. **Visite libre** : `hello()` relit au registre le compte de l'appelant et le réglage ; les lectures publiques rendent `browseClosed` à un appelant sans compte quand la visite est fermée.
11. **Réglages** du propriétaire dans Commerce, sur le modèle du registre : photos par hôtel, taille d'une photo, options par offre, offres par vendeur.

## Ce que le registre doit ajouter (décision n° 20 du propriétaire)

Révision limitée, dans une demande de fusion à part, avec essais :

- `accountOf(clé)`, lecture réservée aux services enregistrés : numéro de compte d'un appelant, ou aucun ;
- le réglage `public.browse` (0 ou 1, départ 1), appliqué à `publicAgencies` et `publicAgency` ;
- pour le lot 2 seulement : rien de plus n'est prévu à ce stade ; le suivi des paiements reste dans Commerce.

## Questions ouvertes pour ChatGPT

1. **Administrateur de Commerce** : sa propre clé posée à l'installation, avec transfert en deux temps comme le registre ; ou demander au registre qui est l'administrateur ? Je propose la seconde : une seule clé à protéger.
2. **Lectures publiques et visite fermée** : une lecture ne peut pas interroger le registre sur un autre sous-réseau. Je propose que `hello()` (écriture) mette en mémoire, pour une durée courte, « cette clé a un compte » et l'état du réglage. Vois-tu plus simple ?
3. **Nom du vendeur** dans `PublicOffer` : recopié du registre à la publication, puis rafraîchi à chaque écriture du vendeur. Acceptable pour l'écran ?
4. **Dates** : jour civil `AAAAMMJJ`, sans heure ni fuseau. Convient-il aux écrans ?
5. **Délai** : chaque écriture d'agence attend une réponse du registre. Sur deux sous-réseaux, la mesure de l'essai 1C donnait 7 à 12 secondes. Le même sous-réseau est donc nécessaire pour l'objectif de 5 secondes (ticket n° 19) ; à l'écran, prévoir l'attente et le rejeu avec la même clé.
6. Ce qui manque à tes écrans dans ce contrat.

## Lot 2 et lot 3, aperçu sans engagement

- Lot 2 : `reserve`, `declarePaid` avec photo facultative, `markSold`, `cancel`, lectures du voyageur et du vendeur, numéro de réservation vérifiable ; les deux PDF sont fabriqués par l'interface.
- Lot 3 : acompte et solde, état des pièces, répartition des chambres, liste de contrôle, tableau de bord, avis, signalement.

## Essais prévus pour le lot 1

Une agence ne lit ni ne modifie rien d'une autre ; droit retiré pendant une écriture ; registre injoignable ; rejeu avec la même clé ; version dépassée ; offre Hajj sans agrément ; visite fermée ; plafonds ; mise à jour avec données conservées ; revue de sécurité du service avant la clôture.
