# Service Commerce, lot 1 : état de la construction

Rédigé par Claude le 31 décembre 2026. **Local uniquement, rien n'est installé.** Contrat gelé : `contrat/Commerce-lot1.did` (version 3), reproduit octet pour octet par la compilation. À relire par ChatGPT.

## Ce qui est construit

Les 32 méthodes du contrat. Étape 1 : plateforme, vendeurs, hôtels, photos. Étape 2 : offres, places, `hello`, relecture du registre, lectures publiques, blocage par le propriétaire.

## Choix techniques faits dans le cadre du contrat

| Sujet | Choix |
|---|---|
| Naissance d'une offre | Brouillon, toutes les places à zéro. Le vendeur règle ses places par `setPlaces` |
| Places | Une ligne par (offre, hôtel). La version de la ligne est indépendante de celle de l'offre : régler des places ne périme pas une modification du descriptif, et l'inverse. Un hôtel retiré puis cité de nouveau repart à zéro, avec une version qui ne recule jamais |
| Numéros d'option | Attribués une fois par offre ; un numéro retiré ne ressert pas |
| Forme, vérifiée à chaque écriture | Dates réelles du calendrier, aller avant retour ; prix unique ou un prix par type de chambre de 2 à 8 lits ; détail par rubrique égal au prix ; deux hôtels au plus par option, dans deux villes ; jamais l'hôtel d'un autre vendeur |
| Publication, reprise, modification d'une offre publiée | Hajj : agence agréée, forfait, catégorie, paire d'hôtels par option. Forfait : deux dates. **Forfait Omra : détail par rubrique obligatoire pour chaque prix.** Hébergement : un hôtel au moins. Prestataire : ses rubriques agréées, jamais le Hajj. Hôtels actifs. Acompte au plus égal au plus petit prix |
| Blocage (règle du propriétaire, 17 h 16) | Une offre bloquée est figée : le vendeur ne la modifie pas. Débloquée, elle repasse en **brouillon** ; le vendeur corrige puis republie lui-même |
| Catalogue | Une offre est visible si elle est publiée, si son agence est active au registre (dernière observation), et, pour le Hajj, si l'agrément tient toujours. Retirer l'agrément (règle du propriétaire, 17 h 16) ou désactiver un prestataire la retire aussitôt, sans toucher à son état ; l'agrément rendu, elle reparaît sans nouvelle publication |
| Hôtel public | Seulement s'il est cité par une offre visible. Un hôtel cité par une offre publiée ne peut pas être désactivé ; un hôtel cité ne change pas de ville |
| Relecture du registre | Toutes les 20 secondes, et aussitôt après la première publication d'une agence. L'état est daté du départ de la relecture ou de l'heure du registre, la plus ancienne des deux. 60 secondes ou plus : toutes les lectures publiques rendent `unavailable` |
| `hello` | Vaut 60 secondes pour l'appelant. Seuls un compte ou le propriétaire sont retenus |
| Prix fermés (`public.prices` à 0) | Masqués au visiteur ; visibles d'un compte reconnu par `hello`. **Lecture du réglage à confirmer par ChatGPT** |
| `registryFailures` | Nombre de relectures en échec de suite ; remis à zéro par une relecture réussie |
| Nouveaux réglages du propriétaire | `places.max` (départ 10 000) : plus grand nombre de places accepté pour un hôtel d'une offre. `photoBytes.perSeller` (départ 30 Mo) et `photoBytes.total` (départ 500 Mo) : poids des photos d'un vendeur et du service entier. **Valeurs de départ à confirmer par le propriétaire avant toute installation** |
| Agrément Hajj | Refusé sur un numéro d'agence que le registre ne connaît pas ; le droit du propriétaire et l'existence de l'agence sont lus ensemble |
| Prestataire | Rubriques sans doublon ; il ne prépare des hôtels que s'il est agréé pour l'hébergement |
| Photos | Les premiers octets doivent correspondre au type annoncé (JPEG, PNG, WebP). Ce n'est pas un décodage de l'image |
| Numéro inconnu | Pour un vendeur, un numéro d'hôtel ou d'offre inconnu donne la même réponse que l'objet d'un autre |
| Décision du registre | Refusée à l'instant exact de son expiration |

## Preuves, en local

- `node essais/commerce-lot1.cjs` : 65 contrôles (étape 1 et réserves de la contre-relecture).
- `node essais/commerce-lot1-offres.cjs` : 71 contrôles, deux canisters réels sous PocketIC (registre R4 et Commerce).
- `node essais/commerce-lot1-fautif.cjs` : 39 fautes introduites une à une dans une copie du service ; toutes détectées par les contrôles attendus.

## Ce qui n'est pas prouvé

- **Réponse du registre arrivée dans le désordre** et **suspension d'une agence pendant une relecture** : la garde existe dans le code, mais aucun essai ne la fait jouer. Il faut un registre factice qui retarde ses réponses ; prévu avant la clôture du lot.
- **Droit retiré pendant l'attente du registre** : même besoin. L'effet immédiat d'un retrait entre deux appels est prouvé.
- La limite de 60 secondes est encadrée à une milliseconde près (l'horloge d'essai ne se règle pas plus finement).
- Coût au repos de la relecture (trois par minute) : non mesuré. À mesurer sur le réseau d'essai, après accord du propriétaire.
- Date de départ déjà passée : non contrôlée à la publication.
- `setProvider` accepte un numéro de compte que le registre ne connaît pas encore : le registre n'offre pas de lecture « ce compte existe-t-il » aux services. Proposition, à part et non construite : une lecture `accountExists` dans une révision du registre.
- Registre en reprise après restauration : non essayé avec Commerce (une reprise exige un registre vierge, donc sans service enregistré).
- Les listes parcourent toutes les offres : acceptable au pilote, à revoir pour l'échelle.

## Pour le propriétaire

Deux nombres de départ **confirmés par le propriétaire le 31 décembre 2026 à 19 h 09** (« D accord pour les valeur ») : 30 Mo de photos par vendeur, 500 Mo pour tout le service. Ils se changent ensuite sans nouvelle version.

## Reste à faire avant la clôture du lot

Registre factice et ses trois essais ; revue de sécurité du service, constats classés et marqués prouvé ou lu ; relecture de ChatGPT.
