# Livraison ciblée Aa + D4 — interface d'essai uniquement

Préparée en local par Claude à partir de `develop` `f7888f1`. Rien n'est installé par ces fichiers.
Cible unique : `4prlh-naaaa-aaaag-azmzq-cai`. Registre et témoin non concernés. Production NO-GO.

## Reconstruire

```
cd frontend && npm ci && cd ..
node livraison/aa-d4/construire.mjs /chemin/vers/un/dossier/vide
```

Le script travaille sur une copie, vérifie qu'elle redonne d'abord la référence verrouillée Aa
`a3bd0aaa…`, applique les deux mêmes retouches du générateur qu'en 1C, construit le HTML connecté,
puis lui applique `packageD4` du dépôt. Il affiche les sept lignes de `EMPREINTES-SITE.txt`.
Deux constructions successives donnent les mêmes octets.

## Empaqueter

Dans un dossier neuf : `icp.yaml` de ce dossier, `site/` produit ci-dessus, et `wasm/` avec les
deux modules DFINITY déjà présents dans le paquet 1C :

| Fichier | SHA-256 |
|---|---|
| `wasm/static-site.wasm.gz` (Certified Assets 1.0.0) | `1b518cfbaec12ff9873151472b8a009182cdd14e4b3517b9fd5048b598fd5ab1` |
| `wasm/sync.wasm` | `6deedcc2127a3bda014af9e08aff83ee58c95125050acb296676aa234906a08e` |
| `icp.yaml` (inchangé depuis la 1C) | `b793eb4765862d37c19f576c51e92f26be10f34b3854b521e06055d5d55ed7d2` |

Puis `icp project bundle --output LBK8-AaD4-interface.tar.gz`, outil `@icp-sdk/icp-cli` 1.11.0.

| Paquet | SHA-256 |
|---|---|
| Contenu TAR, après décompression — **référence commune** | `9b1200305b717e946222190447e6f10d2c37dcfeea9fcbfd2b61583dbec2b54a` |
| Fichier `.tar.gz` obtenu chez Claude | `8cef00d35a2503203258ae2c7a50485f791a85a3f8bcfa3f18a25da76fd7408a` |

Le paquet est aussi déposé ici, à la demande du propriétaire : `livraison/aa-d4/LBK8-AaD4-interface.tar.gz`. Vérifier son empreinte avant tout usage.

Comme en 1C, l'empreinte du `.tar.gz` peut varier selon la bibliothèque de compression : c'est celle du TAR qui fait foi.

## Retour arrière

Réinstaller le paquet de l'étape 1 de la 1C, `LBK8-1C-etape1-interface.tar.gz` :
`.tar.gz` `0e4d04017c10db1ff7c7e9f7f9da86849068a820bdf1be3e19cded7b76f94dee`,
TAR `63f812e2eeb1eb2becd4ea2674211d63150c5214291a0ff116c58d8b3e3938ca`,
`index.html` `6899ceaf0beb3b20c2b0c84e59fa15ac85d2b53387568e290f23409e1f4e0733`.
Il se trouve dans `Labbayk-V8-Paquet-1C-47.zip`, déjà remis.

## Limites de la vérification locale

Les types servis ont été relevés avec le vrai serveur sur le paquet D4 verrouillé (mêmes noms de
fichiers, même serveur). La répétition « mise à jour par-dessus l'état 1C puis retour arrière »
n'a **pas** été faite : à contrôler sur le canister d'essai après installation.
