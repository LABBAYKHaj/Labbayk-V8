# Bilan de l'essai 1C — 29 décembre 2026

Environnement d'essai sur ICP, données fictives. Production NO-GO.

## Ce qui a été installé

| Canister | Identifiant | Sous-réseau | Module |
|---|---|---|---|
| Interface | `4prlh-naaaa-aaaag-azmzq-cai` | `lspz2`, 13 nœuds | DFINITY Certified Assets 1.0.0, `1b518cfb…98fd5ab1` |
| Registre | `ewgf4-nqaaa-aaaau-ahnba-cai` | `c4isl`, 13 nœuds | `c6eb6e4a…886f92f9` |
| Témoin | `pbxds-kqaaa-aaaam-ajwca-cai` | `4ecnw`, 13 nœuds | `c0090dab…4f81a1d3` |

Contrôleurs des trois : le compte NNS du propriétaire et son identité de déploiement. Modules et contrôleurs prouvés par certificats du réseau, vérifiés hors ligne.

## Résultats

- Retrait d'un droit, cinq cycles : premier refus entre 6,101 et 6,537 s après l'événement de retrait. **Maximum de 60 s respecté 5 fois sur 5. Objectif de 5 s non démontré.**
- À chaque cycle : dernière décision accordée avant le retrait, première décision suivante refusée, action préparée refusée à sa conclusion, aucun rétablissement spontané après deux minutes.
- Chaque appel au témoin : 7 à 12 s, registre et témoin étant sur deux sous-réseaux.
- Inscription libre : fermée dès l'installation ; ouverte deux fois, 12,3 s puis 12,2 s, pour créer le compte du chef puis celui du membre.
- Consommation : 0,020 T sur 4,930 T, soit environ 0,03 dollar.

## Leçons

1. Placer sur le même sous-réseau le registre et les services qui l'interrogent ; à mesurer avant la tranche 2.
2. Une seule session du connecteur ICP pendant un essai.
3. Le connecteur refuse les méthodes dont le nom évoque une opération financière : `redeem` a été refusé. À prendre en compte en nommant les méthodes.
4. Le Candid doit être public pour que le connecteur puisse écrire.
5. Une archive gzip n'est pas reproductible d'une machine à l'autre ; comparer l'empreinte du contenu.

## Non couvert

Entrée par code d'invitation sur le réseau ; panne et reprise du registre ; récupération indépendante ; écrans du retrait dans l'interface réelle ; téléphone réel, étape 1D.
