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
| Blocage (règle du propriétaire, 17 h 16) | Une offre bloquée est figée : le vendeur ne la modifie pas et ne règle plus ses places. Débloquée, elle repasse en **brouillon** ; le vendeur corrige puis republie lui-même |
| Catalogue | Une offre est visible si elle est publiée, si son agence est active au registre (dernière observation), et, pour le Hajj, si l'agrément tient toujours. Retirer l'agrément (règle du propriétaire, 17 h 16) ou désactiver un prestataire la retire aussitôt, sans toucher à son état ; l'agrément rendu, elle reparaît sans nouvelle publication |
| Hôtel public | Seulement s'il est cité par une offre visible. Un hôtel cité par une offre publiée ne peut pas être désactivé ; un hôtel cité ne change pas de ville |
| Relecture du registre | Toutes les 20 secondes, et aussitôt après la première publication d'une agence. L'état est daté du départ de la relecture ou de l'heure du registre, la plus ancienne des deux. 60 secondes ou plus : toutes les lectures publiques rendent `unavailable` |
| `hello` | Vaut 60 secondes pour l'appelant. Seuls un compte ou le propriétaire sont retenus |
| Prix fermés (`public.prices` à 0) | Masqués au visiteur ; visibles d'un compte reconnu par `hello`. Lecture du réglage confirmée par ChatGPT |
| `registryFailures` | Nombre de relectures en échec de suite ; remis à zéro par une relecture réussie |
| Nouveaux réglages du propriétaire | `places.max` (départ 10 000) : plus grand nombre de places accepté pour un hôtel d'une offre. `photoBytes.perSeller` (départ 30 Mo) et `photoBytes.total` (départ 500 Mo) : poids des photos d'un vendeur et du service entier. Les deux plafonds de photos sont confirmés par le propriétaire (31 décembre 2026, 19 h 09) |
| Agrément Hajj | Refusé sur un numéro d'agence que le registre ne connaît pas ; le droit du propriétaire et l'existence de l'agence sont lus ensemble |
| Prestataire | Rubriques sans doublon ; il ne crée, ne modifie, ne réactive un hôtel et n'y ajoute une photo que s'il est agréé pour l'hébergement. Si cette rubrique lui est retirée, il peut encore désactiver un hôtel et retirer une photo |
| Prestataire et compte | **Décidé par le propriétaire le 31 décembre 2026 à 20 h 46** (« Je suis votre recomendation ») : une fiche de prestataire, active ou inactive, ne peut être créée que sur un compte qui existe déjà au registre. Aucune fiche dormante n'attend un futur titulaire. Désactiver une fiche en place reste toujours possible |
| Fiche privée du vendeur | Elle porte les moyens de paiement. Pour une agence, l'état est lu au registre d'abord et le droit en dernier ; une agence vue inactive par l'une des deux lectures n'a pas de fiche. La liste brève de sûreté reste ouverte |
| Plafond des places | Relu après l'attente du registre, juste avant l'écriture |
| Photos | Les premiers octets doivent correspondre au type annoncé (JPEG, PNG, WebP). Ce n'est pas un décodage de l'image |
| Numéro inconnu | Pour un vendeur, un numéro d'hôtel ou d'offre inconnu donne la même réponse que l'objet d'un autre |
| Décision du registre | Refusée à l'instant exact de son expiration |

## Preuves, en local

- `node essais/commerce-lot1.cjs` : 71 contrôles (étape 1 et réserves des contre-relectures).
- `node essais/commerce-lot1-offres.cjs` : 77 contrôles, deux canisters réels sous PocketIC (registre R4 et Commerce).
- `node essais/commerce-lot1-attente.cjs` : 13 contrôles, Commerce réel et **registre factice** (`essais/registre-factice/`, compilé par l'essai, jamais livré) qui change d'état entre deux réponses.
- `node essais/commerce-lot1-fautif.cjs` : 50 fautes introduites une à une dans une copie du service ; toutes détectées par les contrôles attendus.

## Contre-relecture de ChatGPT du 31 décembre, 19 h 12 : cinq observations

| Observation | Suite | Preuve |
|---|---|---|
| 1. Fiche privée rendue avec les moyens de paiement alors que l'agence est suspendue entre les deux lectures du registre | Corrigé | F-1, F-2 ; reproduit sur l'ancien code avec le registre factice |
| 2. Prestataire agréé sur un numéro de compte inconnu | Corrigé, avec la lecture `accountsExist` du registre (demande n° 31) | C-36b, C-36c, F-11, F-12 |
| 3. Rubrique hébergement retirée : hôtels encore modifiables | Corrigé | C-41c, C-41d, C-41e |
| 4. Plafond des places abaissé pendant l'attente | Corrigé | D-57b ; reproduit sur l'ancien code entre deux canisters réels |
| 5. Places réglables sur une offre bloquée | Corrigé | D-35b |

## Existence du compte d'un prestataire (31 décembre 2026, après la demande n° 31)

`setProvider` lit `accountsExist([compte])` au registre, puis le droit du propriétaire en dernier ; après lui, plus aucune attente, et la version est relue. Sans réponse positive du registre : `notFound`, rien n'est écrit, que la ligne demandée soit active ou non. Désactiver une ligne déjà en place ne fait pas cette lecture. Un appelant qui n'est pas le propriétaire reçoit `forbidden` dans tous les cas : il n'apprend pas si un compte existe. Aucune signature ne change ; le contrat du lot reste identique octet pour octet.

Essais : C-36b, C-36c, C-36d (registre réel) ; F-10, F-11, F-12 (registre factice : droit retiré pendant l'attente, désactivation sans lecture). Cinq fautes introduites de plus.

## Ce qui n'est pas prouvé

- **Droit retiré pendant l'attente du registre**, pour une écriture : après la décision du registre, une écriture ne fait plus aucune attente ; ce point est lu dans le code, sans essai dédié. Pour la fiche privée, il est prouvé (F-1).
- **Réponse du registre arrivée dans le désordre** : prouvé avec le registre factice (F-6, F-7). **Suspension pendant une relecture** : prouvé pour une suspension survenue juste après la réponse (F-9) ; l'agence reste alors visible au plus jusqu'à la relecture suivante, 20 secondes.
- La limite de 60 secondes est encadrée à une milliseconde près (l'horloge d'essai ne se règle pas plus finement).
- Coût au repos de la relecture (trois par minute) : non mesuré. À mesurer sur le réseau d'essai, après accord du propriétaire.
- Date de départ déjà passée : non contrôlée à la publication.
- Version d'une ligne de prestataire changée pendant l'attente de `setProvider` : lu dans le code (la version est relue après la dernière attente), sans essai dédié. Le droit du propriétaire retiré pendant cette attente est prouvé (F-11).
- Registre en reprise après restauration : non essayé avec Commerce (une reprise exige un registre vierge, donc sans service enregistré).
- Les listes parcourent toutes les offres : acceptable au pilote, à revoir pour l'échelle.

## Pour le propriétaire

Deux nombres de départ **confirmés par le propriétaire le 31 décembre 2026 à 19 h 09** (« D accord pour les valeur ») : 30 Mo de photos par vendeur, 500 Mo pour tout le service. Ils se changent ensuite sans nouvelle version.

## Reste à faire avant la clôture du lot

Revue de sécurité du service, constats classés et marqués prouvé ou lu ; relecture de ChatGPT.
