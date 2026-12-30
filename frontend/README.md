# Labbayk V8 · Interface d’essai · Rattachement sur le même navigateur

Évolution du paquet de contrôle 45B. Le fichier généré est verrouillé. Les destinations sont vides et la politique du navigateur interdit les connexions. Il ne s’agit pas du paquet ciblé utilisé pour l’essai réseau 1C. Le manifeste sous hebergement sert uniquement au test de séparation. Aucun script de déploiement, module serveur, compte ou sauvegarde dans cette branche.

## Construction autonome

Depuis frontend avec Node 24, exécuter les commandes suivantes.

    npm ci
    npm run build
    npm test

Ouvrir dist/index.html dans un navigateur. La compilation extrait 12 lectures et 15 écritures depuis la référence versionnée. La version de contrôle ne les envoie pas. Le test de reproductibilité compare le HTML à une seule empreinte SHA-256. Références successives :

- 45B, version antérieure dans `7f08ff6` : `dedb2f95e9d4bc1c62fde33976729c958a7ea21561b18a6d92964db068dad428`.
- Aa, référence antérieure, reproduite localement et sur GitHub Actions à partir de `af74b8e` : `a3bd0aaa35eb5a843b0939cde4b8f4335713b55a37ace2028214d111304b368f`.
- Ticket nº 16, première relecture de `6cbf9ee`, interface verrouillée `18ed38c229740b94f111c4322ad9bfbe28127a2ea62cc57f1332e9a06b56915b`, avec manifeste D4 `6b7aff1756d797d1b6dd0eb1d2fb182039b47296bc28e6d55e25559fe5f94093`.
- Ticket nº 16 après correction de l’oubli du secret provisoire, interface verrouillée `1db883d00e7835d17b8d4a3ebd420835844ef76b271c855fc445158d00c77574`, avec manifeste D4 `c0c2e955a63b3c8cb6a9a8d44b5352a9142969ee31e5fa7453828dde6ffc3cd2`.

## Retrouver un accès · ticket nº 16

Dans **Se connecter → Ouvrir mon espace → J’ai oublié mon code secret**, indiquer le numéro du compte et le code de rattachement remis par le chef de l’agence d’origine après vérification de l’identité. Choisir un nouveau code secret pour ce navigateur. Vérifier le compte, l’agence et le rôle avant de confirmer le remplacement. Sur un navigateur vierge, commencer par **J’ai un code**. Les comptes dotés d’un secours personnel ne relèvent plus du rattachement par l’agence. La méthode de récupération par Internet Identity reste hors des 27 méthodes de cette interface.

**Avant l’envoi**, l’employé peut encore annuler. T1-R2 accepte les invitations, les ajouts d’appareil et les rattachements par la même méthode. Une invitation valide utilisée par erreur crée un autre compte et consomme le code. En cas de rattachement, le registre révoque les anciennes clés dès son acceptation. La dernière confirmation porte sur le remplacement local uniquement.

**Après l’envoi**, la clé chiffrée reste à part dans le même magasin IndexedDB. L’application compare la nouvelle clé et, s’il existe, le reçu au résultat de `myAccount`. Pour remplacer un accès, elle exige aussi le numéro saisi, une version d’au moins 2, une clé unique et l’appartenance active à l’agence d’origine. Elle relit ces éléments à la confirmation. Le numéro saisi est une vérification humaine, le numéro de l’ancien coffre est illisible sans son secret. Le type de code est déduit des données relues, le registre ne le certifie pas.

**Interruption ou refus**. Conserver le navigateur et les données du site. Choisir **Reprendre la vérification** et utiliser le nouveau secret. La lecture du compte précède toute nouvelle tentative. Après un refus explicite, demander un nouveau code si nécessaire. Si le résultat est inconnu et qu’aucun compte n’est visible, seul le même code peut être renvoyé, sur action explicite. Une empreinte de ce code est alors conservée dans le profil chiffré. Une fois le remplacement confirmé, il ne reste que le profil du compte. En cas de code inadapté, le chef doit vérifier les effets éventuels dans son équipe avant d’abandonner la tentative.

