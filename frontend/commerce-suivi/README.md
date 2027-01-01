# Suivi des ventes du lot 3a

Ce banc local utilise les modules compilés du registre R4 et de Commerce dans V8. Les profils, les dossiers et les versements sont fictifs. Le choix du profil sert à comparer les droits sur le même dossier. Le redémarrage efface le scénario. Ne pas exposer ce serveur sur le réseau.

## Lancer le banc

Depuis la racine de la branche des écrans, avec Node 24, préparer les dépendances et compiler la n° 44 à part tant que le service 3a est en relecture.

```sh
npm ci
npm --prefix frontend ci
git fetch origin refs/pull/44/head
git worktree add --detach ../labbayk-3a 96872bdef912cad617f27d64a2d6bacef6d60169
(cd ../labbayk-3a && npm ci && npm run build && npm run empreintes)
export SUIVI_BUILD="$(cd ../labbayk-3a && pwd)"
node frontend/commerce-suivi/service.mjs
```

Ouvrir http://127.0.0.1:4393/ et choisir un profil. La branche des écrans fournit aussi les modèles de bon et de confirmation du lot 2. Le banc vérifie les empreintes des modules et des interfaces avant de démarrer. Quand la branche contient le service 3a, on peut y lancer directement `npm run build && npm run empreintes` sans définir `SUIVI_BUILD`.

## Rejouer les contrôles

Arrêter le serveur manuel. Conserver la même variable `SUIVI_BUILD`. Le dernier essai démarre son propre serveur. Il demande Playwright pour Python et Chromium, dont le chemin peut être précisé avec `CHROMIUM`.

```sh
node --test frontend/tests/suivi.test.mjs
node frontend/commerce-suivi/tests/wasm.cjs
for width in 320 390 820 1366
do
  LARGEUR=$width python3 frontend/commerce-suivi/tests/parcours.py || exit 1
done
```

Les tests unitaires fonctionnent sans compilation du service. Les deux autres essais utilisent les modules Wasm, avec l’horloge, les identités, les minuteries et le réseau IC simulés en mémoire. Les parcours couvrent notamment les soldes et reçus, les notes internes, les chambres publiées et la séparation entre agences. Ils ne valident ni PocketIC ni une installation sur téléphone.
