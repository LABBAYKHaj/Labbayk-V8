# Labbayk V8 — Plan directeur commun

**Version 1.7 du 31 décembre 2026.** Elle intègre les décisions du propriétaire des 30 et 31 décembre 2026 : voir la section 7.5 et l'annexe, A7 à A12. Les sections non citées en 7.5 restent celles de la version 1.6. Relecture par ChatGPT demandée.

**Plan finalisé le 28 décembre 2026.** Validé par le propriétaire (D1 à D8), relu par ChatGPT (avis favorable). Version 1.6 ; elle correspond à la « V1.4 » demandée par le propriétaire, les versions 1.4 et 1.5 ayant déjà servi à deux ajouts du même jour.
Rédigé par Claude à partir de son analyse 26A et de la réponse 26B de ChatGPT.

**La validation du plan n'est pas un ordre de démarrage.** Aucun développement, aucun canister, aucune dépense, aucun déploiement sans un accord distinct du propriétaire pour la tranche 1. Production NO-GO. F18 en pause. RC2 gelée, P2.1 candidate. Sauvegardes réelles et assistant de sauvegarde hors périmètre. Le message technique n° 26 reste séparé.

---

## 1. Le principe et l'état réel

**Principe du propriétaire.** On dresse le plan de toute la maison avant de continuer. Ajouter une pièce plus tard ne doit pas obliger à casser un mur. Sans surarchitecture, sans dépense inutile, sans discussion sans fin.

**Ce qu'on peut promettre.** Les fondations sont prévues pour tout ce qui est connu aujourd'hui. Le reste s'ajoutera comme une pièce en plus. Personne ne peut garantir l'adaptation à toute technologie future.

**État réel, d'après le registre des 105 points (stade F17.1).** Côté serveur : 10 acquis, 11 partiels, 3 conceptions, 2 exclusions, 74 sans serveur ; 5 points ne concernent que l'écran. Ces nombres ne sont pas un pourcentage d'achèvement, mais ils disent l'essentiel : **le projet a peu construit, et beaucoup simulé.** En production tournent deux services V8, Omra et Commerce, dans leur version d'origine. Les sept services de la V7 sont une source d'idées, pas une base de code.

---

## 2. Ce sur quoi Claude et ChatGPT sont d'accord

### 2.1 Les quinze thèmes, reclassés

L'expression « quinze fondations » est abandonnée par les deux. Décompte commun : **7 fondations, 4 règles, 4 fonctions produit.** Claude avait écrit « six, trois, six » dans son résumé : c'était une erreur de compte, le tableau de ChatGPT est le bon.

| Classe | Thèmes | Ce que cela veut dire |
|---|---|---|
| **Fondation** : cher à changer | 1 comptes et récupération · 2 données sensibles · 3 hors connexion · 4 liens extérieurs · 5 langues et arabe · 6 versions des données · 9 agences | À décider avant de construire |
| **Règle** : une discipline, pas un chantier | 7 indépendance · 13 montée en charge · 14 sauvegarde et portabilité · 15 modularité | À respecter à chaque tranche |
| **Fonction produit** : une place à réserver | 8 assistant IA · 10 international · 11 finance · 12 messagerie | L'échéance se décide à part. **IA et messagerie sont dans le pilote** |

### 2.2 Quatre fondations ajoutées, acceptées par les deux

1. **L'adresse de l'application.** Vérifié par ChatGPT dans la documentation : Internet Identity donne à une même personne un identifiant différent selon l'adresse du site. Une adresse supplémentaire peut garder le même identifiant, à condition de le prévoir. Conséquence : une adresse de référence stable, et jamais d'essai relié à l'identité de production.
2. **Des identifiants permanents.** Compte, agence, offre, voyage, réservation, dossier, discussion, message : chacun a un numéro attribué une fois. Dates, hôtels, vols et libellés sont des attributs. Un voyage reporté garde son numéro, ses membres et son historique.
3. **L'agence est un objet à part.** Personne, agence et appartenance sont trois choses distinctes. L'agence garde ses offres quand sa direction change. Une personne peut avoir des rôles différents dans deux agences.
4. **Le contrôle de la plateforme.** Quatre sujets à ne pas confondre : récupération d'un compte personnel, succession d'un chef d'agence, administration de Labbayk, contrôle technique des canisters. Une procédure de secours écrite, et un exercice de récupération.

### 2.3 Les dix règles de construction

Elles ne demandent aucun chantier séparé. Elles s'appliquent en construisant le pilote. Formulation de Claude, amendée par ChatGPT.

