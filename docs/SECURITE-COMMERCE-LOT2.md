# Service Commerce, lot 2 (réservation) : revue de sécurité par son auteur

Rédigée par Claude le 1er janvier 2027 (passage automatique de 03 h 08, heure de Bangui), sur `commerce-lot2` à `e31729b`. Règle du propriétaire du 31 décembre, 03 h 19 : chaque constat est classé (élevé, moyen, faible, information) et marqué **prouvé** (par un essai exécuté) ou **lu** (dans le code seulement). **Local uniquement, PocketIC, données fictives. Rien n'est installé. Le service et le contrat gelé ne sont pas modifiés par cette revue.**

**Limite** : c'est la revue de l'auteur du service. La règle demande une revue **croisée** : celle de ChatGPT reste à faire, puis la revue est refaite après correction. Deux IA ne valent pas un audit ; un regard extérieur reste prévu avant la production.

Question posée à chaque méthode du lot 2 : comment la contourner, la bloquer, l'épuiser ou la tromper.

**Résultat en une phrase** : aucun constat élevé ; personne ne lit ni ne modifie la réservation d'un autre. Les faiblesses trouvées sont des faiblesses d'**encombrement** : un simple inscrit peut remplir le journal, le stockage des preuves et la liste des réclamations du propriétaire, parce que rien ne limite ce qu'une même personne crée dans le temps.

Essais : `essais/securite-commerce-lot2.cjs` (18 contrôles, 26 secondes). Ce fichier **n'est pas dans `npm test`** : il montre des faiblesses ouvertes, pas une garantie. Chaque essai devra être retourné quand son constat sera corrigé.

## Constats

