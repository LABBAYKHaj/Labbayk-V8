# Labbayk V8 · Interface 45B hors production

Sources du paquet de contrôle 45B. Le fichier généré est verrouillé. Les destinations sont vides et la politique du navigateur interdit les connexions. Il ne s’agit pas du paquet ciblé utilisé pour l’essai réseau 1C. Le manifeste sous hebergement sert uniquement au test de séparation. Aucun script de déploiement, module serveur, compte ou sauvegarde dans cette branche.

## Construction autonome

Depuis frontend avec Node 24, exécuter les commandes suivantes.

    npm ci
    npm run build
    npm test

Ouvrir dist/index.html dans un navigateur. La compilation extrait 12 lectures et 15 écritures depuis la référence versionnée. La version de contrôle ne les envoie pas. Le test de reproductibilité attend le SHA-256 dedb2f95e9d4bc1c62fde33976729c958a7ea21561b18a6d92964db068dad428. Une évolution volontaire de l’interface nécessite une nouvelle référence relue.

## Vérification croisée sans déploiement

Utiliser deux copies locales. Dans la copie backend (référence de revue 86a39e4), exécuter npm ci, npm run build et npm run empreintes. Dans frontend, après npm ci, lancer avec Python, Playwright et Chromium installés la commande suivante, en adaptant les chemins.

    CHROMIUM=/chemin/chromium python tests/relecture.py /chemin/racine-backend

Quand les deux dossiers sont réunis, le dernier argument devient facultatif. Les fichiers d’essai générés sont ignorés par Git. Le contrôle refuse une référence différente et n’écrase pas les fichiers divergents. Le simulateur Wasm en mémoire et les doubles de transport ne sollicitent aucun canister distant.

## Périmètre de vérification

Relecture du 29 décembre 2026 avec les dépendances de compilation disponibles localement. Les 29 tests unitaires, 27 signatures, 111 réponses positives Wasm et 11 scénarios d’inscription ont passé les contrôles. Parcours Chromium hors ligne avec notice, verrouillage, coffre, gestion des droits, réponses perdues et reprise. La CI exécute le volet autonome, puis le volet contractuel si les sources backend sont présentes. Les parcours Playwright restent à lancer séparément.

Aucune mesure de délai ICP, authentification réelle ou validation Android physique. L’étape 1D reste distincte. La revue technique du backend est portée par la demande de fusion nº 2.

## Essais négatifs demandés en revue nº 3

Après la construction, lancer `node --test tests/negatifs.test.mjs` pour isoler les trois cas. Ils font aussi partie de `npm test` et du contrôle GitHub Actions. Chaque processus reçoit une copie temporaire avec un octet supplémentaire dans une référence IDL ou Candid. Le test exige le code 1, une erreur d’assertion et les deux empreintes attendues. Les échecs de lancement et les fichiers manquants ne valident pas le test. Les trois contrôles nominaux restent exécutés séparément avec le backend compilé.