| N° | Règle | Écart constaté aujourd'hui |
|---|---|---|
| B1 | Adresse de référence stable ; ajout d'un domaine testé sur identité fictive | La maquette est un fichier local |
| B2 | Compte permanent ; moyens de connexion remplaçables | Offres rattachées à la clé d'une personne ; profils fictifs |
| B3 | Identifiants permanents partout | Groupes fabriqués avec agence, offre et date |
| B4 | Chaque objet a un périmètre explicite : personnel, agence, partagé, autorité ou plateforme. Contrôle fait par le serveur | Agence figée dans la maquette |
| B5 | Tout montant porte sa devise. Pilote en francs CFA | Devise implicite dans les noms de champs |
| B6 | Toute donnée porte un numéro de version ; migration testée ; reprise si elle échoue | La copie mobile peut se réinitialiser devant un format inconnu |
| B7 | Garantie de non-doublon définie par opération ; listes paginées et plafonnées | Acquis en partie dans Commerce ; absent de la messagerie simulée |
| B8 | Aucune donnée sensible hors du service prévu ; position jamais journalisée | Données fictives en clair ; rien de qualifié pour du réel |
| B9 | Le serveur garde des codes, pas des phrases ; tout texte saisi porte sa langue ; essai en arabe dès le premier parcours | Français largement figé |
| B10 | Échanges entre services par contrats numérotés ; un type inconnu s'affiche sans perte, une action inconnue est refusée | Appels locaux directs |

### 2.4 Autres accords

- **Finance.** Montant entier, devise, référence stable, service séparé. Rien d'autre maintenant. Le point 074, commission et reversement automatique, **reste exclu** : ChatGPT a corrigé sa formulation.
- **Indépendance.** Pas de remplaçants hypothétiques. La preuve d'indépendance est un export suivi d'une **réimportation vérifiée** sur un environnement vierge.
- **Montée en charge.** Rien à refaire pour le pilote. Avant toute extension : mesurer délais, coûts, mémoire et reprise.
- **Application mobile.** Pour le pilote, une application installable depuis le navigateur, testée sur Android : installation, redémarrage, panne de réseau. Les magasins d'applications seront réévalués sur besoin concret.
- **Décisions déjà prises** par le propriétaire (22A, 24A) : conservées sans changement.

---

## 3. Le pilote : cinq tranches

Une seule tranche ouverte à la fois. Serveur et écrans avancent ensemble. L'installation mobile, l'assistant et l'export sont présents dès la première tranche et s'enrichissent à chacune. Ordre proposé par ChatGPT, accepté par Claude. **Variante décidée par le propriétaire :** le fil privé pèlerin–agence s'ouvre dès la fin de la tranche 2, puisqu'il ne dépend que de la réservation ; les groupes, avec vocaux et photos, suivent la tranche 3.

| Tranche | Contenu | Preuve attendue |
|---|---|---|
| **1. Compte et agence** | Deux agences fictives. Créer, affecter, retirer, remplacer. Accueil mobile. Première aide de l'assistant | Un ancien chef perd tout accès, même si une confirmation se perd |
| **2. Offre et réservation** | **V1.7 :** nouveau service Commerce appuyé sur le registre ; P2.1 reste une source d'idées et d'essais, il n'est pas modifié. Trois lots : vendeurs, hôtels et offres ; réservation ; suivi, prestataires et signalement. Inscription du public par numéro, réglage « Visite libre » | **V1.7 :** une place restante, deux « Vendu » simultanés d'une place : un seul réussit ; un second appui sur « Vendu » ne retire pas deux fois les places ; une réponse perdue ne double rien ; une agence ne lit ni ne modifie rien d'une autre ; visite libre fermée : aucune offre lisible sans compte |
| **3. Voyage et dossier minimal** | Voyageurs, références et états rattachés au voyage permanent. Report et annulation. Aucune pièce réelle | Un report conserve membres et historique |
| **4. Messagerie** | Fil privé pèlerin–agence, groupe par voyage, transmission volontaire au support. Texte, plus vocaux et photos dans les groupes selon 3.1 | Séparation des départs ; retrait d'un droit pendant une réponse ; coupure de réseau |
| **5. Parcours complet** | Départ, retour, assistance, export puis restauration | Tout fonctionne sur deux téléphones, dans un environnement d'essai isolé |