| N° | Niveau | État | Constat | Suite proposée |
|---|---|---|---|---|
| R1 | **Moyen** | **Prouvé** (R1-a à R1-d) | **Aucune limite à ce qu'un même inscrit crée dans le temps.** Le plafond de 5 ne compte que les demandes encore « Réservé ». Réserver, réclamer, annuler, recommencer : 12 tours de suite acceptés ; 12 réservations gardées, 12 réclamations dans la liste du propriétaire, 36 lignes de journal. Chaque tour garde pour toujours une réservation (jusqu'à 50 voyageurs), une clé de rejeu, un numéro public, un texte de réclamation de 1 000 signes. Rien ne s'efface | Un nombre de demandes créées par personne et par jour, **réglage du propriétaire**, sur le modèle du plafond des moyens de paiement (A15). Le refus est visible du pèlerin : règle à convenir avec ChatGPT, puis par délégation ou par le propriétaire |
| R2 | **Moyen** | **Prouvé** (R2-a à R2-c) | **Un pèlerin peut priver les ventes de leur trace.** « J'ai payé » se répète sans fin sur la même demande ; chaque appui est accepté et prend une ligne du journal ordinaire. Journal ordinaire plein (145 appuis sur la copie d'essai à 150 lignes, environ 20 000 sur le service réel) : la vente d'un **autre** pèlerin aboutit sans aucune ligne, ni « Vendu » ni retrait de places ; son annulation par l'agence non plus. La réservation garde les dates et « annulé par l'agence », **pas la clé de la personne qui a agi**. Au lot 1 ce journal n'était à la main que des vendeurs (S2) ; il l'est maintenant de tout inscrit | Deux pistes, qui se complètent. (a) Borner les appuis : « J'ai payé », preuve posée ou retirée, un nombre par réservation (réglage). (b) Garder dans la réservation elle-même la clé de l'auteur de la vente et de l'annulation, comme `paymentBy` au lot 1 : sans changer le contrat, par un champ interne. La question « une vente doit-elle être refusée quand sa trace est impossible ? » est une règle visible |
| R3 | **Moyen** | **Prouvé** (R3-a, R3-b) | **Le stockage des preuves n'a pas de part par personne.** Une preuve reste comptée après l'annulation de sa demande. Un inscrit seul atteint le plafond total (3 preuves de 300 Ko pour un plafond d'essai de 1 Mo ; environ 1 700 tours pour les 500 Mo de départ) ; un **autre** pèlerin reçoit alors `limit` pour la sienne. Les photos d'hôtel ont une part par vendeur (`photoBytes.perSeller`), les preuves n'en ont pas | Une part par compte (réglage), et la limite R1 qui ralentit les tours. Effacer la preuve à l'annulation d'une simple demande serait une règle visible (la preuve peut servir à une réclamation) : à convenir |
| R4 | Faible | **Prouvé** (R4) | **La preuve change après la vente.** Après « Vendu », le pèlerin remplace sa photo, puis la retire : l'agence ne retrouve plus la pièce sur laquelle elle a vendu (`notFound`). Rien n'indique à l'agence que la pièce a changé, sinon la version de la réservation | Figer la preuve à « Vendu » (ni remplacement ni retrait) : **règle visible**, à convenir avec ChatGPT. Le droit du pèlerin de retirer une pièce le concernant est l'argument contraire |
| R5 | Faible | **Prouvé** (R5) | **Le filtre d'entrée compte des octets, les limites de texte comptent des signes.** Un groupe de 50, noms de 80 signes, note de 500 signes : accepté en lettres latines, **rejeté par le filtre en lettres arabes** (deux octets par signe, message de plus de 8 Ko), sans réponse typée. Sans effet aux réglages de départ (10 voyageurs) ; apparaît si le propriétaire monte `travelers.max` vers son maximum | Technique : porter la limite du filtre pour `reserve` à la taille maximale réelle d'une demande valide (environ 19 Ko avec des signes de 4 octets), ou compter les limites de texte en octets. Rappel pour l'écran : un rejet du filtre n'est pas une réponse typée |
| R6 | Faible | **Prouvé** (R6) | **L'annulation d'une vente peut dépasser `places.max`.** Vente de 1, ligne réglée ensuite au maximum par le vendeur, vente annulée : la ligne vaut le maximum plus 1 | Au retour, ne pas dépasser le réglage et poser le signal « places à vérifier » pour la part non rendue. **Ce n'est pas seulement technique** (rectifié le 1er janvier, 06 h 08, après l'avis de ChatGPT) : plafonner change le retour exact des places décidé en A12. Règle visible, en attente du propriétaire |
| R7 | Faible | **Prouvé** (mesure) | **Coût d'un `reserve` refusé.** Une clé sans compte paie 24 millions de cycles par appel, contre 16 pour une lecture refusée (le chiffre de 40 écrit d'abord était faux : la mesure comptait aussi une lecture de l'offre faite par l'essai lui-même ; corrigé le 1er janvier, 04 h 08) : le numéro est tiré au hasard **avant** de savoir si l'appelant a un compte. Même nature que S3 du lot 1 | Technique : lire le compte d'abord, tirer le numéro ensuite. Les contrôles restent tous après la dernière attente |
| R8 | **Moyen** | Lu, déjà signalé (n° 34, message de 03 h 05, point 6) | **Les lectures du propriétaire usent le budget de l'administration** (5 000 lignes, jamais rendues). Chaque ouverture de la liste des réclamations prend une ligne ; `proof` prend sa ligne avant de savoir si une preuve existe. Budget plein : le propriétaire ne peut plus lire une réclamation, ni régler, agréer ou débloquer. Avec R1, un inscrit peut multiplier les dossiers que le propriétaire doit ouvrir | Quatrième budget réservé aux lectures (proposé), ou archivage au lot 3. Avis de ChatGPT attendu |
| R9 | Information | Lu | **Vérification publique d'un numéro** : réponse d'une lecture rapide, donc non certifiée par le réseau ; suffisante pour un contrôle courant, pas pour une preuve. Le numéro : 12 signes sur 32, tirage sans biais (256 est multiple de 32), environ 10^18 possibilités ; la lecture ne rend ni nom, ni contact, ni montant (L-37) | Rappel pour l'écran et pour le plan de production |
| R10 | Information | Lu | **Les listes parcourent toutes les réservations**, et `reserve` aussi (pour compter les demandes ouvertes d'un compte). Le coût de chaque appel grandit avec le nombre total de réservations ; avec R1, un inscrit peut le faire grandir | À traiter avec R1 ; index par compte et par vendeur au bilan de charge |
| R11 | Information | Lu | **Données gardées.** Une demande annulée garde pour toujours contact, noms des voyageurs, note et preuve. L'agence voit le numéro de compte interne du pèlerin (`account`). Aucune durée de conservation n'est décidée | Question pour le propriétaire **avant la production**, pas pour ce lot |
| R13 | **Moyen** | Lu par ChatGPT (contre-lecture de 04 h 43 UTC), **prouvé** et corrigé le 1er janvier, 06 h 08 (W-22 à W-30) | **Une autorisation individuelle n'avait pas d'échéance.** Les réponses du registre sur le compte d'une personne (`accountOf`) et sur le droit du propriétaire (`isAdmin`) ne portent pas de date limite, et le service ne comptait pas le temps écoulé depuis le départ de la vérification. Une réponse arrivée tard (registre lent) servait encore : réservation créée, numéro d'un rejeu rendu, dossier de réclamation ou preuve restitués, agrément Hajj écrit. La règle des 60 secondes (annexes A1 et A2) n'était tenue que pour le catalogue et pour les décisions d'agence, qui portent leur propre échéance | Corrigé : voir plus bas |
| R12 | Information | Prouvé (L-26, existant) | **Le pèlerin annule seul une vente** et les places reviennent. C'est la règle décidée (A12) ; rappelée ici parce qu'elle permet à un client de défaire une vente sans l'agence | Aucune : décision du propriétaire |

## Corrections du 1er janvier 2027, 04 h 08 (après la revue croisée de ChatGPT de 02 h 41 UTC)

Seulement ce qui est technique et convenu par écrit avec ChatGPT. **Contrat gelé inchangé** (`53bc0ef0…`, 46 méthodes). Aucune règle visible n'est ajoutée : aucun refus nouveau pour le pèlerin ni pour l'agence.

| Constat | Ce qui change | Contrôles (échouent sur l'ancien code) |
|---|---|---|
| R5 | Le filtre d'entrée a une borne propre à `reserve` : 19 272 octets, soit la plus grande demande valide écrite avec des signes de 4 octets (mesurée : 18 710). Elle ne dépend pas du réglage en vigueur, pour qu'un rejeu déjà enregistré reste servi. Les autres méthodes gardent 8 192 | L-53 à L-53e ; 3 fautes |
| R7 | `reserve` lit le compte au registre **avant** de tirer le numéro. Une clé sans compte : 16 millions de cycles par refus, comme une lecture refusée (24 avant). La clé de rejeu et l'offre restent vérifiées après la dernière attente | L-54, W-18 à W-21 ; 2 fautes |
| R2, partie interne | La clé de la personne qui vend et de celle qui annule est gardée avec la réservation, dans la même étape que le changement d'état, donc même journal ordinaire plein. Aucune méthode du contrat ne la rend ; elle est conservée à la mise à jour | J-11 à J-13b ; 3 fautes |
| R8 | Quatrième budget du journal, réservé aux **lectures** du propriétaire (liste des réclamations, dossier, preuve) : 20 000 lignes, à part des 5 000 de ses actes. Lire ne peut plus l'empêcher de régler, agréer ou débloquer, et l'inverse. `eventsMax` passe de 45 000 à 65 000. Pour la preuve : droit et réclamation, puis présence de la pièce, puis trace, puis restitution ; une pièce absente ne prend aucune ligne | J-2b à J-10b, J-14 à J-15 ; 6 fautes |

**Le chiffre de 20 000 lectures est une hypothèse de départ**, pas une mesure : une ligne de journal pèse de l'ordre de 100 à 200 octets, soit quelques Mo pour 20 000. Ce budget ne se renouvelle pas plus que les autres avant l'archivage (lot 3).

**Restent ouverts, en attente d'une décision du propriétaire sur la règle visible** : R1 (nombre de demandes par personne et par jour), R2 (nombre d'appuis par réservation ; refuser ou non une vente sans trace), R3 (part de stockage par compte), R4 (preuve figée à « Vendu »), R6 (retour de places plafonné, qui touche à A12). R9 à R12 : information.

**Non fait dans ce passage** : distinguer un rejeu identique d'une modification effective pour « J'ai payé » et pour la photo (demandé par ChatGPT) ; cela va avec le plafond de R2.

## Corrections du 1er janvier 2027, 06 h 08 (après la contre-lecture de ChatGPT de 04 h 43 UTC)

Technique seulement. **Contrat gelé inchangé** (`53bc0ef0…`, 46 méthodes). Module : `466ca48c…`.

| Point | Ce qui change | Contrôles (échouent sur l'ancien code) |
|---|---|---|
| R13, fraîcheur de l'autorisation individuelle | Le service compte 60 secondes **depuis le départ** de chaque vérification sans échéance (`accountOf`, `isAdmin`). Une réponse arrivée 60 secondes ou plus après ce départ ne vaut rien : erreur `registry` (« vérification indisponible »), rien n'est écrit, rien n'est restitué, aucune ligne de journal n'est prise. Pour `reserve`, le contrôle est fait **après** la dernière attente (le tirage du numéro), donc avant tout résultat de rejeu et toute création. Concerne : toutes les méthodes du pèlerin, les lectures et actes du propriétaire (y compris l'agrément Hajj), les méthodes d'un prestataire. Les décisions d'agence gardent l'échéance donnée par le registre, déjà contrôlée | W-22 à W-30 (`commerce-lot2-attente.cjs`) : le registre factice retient la réponse 61 secondes pendant que le catalogue reste frais ; témoin à 55 secondes accepté ; 7 fautes, dont une limite portée à 120 secondes |
| R2, partie interne : Candid généré | Contrôle indépendant du décodeur : le Candid produit par le compilateur pour la copie d'essai ne diffère du contrat gelé que par le lecteur d'essai et son type. Le service du dépôt n'expose donc ni le lecteur ni les champs internes | J-13c ; 1 faute (une méthode qui rendrait l'auteur d'une vente) |
| Mise à jour, bilan | Trois bilans distincts : **complet** (U-0 à U-7 joués, code 0), **partiel** (module conforme fourni seul, sans la source du lot 1 : U-6 et U-7 non joués, code 3), **non concluant** (aucun module conforme, code 3). Le code 0 n'est plus possible quand U-6 et U-7 sont sautés | Joué dans les trois cas : 21 contrôles et code 0 ; 19 contrôles et code 3 ; 13 contrôles et code 3 |

**Précision sur R5.** Les 18 710 octets sont la plus grande demande **testée** (50 voyageurs, noms de 80 signes de 4 octets, contact de 40, note de 500, clé de 64, type de chambre absent, petits numéros), pas un maximum démontré : les trois nombres de la demande (offre, option, version) ont une longueur variable, un octet de plus par tranche de 7 bits, et le type de chambre présent ajoute un octet. La marge de 562 octets sous la borne de 19 272 couvre ces variations pour tout numéro réel.

**Limites de preuve de R13.** Le retard est simulé en retenant la réponse du registre factice ; un tirage du numéro lent ne peut pas être simulé sous PocketIC, c'est donc le même contrôle, placé après le tirage, qui est éprouvé par la retenue de `accountOf`. Le refus sans tirage d'une clé sans compte est conservé (L-54, inchangé). `hello()` : voir ci-dessous.

**Complément du 1er janvier, 08 h 08 : `hello()` (réserve faible de ChatGPT, contre-lecture de 06 h 45 UTC, lue puis prouvée).** `hello()` datait bien son résultat depuis le départ, mais ne regardait pas l'heure au retour du registre : une réponse arrivée après 60 secondes était rendue `ok` avec une échéance déjà passée, et inscrite dans la table des appelants reconnus, où elle pouvait remplacer une reconnaissance plus récente du même appelant. Aucune lecture sensible n'en dépendait (une entrée échue n'ouvre rien). Correction : après la dernière attente, une réponse arrivée 60 secondes ou plus après le départ donne `registry`, sans rien retenir ; et une réponse plus ancienne ne remplace jamais une reconnaissance plus récente. Contrôles W-31 à W-34 (W-31, W-33 et W-34 échouent sur `771f08e`) ; 2 fautes rejouées. Module : `8ce576f5…`. Contrat gelé inchangé. Limite : un appelant que le registre ne reconnaît plus n'est pas inscrit dans la table ; une réponse plus ancienne et favorable, revenue après ce refus, peut donc encore être retenue, au plus jusqu'à 60 secondes après son propre départ, ce qui est la limite d'A1.

**Le seuil de 20 000 lectures (R8)** reste une hypothèse, sans renouvellement avant l'archivage, et n'est pas validé par le propriétaire.

## Mise à jour depuis le lot 1 : prouvée en local

L'essai était prévu par la note du contrat (« mise à jour depuis le lot 1 avec données conservées ») et n'existait pas : les essais de mise à jour existants réinstallent le même module.

Module du lot 1 compilé depuis `a07eae2`, données fictives créées, puis mise à jour vers le module de cette branche, sans effacement :

| Contrôle | Résultat |
|---|---|
| U-1 : la mise à jour est acceptée | réussi |
| U-2 : offre, places, versions, fiche du vendeur et moyens de paiement, hôtel, réglage changé par le propriétaire : identiques | réussi |
| U-3 : journal et compteurs conservés | réussi |
| U-4 : un pèlerin réserve sur l'offre créée au lot 1, l'agence marque « Vendu », 10 places deviennent 9 | réussi |
| U-5 : les numéros ne resservent pas | réussi |

| U-0 : le module de référence, reconstruit depuis `a07eae2`, a l'empreinte enregistrée pour le lot 1 (`0505dbce…`) | réussi |
| U-6 : budget de l'administration conservé (copies réduites : 4 actes au lot 1, puis 2 acceptés et le 3e refusé) | réussi |
| U-7 : budget des lectures, nouveau, à zéro après la mise à jour et séparé | réussi |

U-2, U-3 et U-5 sont étendus depuis le 1er janvier, 04 h 08 : numéros, versions et titres des offres ; capacité du journal 45 000 puis 65 000 ; nouvelle offre au-delà des numéros du lot 1 et rejeu de la clé de création.

**Limite** : aucun service Commerce n'est en ligne ; cet essai prouve la compatibilité des deux modules entre eux, pas une mise à jour sur le réseau. Le module de référence n'est pas déposé : il est reconstruit depuis l'historique du dépôt et comparé à l'empreinte enregistrée. Sans référence conforme, l'essai se déclare **non concluant** (code de sortie 3). Avec un module conforme mais sans la source du lot 1, U-6 et U-7 ne sont pas joués : bilan **partiel**, code de sortie 3 aussi. Il ne tourne pas dans la vérification automatique, qui n'a pas l'historique.

## Ce qui a été cherché sans rien trouver

- **Lire ou modifier la réservation d'un autre** : le compte du pèlerin est lu au registre à chaque appel, jamais reçu en argument ; la réservation d'un autre répond comme un numéro inconnu (L-9). Le vendeur passe par la décision du registre pour l'agence de la réservation, relue après l'attente (L-10, L-15, L-25). Lu et prouvé par les essais existants.
- **Retirer ou rendre des places deux fois** : une seule étape après la dernière attente, version relue ; second appui, seconde annulation, deux ventes simultanées sur la dernière place, ordres imposés par le registre factice (L-19, L-22, L-28, L-52, W-1 à W-17). Prouvé par les essais existants.
- **Débiter ou créditer un autre hôtel que celui du bon** : hôtels du bon gardés, période de la ligne gardée au débit (L-45 à L-52). Prouvé par les essais existants.
- **Accès du propriétaire sans réclamation, ou sans trace** : refusé (L-14, L-39 à L-39g, J-3 à J-4b). Prouvé par les essais existants.
- **Texte de la réclamation vu du vendeur ; noms rendus par la vérification, visite fermée** : masqués (L-39c2, L-38b à L-38e). Prouvé par les essais existants.
- **Deviner un numéro de réservation** : voir R9. Les numéros internes se suivent, mais aucune méthode ne répond différemment selon qu'un numéro interne existe ou non pour un tiers (`forbidden` dans les deux cas pour « Vendu », l'annulation et la preuve). Lu.
- **Argent** : le service n'en reçoit ni n'en envoie. Le montant reçu est une déclaration de l'agence, bornée par le total figé. Lu.

## Non couvert par cette revue

Écrans (revue de ChatGPT), coûts réels sur le réseau, comportement sous charge, restauration du registre avec Commerce en place, lot 3.

## À faire avant la clôture du lot 2

État au 1er janvier 2027, 06 h 08, heure de Bangui.

1. Revue croisée de ChatGPT : faite (02 h 41 UTC), contre-lecture à 04 h 43 UTC. **Avis encore réservé** à cette date.
2. **Corrigés, à contre-vérifier par ChatGPT** : R5, R7, R8, partie interne de R2, R13 (levé par ChatGPT à 06 h 45 UTC pour W-22 à W-30), `hello()` (W-31 à W-34).
3. **En attente d'une décision du propriétaire** (règles visibles ; leurs valeurs seront des réglages) : R1 (nombre de demandes créées par personne et par jour), partie visible de R2 (nombre d'appuis « J'ai payé » et de changements de photo par réservation ; vente refusée ou non quand sa trace est impossible), R3 (part de stockage des preuves par compte), R4 (preuve figée à « Vendu »), R6 (retour de places plafonné : touche à A12). Rien n'est codé pour ces cinq points.
4. Après ces décisions : correction, chaque correction avec son essai qui échoue sur l'ancien code, puis revue refaite. Un constat moyen non corrigé à la clôture est porté au bilan comme réserve, sur décision du propriétaire.
5. R9 à R12 : information.

## Six règles du propriétaire codées (1er janvier 2027, 09 h 15, annexe A16), session directe

Les cinq constats qui attendaient une règle visible sont corrigés. Contrat gelé inchangé octet pour octet (`53bc0ef0…`, 46 méthodes) : les compteurs vivent dans des tables internes, aucun type du contrat ne change. Trois réglages nouveaux : `reservations.perDay` (10), `reservation.paymentEdits` (5), `proofBytes.perAccount` (10 Mo).

| Constat | Correction | Contrôles | Fautes |
|---|---|---|---|
| R1 | Plafond de demandes créées par personne et par jour ; le rejeu d'une demande déjà créée reste servi ; une création refusée pour une autre raison ne compte pas ; annuler ne rend rien ; le compteur repart le lendemain | L-73 à L-75 ; R1-a à R1-d retournés | 3 |
| R2, appuis | « J'ai payé » compte une fois ; répétition identique : même réponse, rien d'écrit ; référence différente ou photo différente : 5 changements en tout par réservation ; même fichier redéposé : rien d'écrit | L-60 à L-63b ; R2-a | 4 |
| R2, vente | « Vendu » vérifie la capacité du journal avant toute modification (une ligne, deux avec hôtels) ; sinon `unavailable`, rien ne change, refus compté. L'annulation passe toujours | J-16 à J-19, J-11 ; R2-b, R2-c | 3 |
| R3 | Part par personne en plus du plafond total ; un remplacement compte la différence ; la preuve d'une demande annulée reste comptée et peut être retirée par le pèlerin | L-67 à L-69 ; R3-a, R3-b | 3 |
| R4 | Dépôt seulement sur une demande « Réservé » ; aucun retrait dès que la demande a été vendue, même annulée ensuite ; aucun retrait si une réclamation est ouverte | L-64 à L-66 ; R4 | 4 |
| R6 | Retour plafonné à `places.max`, jamais de réduction d'un chiffre saisi, signal « places à vérifier » pour la part non rendue | L-70 à L-72 ; R6 | 3 |

**Limites, à dire.**

1. « Deux lignes libres exactement, vente avec hôtels acceptée » n'est pas essayé : dans un même journal, ce cas et celui d'une seule ligne libre s'excluent. Une ligne libre (refus avec hôtels, accord sans hôtel) et zéro ligne libre sont prouvés.
2. Le contrat rend le même `limit` pour le plafond du jour, celui des demandes ouvertes, celui des changements et celui du stockage : l'écran ne peut pas en déduire la cause sans connaître le geste qui a échoué.
3. Les compteurs par jour et par réservation ne sont lisibles par aucune méthode du contrat ; leur effet seul est prouvé.
4. R8 (seuil de 20 000 lectures) et R9 à R12 sont inchangés.

Rejoué sur cette révision : réservation 89, journal 29, ordres imposés 34, revue de sécurité 21 et bilan de mise à jour complet, **76 fautes introduites toutes détectées** (56 + 20).

## Compléments techniques du 1er janvier 2027, après la contre-lecture de ChatGPT de 08 h 45 UTC, session directe

| Point | Correction | Contrôles | Fautes |
|---|---|---|---|
| `hello()`, réponses différentes | Le service suit les appels `hello()` en vol, par appelant. Une réponse partie avant une réponse déjà traitée du même appelant est écartée (`registry`) : elle ne rétablit pas une reconnaissance que le registre vient de retirer et n'est pas rendue. À départ égal, un refus l'emporte. Une réponse récente « aucun compte » retire aussitôt la reconnaissance gardée. Le suivi disparaît quand le dernier appel en vol sort, sur tous les chemins ; rien n'est gardé sur les inconnus ; il est borné | W-34 (modifié : un retour à temps mais plus ancien est maintenant écarté), W-35 à W-38 | 2 |
| Accord vendeur échu | Un accord favorable du registre dont l'échéance est atteinte à l'arrivée donne `registry` (« vérification indisponible ») et non `forbidden` ; un vrai refus garde son motif. Aucune écriture, aucune restitution | W-39, W-40 ; C-15f du lot 1 mis à jour | 2 |
| Durée de la vérification GitHub | Les fautes du lot 2 sont rejouées en trois parts (rang modulo 3), chaque faute exactement une fois. **Décision prise par délégation** (propriétaire, 1er janvier, 01 h 50) : Claude et ChatGPT étaient d'accord par écrit sur le découpage ; sans lui le travail dépassait sa limite de 30 minutes | — | — |

Limites : deux départs de même horodatage ne sont pas produits par l'essai (le cas est lu dans le code : un refus l'emporte). `registryFailures` compte les accords échus et les pannes, pas tous les refus de `hello()`. Le registre factice calcule maintenant la réponse de `accountOf` à l'arrivée de l'appel, avant de la retenir.

Rejoué : réservation 89, journal 29, ordres imposés **40**, revue 21, lot 1 (75, attente 19, journal 23), **79 fautes du lot 2** dont les 5 touchées par ce complément.

## Preuve pendant une réclamation (décision du propriétaire, 1er janvier 2027, 10 h 50, annexe A16)

Constat de ChatGPT (09 h 35 UTC, moyen, reproduit) : réclamation ouverte, le retrait était refusé mais le remplacement aboutissait ; le propriétaire lisait alors une autre pièce. Corrigé : réclamation ouverte et pièce présente, tout dépôt est refusé (`invalid`), y compris le même fichier ; le retrait reste refusé ; un premier dépôt reste possible si la demande est encore « Réservé ». Contrôles L-76 à L-79b : avec et sans photo, avant et après annulation, refus sans effet sur la version, le journal et la pièce. Deux fautes, détectées. La clôture d'une réclamation n'existe pas dans ce lot : le blocage dure ; à concevoir au lot 3.

Rejoué : réservation **95**, journal 29, ordres imposés 40, revue 21 et bilan de mise à jour complet ; **81 fautes** au lot 2.