### Si le secret de la tentative est oublié

Dans **Reprendre la vérification**, choisir **J’ai oublié ce nouveau code secret**. Fermer ou revenir en arrière conserve les deux entrées. Pour abandonner, lire l’avertissement, cocher la confirmation puis choisir **Effacer la clé provisoire**. Cette suppression ne demande aucun code secret. Elle ne déverrouille aucun compte, ne renvoie aucun code et ne modifie ni le coffre principal ni ses compteurs.

**Vérifier avec le chef avant d’effacer la clé provisoire.** Le navigateur ne peut pas lire le résultat d’une tentative verrouillée. Si le registre l’a déjà acceptée, les anciens appareils peuvent être révoqués et la clé provisoire peut être le seul accès restant. L’effacement est définitif. Il faudra alors obtenir un nouveau rattachement pour le même compte. Sur un navigateur vierge, **J’ai un code** redevient accessible.

La confirmation ne vaut que pour les deux révisions affichées au début de la reprise. IndexedDB les contrôle à nouveau dans la transaction de suppression. Les navigateurs disposant de Web Locks excluent aussi l’abandon pendant l’envoi d’un code dans un autre onglet.

### Contrôles locaux et essai restant

Après la construction, avec Playwright et Chromium disponibles, lancer les commandes suivantes depuis `frontend`. La dernière utilise le module 45B préparé par `tests/contrat.mjs` et vérifie son empreinte avant exécution en mémoire.

    CHROMIUM=/chemin/chromium python tests/test-vault.py
    CHROMIUM=/chemin/chromium python tests/rattachement.py
    CHROMIUM=/chemin/chromium python tests/rattachement-wasm.py

Le dixième scénario de `tests/rattachement.py` couvre l’oubli du nouveau secret après un refus avec et sans coffre existant, puis après une réponse perdue alors que le registre a traité le rattachement. `tests/test-vault.py` vérifie les confirmations périmées, les opérations entre onglets et la conservation de l’identité initiale.

Sur téléphone d’essai, après relecture et livraison distincte, utiliser un employé fictif et un second appareil déjà relié. Vérifier l’annulation avant envoi, le refus d’un code expiré, la récupération du même numéro et du même rôle, puis le refus des anciens appareils. Refaire un essai en fermant l’application avant la confirmation locale. Contrôler la reprise sans deuxième rattachement et la conservation de Aa. Après un refus, oublier le secret provisoire, annuler l’abandon puis le confirmer. Vérifier la reprise avec un nouveau code remis par le chef.

La CI compare toujours le paquet historique Aa + D4 aux sources de `5b9ee367f2345680862d9068df5b07407f037ddb`. Pour le reproduire manuellement, utiliser cette révision dans une copie séparée. Les empreintes ci-dessus concernent les contrôles hors ligne. La construction ciblée et la comparaison des empreintes avant installation sur l’interface d’essai restent une étape séparée.

## Affichage par compte

Dans Mon espace, ouvrir Aa, choisir la taille et la police, puis enregistrer. Vérifier le résultat après reconnexion dans le même navigateur et l’absence de reprise sur un autre compte. Le retour au style de Labbayk retire la préférence locale. Le style collectif reste provisoire jusqu’au choix de fin de développement. La version verrouillée seule ne permet aucune connexion. Utiliser des comptes fictifs dans un banc isolé pour cette vérification.

## Vérification croisée sans déploiement

Utiliser deux copies locales. Dans la copie backend (référence de revue 86a39e4), exécuter npm ci, npm run build et npm run empreintes. Dans frontend, après npm ci, lancer avec Python, Playwright et Chromium installés la commande suivante, en adaptant les chemins.

    CHROMIUM=/chemin/chromium python tests/relecture.py /chemin/racine-backend