**Assistant IA : fermé sur Labbayk** (décision du propriétaire, 28 décembre 2026). Il ne lit que les informations de Labbayk que la personne a le droit de voir. Il aide pèlerins et agences à accomplir leurs tâches dans Labbayk. Il prépare, la personne confirme : il ne valide rien seul. Si l'information n'est pas dans Labbayk, il le dit et n'invente pas. Aucune donnée personnelle n'est envoyée à l'extérieur. Tâches guidées par règles dès la tranche 1 ; essai d'un vrai modèle en parallèle, sur données fictives, sans bloquer la tranche.

### 3.1 Vocaux et photos dans les groupes

Section relue par ChatGPT le 28 décembre 2026 : avis favorable, trois réserves intégrées ci-dessous.

**Décisions définitives du propriétaire**

| Sujet | Décision |
|---|---|
| Agence vers son groupe | Vocaux et photos |
| Pèlerin dans son groupe | Vocaux seulement, au plus 10 par pèlerin et par jour. **Remplacé en V1.7 (A8) : l'audio est réservé aux agences et aux prestataires** |
| Audience | Tout message d'un groupe est entendu et vu par tous ses membres |
| Durée d'un vocal | Une minute au plus |
| Conservation | 30 jours pour les vocaux, puis effacement |
| Budget | Plafond de 100 dollars par agence et par an |
| Réglages | Les nombres sont fixés par le propriétaire après mesure réelle, et modifiables ensuite sans nouvelle version |
| Retrait | Un message, un vocal ou une photo peut être retiré par son expéditeur, par l'agence dans ses propres discussions, ou par l'administrateur de la plateforme |
| Fil privé | Pas de vocaux ni de photos dans le fil privé pour le pilote |

**Règles de fonctionnement, communes à Claude et ChatGPT**

- **Avertissement avant l'envoi d'un vocal.** L'écran affiche le nom du groupe et la phrase : « Tous les membres du groupe pourront écouter ce message. » Le pèlerin peut réécouter, annuler ou confirmer avant l'envoi.
- **Répartition équitable.** La capacité commune des pèlerins ne peut pas être épuisée par quelques-uns : chaque pèlerin dispose d'une part garantie, et seul le reste est partagé. Les 10 vocaux par jour sont un plafond individuel, pas un droit garanti quand le groupe est nombreux.
- **Compression avant l'envoi** et **taille maximale** par vocal et par photo.
- **Téléchargement à la demande** : un média ne se charge que lorsque le membre appuie dessus.
- **Quota atteint** : signalé clairement ; le texte reste possible.
- **Retrait** : le contenu disparaît pour tous et le fichier est effacé ; il reste la mention « message retiré » ; le journal note qui et quand, jamais le contenu ; le retrait ne rend pas le quota. Limite : un retrait n'efface pas ce qu'un membre a déjà vu, entendu ou enregistré.
- **Signalement** : un membre peut signaler un message.

**Paramètres provisoires, pour les essais seulement**

Aucun de ces nombres n'est une décision. Ils servent de point de départ et seront ajustés après mesure dans l'environnement d'essai.

| Paramètre | Valeur de départ |
|---|---|
| Volume total par agence et par jour | 53 Mo |
| Répartition indicative | Agence : 40 vocaux et 60 photos. Pèlerins, tous réunis : 100 vocaux |
| Poids visé après compression | Vocal : 0,25 Mo. Photo : 0,3 Mo |
| Conservation des photos | 30 jours, comme les vocaux : **proposition, à confirmer par le propriétaire** |
| Délai de retrait par l'expéditeur | À fixer |
| Part garantie par pèlerin | À fixer selon la taille du groupe |

**Budget : aucune garantie chiffrée à ce stade.** Les tarifs d'envoi n'ont pas été mesurés. L'estimation de Claude pour 79 Mo par jour était d'environ 95 dollars par an ; celle de ChatGPT, d'environ 109 dollars avant certains frais. Le chiffre de 95 dollars n'est donc pas un maximum. L'hypothèse de 53 Mo vise à rester sous le plafond de 100 dollars avec une marge ; seule la mesure le confirmera. Si la mesure dépasse le plafond, ce sont les quotas qui baissent, pas le plafond qui monte.

**Point ouvert, mineur.** Dans un fil déjà transmis au support, un message retiré reste-t-il lisible par le support jusqu'à la fin du litige ? Claude recommande oui. Question posée au propriétaire, sans réponse à ce jour.

Conséquence sur le calendrier : la tranche 4 est plus longue qu'avec le texte seul. Rien n'est cassé : vocal et photo sont des types de message, prévus par la règle B10.

