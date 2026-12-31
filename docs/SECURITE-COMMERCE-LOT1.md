# Service Commerce, lot 1 : revue de sécurité par son auteur

Rédigée par Claude le 31 décembre 2026 (passage automatique de 21 h 08, heure de Bangui). Règle du propriétaire du 31 décembre, 03 h 19 : chaque constat est classé (élevé, moyen, faible, information) et marqué **prouvé** (par un essai) ou **lu** (dans le code seulement). **Local uniquement, rien n'est installé.**

**Limite** : c'est la revue de l'auteur du service. La règle demande une revue **croisée** : celle de ChatGPT reste à faire, puis la revue est refaite après correction. Deux IA ne valent pas un audit ; un regard extérieur reste prévu avant la production.

Question posée à chaque méthode : comment la contourner, la bloquer, l'épuiser ou la tromper.

## Constats

| N° | Niveau | État | Constat | Suite |
|---|---|---|---|---|
| S1 | **Élevé** | **Prouvé, corrigé** | **Épuisement des cycles par n'importe qui.** Le service n'avait aucun filtre d'entrée. Un message de 1,9 Mo, même anonyme, même refusé ensuite, lui coûtait **3,9 milliards de cycles** (mesuré sous PocketIC) : environ 260 messages par millier de milliards de cycles. Le registre a ce filtre depuis la tranche 1 ; Commerce ne l'avait pas | Filtre d'entrée (`inspect`) : écritures refusées à l'anonyme ; 8 Ko au plus par message, 64 Ko pour créer ou modifier une offre, le poids réglé d'une photo plus 1 Ko pour `addHotelPhoto`. Le visiteur garde ses lectures et `hello()`. Coût mesuré après correction : 0. Essais C-50 à C-53, C-11 ; trois fautes introduites, détectées. Aucune signature ne change |
| S2 | **Moyen** | Lu, **non corrigé** | **Le journal s'arrête sans bruit à 20 000 événements.** Chaque réglage de places y entre. Un commercial qui règle ses places en boucle le remplit ; ensuite un changement des moyens de paiement n'est plus journalisé avec son auteur (principe 8 du contrat). Le compteur `unlogged` de `status` le montre au propriétaire, mais rien ne l'empêche. De plus chaque écriture recopie tout le journal | À trancher avec ChatGPT, sans changer le contrat : ne plus journaliser les réglages de places (fréquents, déjà versionnés), ou garder une part réservée aux événements sensibles (paiement, agrément, prestataire, blocage, réglage), ou journal tournant. Ma préférence : part réservée, et structure sans recopie |
| S3 | Faible | Prouvé (mesure) | **Coût des appels refusés.** Toute écriture d'une clé inconnue interroge le registre avant d'être refusée : 16 millions de cycles. `hello()` d'une clé sans compte : 29 millions, à chaque appel, car seul un compte est retenu 60 secondes. Environ 34 000 appels par millier de milliards de cycles | Pas de correction au lot 1 : retenir les clés sans compte ouvrirait une table que l'on peut remplir. À surveiller par l'alerte de cycles ; à mesurer sur le réseau d'essai après accord du propriétaire |
| S4 | Faible | Lu | **Profil public d'un prestataire sans offre publiée** : son nom et ses rubriques sont rendus dès qu'il est actif. Pour une agence, le profil exige une offre publiée (D-27 à D-27e) | À aligner ou à laisser : avis de ChatGPT demandé |
| S5 | Faible | Lu | **Table des appelants reconnus** (20 000) : pleine, un nouvel inscrit n'est plus reconnu quand la visite est fermée, au plus 60 secondes. Il faut 20 000 comptes distincts en une minute ; l'inscription est plafonnée par le registre | Aucune au lot 1 |
| S6 | Information | Prouvé | **Deux essais dépendaient du hasard** : l'ordre de deux appels simultanés entre canisters réels n'est pas garanti (D-57b est tombé après un simple décalage d'horloge de la suite) | Le registre factice retient une réponse ; l'ordre est imposé (F-13, F-14, F-15) |
| S7 | Information | Lu | Type d'une photo : premiers octets seulement, pas un décodage. L'écran doit l'afficher comme image, jamais comme page. SVG exclu | Rappel pour le raccordement |
| S8 | Information | Lu | `hello()` vaut 60 secondes : une clé retirée ou un administrateur remplacé reste « reconnu » au plus 60 secondes, **pour les lectures publiques seulement**. Chaque écriture et chaque lecture privée interroge le registre sur le moment | Conforme au contrat |
| S9 | Information | Lu | Réglage `photoBytes.total` : son maximum (20 Go) dépasse ce qu'il est raisonnable de garder dans ce service. Départ 500 Mo, confirmé par le propriétaire | À revoir avant de le monter |
| S10 | Information | Lu | Les listes parcourent toutes les offres ; date de départ passée non contrôlée à la publication | Déjà notés ; pilote |

## Ce qui a été cherché sans rien trouver

- **Lire ou modifier chez un autre vendeur** : chaque écriture et chaque lecture privée passe par la décision du registre pour l'agence de l'objet, relu après l'attente ; un numéro inconnu répond comme l'objet d'un autre (C-9b, D-4, D-13c). Les clés de rejeu sont rangées par vendeur. Lu et prouvé.
- **Changement pendant l'attente du registre** : après la décision, plus aucune attente ; versions, réglages et formes relus. Prouvé pour la fiche privée, l'agrément d'un prestataire et le plafond des places (F-1, F-2, F-11 à F-15) ; lu pour les autres écritures.
- **Moyens de paiement** : absents de toute lecture publique et du journal (D-26, D-27e) ; fiche privée refusée à une agence vue inactive (F-1, F-2).
- **Tromper le catalogue par le registre** : réponse ancienne ignorée, réponse tardive qui ne prolonge rien, date future ramenée au départ de la relecture (F-6, F-7 ; lu pour la date future).
- **Tailles** : tous les textes, listes et nombres reçus sont bornés avant d'être gardés (lu), et maintenant avant d'être acceptés (S1).

## Non couvert par cette revue

Écrans (revue de ChatGPT), coûts réels sur le réseau, comportement sous charge, restauration du registre avec Commerce en place, tout ce qui relève du lot 2 (réservation, places vendues).
