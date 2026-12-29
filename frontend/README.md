# Labbayk V8 · Interface Aa hors production

Évolution du paquet de contrôle 45B. Le fichier généré est verrouillé. Les destinations sont vides et la politique du navigateur interdit les connexions. Il ne s’agit pas du paquet ciblé utilisé pour l’essai réseau 1C. Le manifeste sous hebergement sert uniquement au test de séparation. Aucun script de déploiement, module serveur, compte ou sauvegarde dans cette branche.

## Construction autonome

Depuis frontend avec Node 24, exécuter les commandes suivantes.

    npm ci
    npm run build
    npm test

Ouvrir dist/index.html dans un navigateur. La compilation extrait 12 lectures et 15 écritures depuis la référence versionnée. La version de contrôle ne les envoie pas. Le test de reproductibilité compare le HTML à une seule empreinte SHA-256. Références successives :

- 45B, version antérieure dans `7f08ff6` : `dedb2f95e9d4bc1c62fde33976729c958a7ea21561b18a6d92964db068dad428`.
- Aa, référence candidate à relire, reproduite localement et sur GitHub Actions à partir de `af74b8e` : `a3bd0aaa35eb5a843b0939cde4b8f4335713b55a37ace2028214d111304b368f`.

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

Le contrôle Aa dans `dist/` conserve son empreinte et son fichier unique. Le dossier séparé `dist-d4/` contient cinq fichiers de contrôle verrouillés, sans authentification réseau. Ne pas le publier tel quel. Les icônes reprennent le dessin vectoriel de `seal` dans `src/icons.js`, avec un fond opaque et une marge pour le masque Android. Aucun service worker ni cache applicatif. Le mode autonome vise une fenêtre sans barre d’adresse, sans promettre un accès hors connexion.

### Contrôles avant et après livraison

1. Avant toute installation, attendre la relecture croisée. Pour la future construction ciblée Aa + D4, appeler `packageD4(htmlCible)` de `d4/build.mjs` sur le HTML d’essai vérifié. Vérifier les cinq noms, types et empreintes. L’empreinte HTML ciblée doit être établie séparément, les quatre autres doivent correspondre à `d4/empreintes.json`. Ne jamais substituer le paquet local au site connecté.
2. Vérifier la prise en charge des types et chemins sur l’hébergement d’essai avant de le modifier. Conserver les certificats, en-têtes, le chemin de retour Internet Identity et le fichier séparé `/.well-known/ic-architecture`. Toute politique CSP livrée en en-tête doit autoriser le manifeste et les PNG de même origine. Préparer une restauration vérifiée des anciens fichiers avant la mise à jour.
3. Limiter la livraison à l’interface d’essai. Contrôler ensuite par HTTPS les réponses 200 et les types de la racine, de `/manifest.webmanifest` (application/manifest+json) et des trois PNG (image/png), sans substitution par le HTML. Comparer les octets aux empreintes ciblées.
4. Sur Android, ouvrir le site d’essai en navigation normale dans Chrome. Distinguer l’ancien raccourci de l’application « Labbayk Essai ». Vérifier l’installation puis la réouverture par son icône sans barre d’adresse, la connexion, le retour d’Internet Identity et Aa après fermeture. Ne pas effacer les données du navigateur. Garder le ticket D4 ouvert jusqu’à confirmation sur téléphone.