Quand les deux dossiers sont réunis, le dernier argument devient facultatif. Les fichiers d’essai générés sont ignorés par Git. Le contrôle refuse une référence différente et n’écrase pas les fichiers divergents. Le simulateur Wasm en mémoire et les doubles de transport ne sollicitent aucun canister distant.

## Périmètre de vérification

Relecture du 29 décembre 2026 avec les dépendances de compilation disponibles localement. Les 29 tests unitaires, 27 signatures, 111 réponses positives Wasm et 11 scénarios d’inscription ont passé les contrôles. Parcours Chromium hors ligne avec notice, verrouillage, coffre, gestion des droits, réponses perdues et reprise. La CI exécute le volet autonome, puis le volet contractuel si les sources backend sont présentes. Les parcours Playwright restent à lancer séparément.

Aucune mesure de délai ICP, authentification réelle ou validation Android physique. L’étape 1D reste distincte. La revue technique du backend est portée par la demande de fusion nº 2.

## Essais négatifs demandés en revue nº 3

Après la construction, lancer `node --test tests/negatifs.test.mjs` pour isoler les trois cas. Ils font aussi partie de `npm test` et du contrôle GitHub Actions. Chaque processus reçoit une copie temporaire avec un octet supplémentaire dans une référence IDL ou Candid. Le test exige le code 1, une erreur d’assertion et les deux empreintes attendues. Les échecs de lancement et les fichiers manquants ne valident pas le test. Les trois contrôles nominaux restent exécutés séparément avec le backend compilé.

## D4 — Installation Android de l’interface d’essai avec Aa

Exécuter depuis frontend avec les dépendances installées :

    npm run build:d4
    npm test
    CHROMIUM=/chemin/chromium python tests/d4.py

Le contrôle dans `dist/` conserve un fichier HTML unique avec son empreinte propre. Le dossier séparé `dist-d4/` contient cinq fichiers de contrôle verrouillés, sans authentification réseau. Ne pas le publier tel quel. Les icônes reprennent le dessin vectoriel de `seal` dans `src/icons.js`, avec un fond opaque et une marge pour le masque Android. Aucun service worker ni cache applicatif. Le mode autonome vise une fenêtre sans barre d’adresse, sans promettre un accès hors connexion.

### Contrôles avant et après livraison

1. Avant toute installation, attendre la relecture croisée. Pour la future construction ciblée Aa + D4, appeler `packageD4(htmlCible)` de `d4/build.mjs` sur le HTML d’essai vérifié. Vérifier les cinq noms, types et empreintes. L’empreinte HTML ciblée doit être établie séparément, les quatre autres doivent correspondre à `d4/empreintes.json`. Ne jamais substituer le paquet local au site connecté.
2. Vérifier la prise en charge des types et chemins sur l’hébergement d’essai avant de le modifier. Conserver les certificats, en-têtes, le chemin de retour Internet Identity et le fichier séparé `/.well-known/ic-architecture`. Toute politique CSP livrée en en-tête doit autoriser le manifeste et les PNG de même origine. Préparer une restauration vérifiée des anciens fichiers avant la mise à jour.
3. Limiter la livraison à l’interface d’essai. Contrôler ensuite par HTTPS les réponses 200 et les types de la racine, de `/manifest.webmanifest` (application/manifest+json) et des trois PNG (image/png), sans substitution par le HTML. Comparer les octets aux empreintes ciblées.
4. Sur Android, ouvrir le site d’essai en navigation normale dans Chrome. Distinguer l’ancien raccourci de l’application « Labbayk Essai ». Vérifier l’installation puis la réouverture par son icône sans barre d’adresse, la connexion, le retour d’Internet Identity et Aa après fermeture. Ne pas effacer les données du navigateur. Garder le ticket D4 ouvert jusqu’à confirmation sur téléphone.