**Hors pilote, explicitement :** argent réel, documents réels, Nusuk, géolocalisation, appels et visio, vidéos, dialogue privé entre pèlerins.

---

## 4. Les 105 points dans ce plan

Le registre existant reste l'annexe de référence et n'est pas réécrit. Chaque famille est rattachée à une tranche ou reportée.

| Famille du registre | Points | Place dans le plan |
|---|---|---|
| Entreprise et gouvernance | 001–014 | Tranche 1. Le point 012 (activation par agence) reste reporté |
| Catalogue | 015–032 | Tranche 2 pour l'essentiel. **V1.7 :** avis au lot 3 de la tranche 2. Promotions, vitrines : plus tard |
| Dossiers pèlerins | 033–047 | Tranche 3. Pièces réelles et coffre (045–047) : plus tard |
| Gestion | 048–057 | Tableau de bord et tâches : tranches 3 et 5. Comptabilité, factures, paie (055–057) : hors périmètre, voir 5.3 |
| Abonnements | 058–064 | Plus tard |
| Versements | 065–074 | Plus tard. F18 en pause. 074 exclu |
| Assistance | 075–082 | Tranche 4, avec vocaux et photos de groupe (3.1). Appels, vidéos, autres pièces jointes : plus tard |
| Assistant | 083–088 | Tranches 1 à 5, progressivement |
| Partenaires | 089–093 | Plus tard. Première étape légère : formulaires prêts à recopier dans Nusuk |
| Journal | 094–098 | Chaque service garde un journal minimal. Journal commun : plus tard. 098 exclu |
| Acquis et régulation | 099–105 | Conservés tels quels |

**Plus tard, sans rien casser grâce aux règles B :** paiements et Mobile Money · coffre de documents · Nusuk · bouton « je suis perdu » puis localisation · appels, vocaux, visio · voix et traduction · plusieurs pays et devises · abonnements · autorités nationales · avis · journal commun · nouvelles structures de Commerce pour la grande échelle.

---

## 5. ICP : compatibilité, et les deux nouveautés signalées par le propriétaire

### 5.1 Compatibilité

La vision tient sur ICP. Trois points de vigilance : la mémoire d'un service n'est pas secrète par nature, donc les données sensibles doivent être chiffrées ; les notifications, les SMS, les appels et la visio dépendent en tout ou partie de services extérieurs ; quitter ICP n'est possible que par l'export.

### 5.2 Cloud engines

D'après les annonces lues le 27 décembre 2026, non essayées : un *cloud engine* permet à une organisation de choisir des machines et d'en faire un environnement dédié sur ICP. Les applications y tournent dans des canisters, comme aujourd'hui. Le lancement commercial était annoncé pour la mi-novembre 2026. Un exemple cité fonctionne à l'échelle d'un pays, dans ses propres centres de données.

**Portée pour Labbayk.**
- Rien ne change pour le pilote : nos services sont déjà des canisters.
- Intérêt possible plus tard : garder les données dans un pays choisi, ce qui rejoint le thème international et les autorités nationales.
- À vérifier avant toute décision : le prix, et la possibilité de déplacer des services existants sans perte.
- Règle retenue : **rien dans notre code ne doit dépendre de l'endroit où il tourne.** C'est déjà le cas.

### 5.3 Open SaaS

D'après les mêmes sources : une suite gratuite et à code ouvert d'applications d'entreprise pour les cloud engines : équipe, ressources humaines, comptabilité, relation client, projets, courrier, messagerie, signature. Elle serait publiée par une jeune société liée au fondateur de DFINITY. La presse consultée indique qu'aucune date officielle n'était publiée ; le propriétaire annonce environ un mois.

**Portée pour Labbayk.**
- **Ne pas construire** comptabilité générale, paie et gestion du personnel (points 055 à 057, déjà hors périmètre). Si une agence en a besoin, Open SaaS sera le premier candidat à évaluer.
- **Ne pas attendre** Open SaaS pour le pilote. La messagerie pèlerin–agence, les droits par agence et les voyages sont propres à Labbayk.
- À sa sortie : une revue courte, une seule fois, pour voir ce qui peut être réutilisé ou relié.

---

## 6. Désaccords et points encore ouverts

Il ne reste aucun désaccord de fond. Quatre nuances ; deux sont tranchées par le propriétaire.

