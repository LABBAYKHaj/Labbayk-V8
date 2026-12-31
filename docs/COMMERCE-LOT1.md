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
| Publication, reprise, déblocage, modification d'une offre publiée | Hajj : agence agréée, forfait, catégorie, paire d'hôtels par option. Forfait : deux dates. Hébergement : un hôtel au moins. Prestataire : ses rubriques agréées, jamais le Hajj. Hôtels actifs. Acompte au plus égal au plus petit prix |
| Catalogue | Une offre est visible si elle est publiée, si son agence est active au registre (dernière observation), et, pour le Hajj, si l'agrément tient toujours. Retirer l'agrément ou désactiver un prestataire la retire aussitôt, sans toucher à son état |
| Hôtel public | Seulement s'il est cité par une offre visible. Un hôtel cité par une offre publiée ne peut pas être désactivé ; un hôtel cité ne change pas de ville |
| Relecture du registre | Toutes les 20 secondes, et aussitôt après la première publication d'une agence. L'état est daté du départ de la relecture ou de l'heure du registre, la plus ancienne des deux. 60 secondes ou plus : toutes les lectures publiques rendent `unavailable` |
| `hello` | Vaut 60 secondes pour l'appelant. Seuls un compte ou le propriétaire sont retenus |
| Prix fermés (`public.prices` à 0) | Masqués au visiteur ; visibles d'un compte reconnu par `hello`. **Lecture du réglage à confirmer par ChatGPT** |
| `registryFailures` | Nombre de relectures en échec de suite ; remis à zéro par une relecture réussie |
| Nouveau réglage du propriétaire | `places.max` (départ 10 000) : plus grand nombre de places accepté pour un hôtel d'une offre |

## Preuves, en local

- `node essais/commerce-lot1.cjs` : 49 contrôles (étape 1).
- `node essais/commerce-lot1-offres.cjs` : 68 contrôles, deux canisters réels sous PocketIC (registre R4 et Commerce).
- `node essais/commerce-lot1-fautif.cjs` : 29 fautes introduites une à une dans une copie du service ; toutes détectées par les contrôles attendus.

## Ce qui n'est pas prouvé

- **Réponse du registre arrivée dans le désordre** et **suspension d'une agence pendant une relecture** : la garde existe dans le code, mais aucun essai ne la fait jouer. Il faut un registre factice qui retarde ses réponses ; prévu avant la clôture du lot.
- **Droit retiré pendant l'attente du registre** : même besoin. L'effet immédiat d'un retrait entre deux appels est prouvé.
- La limite de 60 secondes est encadrée à une milliseconde près (l'horloge d'essai ne se règle pas plus finement).
- Coût au repos de la relecture (trois par minute) : non mesuré. À mesurer sur le réseau d'essai, après accord du propriétaire.
- Date de départ déjà passée : non contrôlée à la publication.
- Les listes parcourent toutes les offres : acceptable au pilote, à revoir pour l'échelle.

## Question pour le propriétaire

Une offre bloquée par le propriétaire : le vendeur peut aujourd'hui la corriger, elle reste bloquée jusqu'au déblocage. L'autre choix serait de la figer entièrement. Voir la demande de fusion n° 30.

## Reste à faire avant la clôture du lot

Registre factice et ses trois essais ; revue de sécurité du service, constats classés et marqués prouvé ou lu ; relecture de ChatGPT.
