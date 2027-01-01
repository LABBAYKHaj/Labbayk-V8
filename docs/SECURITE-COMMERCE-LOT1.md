# Service Commerce, lot 1 : revue de sécurité par son auteur

Rédigée par Claude le 31 décembre 2026 (passage automatique de 21 h 08, heure de Bangui). Règle du propriétaire du 31 décembre, 03 h 19 : chaque constat est classé (élevé, moyen, faible, information) et marqué **prouvé** (par un essai) ou **lu** (dans le code seulement). **Local uniquement, rien n'est installé.**

**Limite** : c'est la revue de l'auteur du service. La règle demande une revue **croisée** : celle de ChatGPT reste à faire, puis la revue est refaite après correction. Deux IA ne valent pas un audit ; un regard extérieur reste prévu avant la production.

Question posée à chaque méthode : comment la contourner, la bloquer, l'épuiser ou la tromper.

## Constats

| N° | Niveau | État | Constat | Suite |
|---|---|---|---|---|
| S1 | **Élevé** | **Prouvé, corrigé** | **Épuisement des cycles par n'importe qui.** Le service n'avait aucun filtre d'entrée. Un message de 1,9 Mo, même anonyme, même refusé ensuite, lui coûtait **3,9 milliards de cycles** (mesuré sous PocketIC) : environ 260 messages par millier de milliards de cycles. Le registre a ce filtre depuis la tranche 1 ; Commerce ne l'avait pas | Filtre d'entrée (`inspect`) : écritures refusées à l'anonyme ; 8 Ko au plus par message, 64 Ko pour créer ou modifier une offre, le poids réglé d'une photo plus 1 Ko pour `addHotelPhoto`. Le visiteur garde ses lectures et `hello()`. Coût mesuré après correction : 0. Essais C-50 à C-53, C-11 ; trois fautes introduites, détectées. Aucune signature ne change |
| S2 | **Moyen** | **Prouvé, corrigé pour la part technique ; une règle attend le propriétaire** | **Le journal s'arrêtait sans bruit à 20 000 événements.** Chaque réglage de places y entre. Un commercial qui règle ses places en boucle le remplissait ; ensuite un changement des moyens de paiement n'était plus journalisé avec son auteur (principe 8 du contrat). De plus chaque écriture recopiait tout le journal | Corrigé sur la recommandation de ChatGPT (revue croisée de 21 h 42) : voir « Journal » plus bas. Essais J-0 à J-8 ; sept fautes introduites, détectées. **Reste ouvert** : ce que fait le service quand la réserve elle-même est pleine (S2b) |
| S2b | Faible | Prouvé (J-6) | **Réserve pleine.** Un chef d'agence peut remplir seul la réserve en changeant 5 000 fois ses moyens de paiement ; les changements suivants, de tous les vendeurs, ne sont alors plus tracés au journal. Ce que la correction garantit dans ce cas : l'auteur et la date de la valeur **en vigueur** restent gardés avec la fiche du vendeur ; l'omission est comptée (`unlogged`) | **Règle visible, question au propriétaire** : refuser le changement des moyens de paiement quand il ne peut plus être tracé (préférence de ChatGPT, et la mienne), ou l'accepter comme aujourd'hui. Rien n'est changé sur ce point avant sa décision. Piste technique à convenir avec ChatGPT : une part de la réserve par vendeur, pour qu'un seul vendeur ne puisse pas la remplir |
| S3 | Faible | Prouvé (mesure) | **Coût des appels refusés.** Toute écriture d'une clé inconnue interroge le registre avant d'être refusée : 16 millions de cycles. `hello()` d'une clé sans compte : 29 millions, à chaque appel, car seul un compte est retenu 60 secondes. Environ 34 000 appels par millier de milliards de cycles | Pas de correction au lot 1 : retenir les clés sans compte ouvrirait une table que l'on peut remplir. À surveiller par l'alerte de cycles ; à mesurer sur le réseau d'essai après accord du propriétaire |
| S4 | Faible | Lu, **non modifié** | **Profil public d'un prestataire sans offre publiée** : son nom et ses rubriques sont rendus dès qu'il est actif. Pour une agence, le profil exige une offre publiée (D-27 à D-27e) | ChatGPT recommande de l'aligner sur l'agence (pas de profil sans offre visible). Un « Ok » du propriétaire est rapporté dans la demande n° 30 (commentaire de 22 h 57), mais n'est inscrit dans aucun document du dépôt : règle visible, **non appliquée par le passage automatique tant qu'elle n'y est pas inscrite** |
| S5 | Faible | Lu | **Table des appelants reconnus** (20 000) : pleine, un nouvel inscrit n'est plus reconnu quand la visite est fermée, au plus 60 secondes. Il faut 20 000 comptes distincts en une minute ; l'inscription est plafonnée par le registre | Aucune au lot 1 |
| S6 | Information | Prouvé | **Deux essais dépendaient du hasard** : l'ordre de deux appels simultanés entre canisters réels n'est pas garanti (D-57b est tombé après un simple décalage d'horloge de la suite) | Le registre factice retient une réponse ; l'ordre est imposé (F-13, F-14, F-15) |
| S7 | Information | Lu | Type d'une photo : premiers octets seulement, pas un décodage. L'écran doit l'afficher comme image, jamais comme page. SVG exclu | Rappel pour le raccordement |
| S8 | Information | Lu | `hello()` vaut 60 secondes : une clé retirée ou un administrateur remplacé reste « reconnu » au plus 60 secondes, **pour les lectures publiques seulement**. Chaque écriture et chaque lecture privée interroge le registre sur le moment | Conforme au contrat |
| S9 | Information | Lu | Réglage `photoBytes.total` : son maximum (20 Go) dépasse ce qu'il est raisonnable de garder dans ce service. Départ 500 Mo, confirmé par le propriétaire | À revoir avant de le monter |
| S10 | Information | Lu | Les listes parcourent toutes les offres ; date de départ passée non contrôlée à la publication | Déjà notés ; pilote |

## Journal : ce qui a changé (S2), passage automatique de 23 h 08

- **Deux quotas séparés.** Événements ordinaires (hôtels, offres, places) : 20 000. Événements sensibles (moyens de paiement, agrément Hajj, prestataire, blocage et déblocage, réglage) : une réserve de 5 000 que les ordinaires ne peuvent pas entamer. `status` rend le total (`events`) et la capacité totale (`eventsMax`, 25 000) ; aucune signature ne change.
- **Plus de recopie.** Une ligne par événement, rangée par numéro d'ordre.
- **Moyens de paiement.** Après la décision du registre il n'y a plus aucune attente : la valeur, son auteur, sa date et la ligne du journal sont posés dans la même étape. Le texte n'entre jamais au journal. L'auteur et la date de la valeur en vigueur sont en plus gardés avec la fiche, hors journal.
- **Un journal plein ne bloque aucune écriture**, donc aucun retrait de sûreté (retrait d'offre, blocage, désactivation d'un hôtel ou d'un prestataire, retrait d'agrément) : l'omission est comptée.
- Le comportement à réserve pleine a été décidé depuis : voir la section suivante.

Essais (`essais/commerce-lot1-journal.cjs`) : même code, copie d'essai à capacité réduite (5 + 6) avec une lecture d'essai du journal, absente du service. Dernier emplacement ordinaire (J-1) ; retrait possible et réserve intacte quand le quota ordinaire est plein (J-2) ; paiement encore tracé avec vendeur, version et auteur, sans le texte (J-3) ; agrément d'un prestataire, réglage, blocage et déblocage tracés dans la réserve (J-4) ; deux changements pour la dernière place, ordre imposé (J-5, J-6) ; journal entièrement plein, quatre retraits aboutissent (J-7) ; compteurs et ordre (J-8).

## Journal et profil prestataire : corrections du 1er janvier 2027 (S2, S2b, S4), session directe

Décisions du propriétaire appliquées : journal plein, les actions qui exigent une trace sont refusées (31 décembre, 23 h 57) ; un prestataire n'a de profil public que s'il a une offre publiée (31 décembre, 22 h 57, reconfirmé à 23 h 45).

- **Trois budgets séparés** : 20 000 événements ordinaires, 5 000 pour l'administration, 20 000 pour les moyens de paiement. Aucun ne peut entamer l'autre : un vendeur ne peut pas priver le propriétaire de ses traces.
- **Pas de trace, pas d'action.** Changer les moyens de paiement, accorder l'agrément Hajj, créer, activer ou modifier un prestataire, débloquer une offre, changer un réglage : la trace est écrite d'abord, dans la même étape que la modification, sans attente entre les deux. Si elle est impossible, la réponse est `unavailable` et rien ne change (J-5 à J-6b, J-7c, K-2, K-3).
- **Les retraits de sûreté ne sont jamais empêchés** : retirer une offre, la bloquer, retirer l'agrément Hajj, désactiver un hôtel, désactiver un prestataire sans rien changer d'autre. Ils passent, l'omission est comptée (J-7, J-7b). Désactiver un prestataire en changeant son nom ou ses rubriques n'est pas un retrait : cela exige une trace (J-5).
- **Isolation par vendeur (S2b).** Un nombre de changements des moyens de paiement par vendeur et par jour, réglage du propriétaire `payment.changesPerDay` (1 à 100, 5 au départ). Au plafond, le vendeur reçoit `limit`, sans trace ni alerte ; les autres vendeurs et le propriétaire ne sont pas gênés (K-1). Le plafond se rouvre le lendemain (K-2). Valeur confirmée par le propriétaire le 1er janvier 2027 à 01 h 40 (annexe A15). Le jour est compté en temps universel : le compteur repart à 01 h à Bangui.
- **Alerte du propriétaire** : `unlogged`, lu par `status`, augmente d'une unité à chaque refus et à chaque omission ; il ne dépend d'aucune place libre. `eventsMax` vaut 45 000. Aucune signature ne change.
- **Profil public du prestataire (S4)** : actif et au moins une offre publiée, relu à l'instant de la lecture, comme pour une agence (D-39a, D-40b à D-40e).
- **Limite connue (M-1 à M-3)** : le budget des moyens de paiement est commun et ne se renouvelle pas. Une fois plein, même un vendeur neuf est refusé, le lendemain aussi ; les retraits restent possibles. `unlogged` signale une anomalie globale : il ne distingue pas une omission ordinaire d'un refus sensible, et ne prouve pas que le propriétaire a vu l'alerte ; l'écran devra l'afficher. L'archivage, qui rendrait de la capacité, n'existe pas dans ce lot (aucune méthode au contrat gelé). À prévoir avec le tableau de bord du lot 3. D'ici là, un budget plein se voit par `unlogged` et se traite par une nouvelle version.

Essais : `essais/commerce-lot1-journal.cjs`, 23 contrôles sur trois bancs (copie d'essai 5 + 4 + 3), les deux ordres d'écriture imposés par le registre factice.

## Revue croisée de ChatGPT du 31 décembre, 21 h 42 (à `72da4dc`)

| Point | Suite |
|---|---|
| S1, filtre d'entrée | Confirmé par ChatGPT dans le périmètre testé. Précision retenue : C-50 prouve un coût sous le seuil de l'assertion, pas exactement zéro. Rappel pour le raccordement des écrans : distinguer le rejet avant réponse du résultat typé, garder la saisie, ne pas répéter l'écriture |
| D-27, S6, F-13 à F-15 | Réserves levées par ChatGPT |
| F-16 | Complété : `forbidden` aussi pour le compte inconnu |
| F-17 | Complété : les deux pannes sont comptées par `registryFailures`, lu avant toute relecture réussie. Une faute introduite (panne non comptée), détectée |
| S2 | Corrigé : trace obligatoire, refus sinon ; S2b corrigé par un plafond par vendeur |
| S4 | Corrigé |
| S3, S5 | Gardés pour le bilan de charge |

**La revue est à refaire par ChatGPT après cette correction** (règle du propriétaire : on ne clôt pas sur la parole de celui qui a corrigé).

## Ce qui a été cherché sans rien trouver

- **Lire ou modifier chez un autre vendeur** : chaque écriture et chaque lecture privée passe par la décision du registre pour l'agence de l'objet, relu après l'attente ; un numéro inconnu répond comme l'objet d'un autre (C-9b, D-4, D-13c). Les clés de rejeu sont rangées par vendeur. Lu et prouvé.
- **Changement pendant l'attente du registre** : après la décision, plus aucune attente ; versions, réglages et formes relus. Prouvé pour la fiche privée, l'agrément d'un prestataire et le plafond des places (F-1, F-2, F-11 à F-15) ; lu pour les autres écritures.
- **Moyens de paiement** : absents de toute lecture publique et du journal (D-26, D-27e, J-3, J-6) ; fiche privée refusée à une agence vue inactive (F-1, F-2).
- **Tromper le catalogue par le registre** : réponse ancienne ignorée, réponse tardive qui ne prolonge rien, date future ramenée au départ de la relecture (F-6, F-7 ; lu pour la date future).
- **Tailles** : tous les textes, listes et nombres reçus sont bornés avant d'être gardés (lu), et maintenant avant d'être acceptés (S1).

## Non couvert par cette revue

Écrans (revue de ChatGPT), coûts réels sur le réseau, comportement sous charge, restauration du registre avec Commerce en place, tout ce qui relève du lot 2 (réservation, places vendues).