| Sujet | ChatGPT | Claude | Issue proposée |
|---|---|---|---|
| **Notifications** | Essayer d'abord sans passerelle ; décider service par service | Une petite passerelle sera probablement nécessaire | On essaie d'abord sans. Décision après essai |
| **Assistant** | Essai d'un modèle génératif « local », sur données fictives, dès la tranche 1 | D'accord pour l'essai, mais il ne doit pas retarder la tranche 1 | **Tranché par le propriétaire (D2)** : règles dès la tranche 1, essai du modèle en parallèle. Reste à préciser où tourne le modèle : service de modèles d'ICP en premier essai, proposé par Claude |
| **Agence suspendue** | Bloquer ses publications collectives dans les groupes | Laisser le texte pour les voyages commencés | **Tranché (D7)** : texte seul, voyages commencés |
| **Transmission des droits** (D7 du message 26) | A reçu l'archive. Ne choisit pas encore : fixer d'abord le délai de retrait acceptable | D'accord | **Le retrait effectif des droits et la reprise après confirmation perdue restent à démontrer.** Un défaut de blocage, trouvé par ChatGPT et confirmé par Claude dans l'essai, sera corrigé en tranche 1 |

---

## 7. Les décisions du propriétaire

### 7.1 Déjà exprimées, intégrées

- Plateforme durable et modulaire ; ni surarchitecture ni discussion sans fin.
- Assistant IA et messagerie (privé et groupes de voyage) dès le pilote.
- Labbayk est d'abord une application mobile.
- **Médias de la messagerie, décidés le 28 décembre 2026** : voir 3.1.
- **D2, tranchée le 28 décembre 2026.** Assistant fermé sur Labbayk : il ne lit que les informations de Labbayk autorisées pour la personne et l'aide à accomplir ses tâches, avec confirmation. Tâches par règles dès la tranche 1, essai du vrai modèle en parallèle sans bloquer.
- Nusuk et géolocalisation : plus tard.
- Décisions 22A et 24A. F18 en pause. D9 à l'étude seulement.

### 7.2 Décisions prises le 28 décembre 2026

| N° | Décision du propriétaire |
|---|---|
| **D1** | **Oui.** Plan validé : sept fondations, dix règles, cinq tranches |
| **D2** | Assistant fermé sur Labbayk. Règles dès la tranche 1, essai du vrai modèle en parallèle sans bloquer |
| **D3** | Privé pèlerin–agence, groupe par voyage, transmission au support. Pas de privé entre pèlerins. Vocaux et photos de groupe selon 3.1. Fil privé dès la fin de la tranche 2 |
| **D4** | **Oui.** Application installable depuis le navigateur pour le pilote ; magasins plus tard |
| **D5** | **Oui.** Environnement d'essai sur ICP, séparé de la production, données fictives. **Le coût est soumis au propriétaire avant toute dépense** |
| **D6** | **Oui.** La messagerie peut démarrer le moment venu, selon l'ordre des tranches |
| **D7** | Agence suspendue : texte seulement, dans les groupes des voyages déjà commencés. Vocaux et photos bloqués. Réponse en privé maintenue (24A). ChatGPT recommandait de tout bloquer : le propriétaire a retenu la proposition de Claude |
| **D8** | **Oui.** Second moyen de récupération obligatoire. Aucune reprise de compte sur simple demande à l'agence |

Aucune de ces décisions n'autorise à elle seule un développement ou une dépense. D5 et D6 sont des accords de principe : le montant des cycles et le démarrage effectif seront soumis séparément.

### 7.5 Décisions des 30 et 31 décembre 2026 (version 1.7)

Le détail et les mots du propriétaire sont dans l'annexe, A7 à A12. En résumé :

