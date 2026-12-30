# Livraison ciblée « version et affichage » (ticket n° 15) — interface d'essai uniquement

Préparée en local par Claude à partir de `develop` `a9f0344` (fusion de la demande n° 20). Rien n'est installé par ces fichiers.
Cible unique : `4prlh-naaaa-aaaag-azmzq-cai`. Registre et témoin non concernés. Production NO-GO.

Contenu : repère de version et bandeau « Recharger l'application », apparence par défaut sérif à 100 %, textes des codes et du navigateur. **Nouveaux en-têtes** : la page et le repère de version sont revalidés à chaque ouverture.

## Reconstruire et comparer

```
cd frontend && npm ci && cd ..
node livraison/version-affichage/verifier.mjs
```

Le comparateur sort en erreur au moindre écart. La vérification automatique du dépôt l'exécute contre les sources de `a9f0344`.

## Empreintes

| Élément | SHA-256 |
|---|---|
| `index.html` connecté, 1 566 650 octets | `b025c3c58999ddd1b26381a2e8b3963d3766b6496d8df58791dfdd75c7a536f2` |
| Référence verrouillée dont il dérive | `3e22e913b7f088bd612cb77b99fd972c6c0a959688016cbc76b2dbf71c1c5ab4` |
| `version.png`, 92 octets, identifiant `7264df2745e26bbd` | `f406970c46b37eb48ee7d79b701581d3c4105404f922ff537c9816845fc11ee5` |
| `_headers`, 167 octets | `f4d40fe9d9eaa159c42aceeb0c6c1a05fad842b4c87704ae36ca1676e79216e9` |
| Paquet, contenu TAR — **référence commune** | `dfde53547bfd98386c11fa0f26ca947e4df096881417751c9c9fa29a31aef09f` |
| Paquet `.tar.gz` (outil `icp` 1.11.0, deux fabrications identiques) | `df8ebb117191309c43a4dd1351ed86651acf217f8ad909a46c904343e58c9f03` |

Manifeste web, trois icônes, architecture ICP, module serveur, module de synchronisation et `icp.yaml` : inchangés. Le site compte désormais **huit** fichiers, le paquet onze chemins.

## Ce paquet exact a été essayé en local

Le fichier déposé est, à l'octet près, celui du relevé d'hébergement publié dans la relecture de la demande n° 20 : installation par-dessus le paquet en ligne `ce88b66b…`, puis retour arrière, sur le même canister local, avec le vrai serveur.

| Chemin | Après installation | Après retour arrière |
|---|---|---|
| `/` et `/index.html` | 200 `text/html`, `Cache-Control: no-cache` | 200, page précédente, sans `Cache-Control` |
| `/version.png`, avec ou sans paramètre | 200 `image/png`, `no-cache`, 92 octets | 404 |
| `/manifest.webmanifest`, icônes, `/.well-known/ic-architecture` | inchangés | inchangés |

Un ancien validateur reçoit la nouvelle page ; un 304 ne sort que pour la version inchangée.

## Installation

Mise à jour du canister existant, sans création (`no_create`), un seul exécutant. Relever **sept** chemins avant et après, dont `/version.png` ; contrôler l'en-tête `Cache-Control` de `/` ; module et contrôleurs inchangés.

## Retour arrière

Réinstaller `livraison/acces-appareil/LBK8-acces-appareil-interface.tar.gz`, `ce88b66b742363b74284409613bf9627663952f4a299662159b5ba24ad54b5b1`. La page précédente n'a pas le contrôle de version : rien ne casse, `/version.png` disparaît.

## Limites

- Essai local sans la passerelle publique ni ses caches, et sans navigateur réel.
- `no-cache` impose la revalidation à l'ouverture ; pour une page déjà ouverte, c'est le bandeau de l'interface qui prévient.
- La page aujourd'hui installée n'a ni l'un ni l'autre : un premier rechargement manuel reste nécessaire après cette livraison.
