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
| R6 | Faible | **Prouvé** (R6) | **L'annulation d'une vente peut dépasser `places.max`.** Vente de 1, ligne réglée ensuite au maximum par le vendeur, vente annulée : la ligne vaut le maximum plus 1 | Technique : au retour, ne pas dépasser le réglage et poser le signal « places à vérifier » pour la part non rendue |
| R7 | Faible | **Prouvé** (mesure) | **Coût d'un `reserve` refusé.** Une clé sans compte paie 40 millions de cycles par appel, contre 16 pour une lecture refusée : le numéro est tiré au hasard **avant** de savoir si l'appelant a un compte. Même nature que S3 du lot 1 | Technique : lire le compte d'abord, tirer le numéro ensuite. Les contrôles restent tous après la dernière attente |
| R8 | **Moyen** | Lu, déjà signalé (n° 34, message de 03 h 05, point 6) | **Les lectures du propriétaire usent le budget de l'administration** (5 000 lignes, jamais rendues). Chaque ouverture de la liste des réclamations prend une ligne ; `proof` prend sa ligne avant de savoir si une preuve existe. Budget plein : le propriétaire ne peut plus lire une réclamation, ni régler, agréer ou débloquer. Avec R1, un inscrit peut multiplier les dossiers que le propriétaire doit ouvrir | Quatrième budget réservé aux lectures (proposé), ou archivage au lot 3. Avis de ChatGPT attendu |
| R9 | Information | Lu | **Vérification publique d'un numéro** : réponse d'une lecture rapide, donc non certifiée par le réseau ; suffisante pour un contrôle courant, pas pour une preuve. Le numéro : 12 signes sur 32, tirage sans biais (256 est multiple de 32), environ 10^18 possibilités ; la lecture ne rend ni nom, ni contact, ni montant (L-37) | Rappel pour l'écran et pour le plan de production |
| R10 | Information | Lu | **Les listes parcourent toutes les réservations**, et `reserve` aussi (pour compter les demandes ouvertes d'un compte). Le coût de chaque appel grandit avec le nombre total de réservations ; avec R1, un inscrit peut le faire grandir | À traiter avec R1 ; index par compte et par vendeur au bilan de charge |
| R11 | Information | Lu | **Données gardées.** Une demande annulée garde pour toujours contact, noms des voyageurs, note et preuve. L'agence voit le numéro de compte interne du pèlerin (`account`). Aucune durée de conservation n'est décidée | Question pour le propriétaire **avant la production**, pas pour ce lot |
| R12 | Information | Prouvé (L-26, existant) | **Le pèlerin annule seul une vente** et les places reviennent. C'est la règle décidée (A12) ; rappelée ici parce qu'elle permet à un client de défaire une vente sans l'agence | Aucune : décision du propriétaire |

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

**Limite** : aucun service Commerce n'est en ligne ; cet essai prouve la compatibilité des deux modules entre eux, pas une mise à jour sur le réseau. Il lit la source du lot 1 dans l'historique du dépôt : il ne tourne donc pas dans la vérification automatique, qui n'a pas l'historique.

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

1. Revue croisée de ChatGPT sur ce document et sur le service.
2. Accord avec ChatGPT sur R1 à R4 (les limites sont des règles visibles ; leurs valeurs, des réglages du propriétaire), puis correction, chaque correction avec son essai qui échoue sur l'ancien code.
3. Corrections techniques R5, R6, R7, après son avis.
4. Revue refaite après correction.