| Sujet | Décision | Ce que cela remplace |
|---|---|---|
| Tranche 1 | Clôturée par le propriétaire le 31 décembre 2026 à 00 h 32 | |
| Périmètre de la version | Huit éléments de gestion pour l'agence ; Hajj réservé aux agences agréées ; Omra pour toute agence active ; prestataires agréés (visa, hébergement, billet) ; aucun argent par Labbayk | Précise la tranche 2 et la tranche 3 |
| Accès | Chacun regarde et peut utiliser l'assistant (A13, 17 h 25) ; il faut être inscrit pour réserver, écrire et noter. Réglage « Visite libre » du propriétaire | Complète A6 |
| Inscription | Numéro de téléphone et code par SMS ou WhatsApp, simulé au pilote ; possible à tout moment, et proposée dans le parcours de la première réservation | Précise A5 ; la confirmation par agence est fermée par réglage |
| Réservation | Trois états : Réservé, Vendu, Annulé. Un nombre de places par hôtel d'une offre, réglé par l'agence. Bon de réservation puis confirmation, en PDF. « J'ai payé » et photo de preuve facultatifs | L'essai de la dernière place se fait désormais au moment de « Vendu » : deux demandes « Réservé » peuvent coexister, une seule vente réussit |
| Messagerie | Un inscrit écrit à une agence avant de réserver, et à un prestataire. Aucun message direct entre pèlerins. Audio réservé aux agences et prestataires | Modifie D3 sur un point : le fil avec l'agence s'ouvre avant la réservation |
| Avis | Notes et commentaires publics, réservés aux clients ayant réservé ; signalement ; masquage par le propriétaire | Nouveau |
| Sécurité | Revue de sécurité croisée à chaque tranche, constats classés, corrections prouvées. Codes à 8 signes conservés pour le pilote. Délai de 24 h sur les changements de secours : avant la production | Ajoute le point 8 de la méthode |
| Méthode | Construction locale de la tranche 2 autorisée ; niveau orange reconduit ; choix techniques entre Claude et ChatGPT ; un essai sur téléphone par lot ; tout chiffre ou interrupteur devient un réglage | Complète la section 8 |
| Après le pilote | Étape « passage à l'échelle » (charge, coût, langues et pays, secours, droit, assistance) et audit de sécurité humain avant la production | Nouveau |

**Toujours soumis à un accord écrit séparé :** création d'un canister, cycles, contrôleurs, vrais SMS ou WhatsApp, données réelles, paiement par la plateforme, production.

### 7.3 À trancher avant le premier utilisateur réel

Adresse définitive de l'application · qui tient les clés de la plateforme, la relève et le niveau d'approbation des opérations sensibles · où vivent les données sensibles et qui peut les lire · journal nominatif ou effaçable · avis juridique sur les données personnelles.

### 7.4 Peuvent attendre

Paiement réel et prestataire · documents réels · tarifs Essentiel et Pro · autorités nationales · cloud engine dédié · usage d'Open SaaS · magasins d'applications · localisation · Nusuk · **programme d'innovation du ministère saoudien du Hajj, édition du Hajj 2028 (annexe A14)**.

---

## 8. La méthode

1. Une tranche à la fois, de bout en bout : serveur, écran, essai.
2. Trois états, jamais confondus : **simulé** · **intégré et testé** · **essayé sur téléphone par le propriétaire**. Un essai entre deux onglets n'est pas un essai entre deux appareils.
3. Un contrat est relu une fois par l'autre, puis stable pour la tranche. On ne le rouvre que si un défaut bloque le parcours, compromet un droit, risque une perte de données ou contredit une hypothèse écrite.
4. Contrôle croisé approfondi pour quatre sujets seulement : droits d'accès, argent, données personnelles, migration.
5. Un désaccord qui dure plus d'un aller-retour devient une question au propriétaire, avec deux options.
6. Les idées nouvelles vont dans une liste « plus tard », pas dans la tranche en cours.
7. Un point d'étape court à chaque tranche : ce qui marche, ce qui manque, ce qu'il faut décider.
8. **V1.7.** Une revue de sécurité croisée avant la clôture de chaque tranche : Claude pour les services, ChatGPT pour l'interface, chacun relisant l'autre. Constats classés élevé, moyen, faible ou information, et marqués prouvé ou lu. Un constat élevé est corrigé et revérifié avant la clôture. Règle détaillée dans `docs/ORGANISATION.md`.

**Travaux mis de côté, preuves conservées :** prototype d'archivage, identité de secours, outil d'essai à distribuer. Les essais de reprise nécessaires au pilote ne sont pas différés.

---

## Sources

Analyse 26A de Claude, réponse 26B de ChatGPT et leurs références ICP. Registre des 105 points au stade F17.1. Pour la section 5, lectures du 27 décembre 2026, non essayées :
- Cloud engines : https://cryptobriefing.com/dfinity-cloud-engines-sovereign-cloud-icp/ · https://ledgerlife.io/dfinity-prepares-icp-cloud-engines-for-ai-powered-enterprise-applications/
- Open SaaS : https://x.com/dominic_w/status/2108609912888787207 · https://bsc.news/news/internet-computer-sovereign-cloud-icp-dominic-williams

Les notifications par Internet Identity citées par ChatGPT n'ont pas été vérifiées par Claude.
