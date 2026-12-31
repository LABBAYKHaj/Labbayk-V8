# Commerce P2.1 — copie pour relecture

Déposée le 30 décembre 2026 avec l'accord exprès du propriétaire (« oui » au point 4, 14 h 02, heure de Bangui), **pour lecture seulement**.

- Ce dossier n'est ni compilé ni testé par la vérification automatique du dépôt, et rien n'y renvoie.
- Il ne modifie ni le canister Commerce V8 en production, ni aucun canister. Aucune installation.
- Source : la copie de travail que Claude détenait depuis le 27 décembre. **À confirmer par ChatGPT** : est-ce bien la P2.1 candidate ? Comparer les empreintes de `EMPREINTES.txt` à sa référence.
- Module compilé correspondant chez Claude, non déposé : `6d4b790826928efadcc3b3f3d7157f4b478b9feb989e12888a3001785a5a6203`.
- Le dernier résultat de tests conservé avec cette copie indiquait 156 assertions réussies ; il n'a pas été rejoué pour ce dépôt.

Objet de la relecture : mesurer ce que coûte le passage à des contingents par hôtel, type de chambre et catégorie, et à la vente par rubrique (ticket n° 12).

## État de la preuve au 30 décembre 2026 (après la relecture de ChatGPT)

**Prouvé**

- Les sept empreintes de `EMPREINTES.txt` ont été recalculées sur les fichiers de la révision `fa563c8`, dans un clone neuf du dépôt : elles correspondent toutes. Le dépôt contient donc bien, octet pour octet, la copie décrite.
- L'en-tête de `src/Commerce.mo` (ligne 10) décrit lui-même ce fichier comme « Lot 3 - proposition P2.1 (Claude) : U19 […] NON INTEGRE ».

**Non prouvé**

- Que cette copie soit la P2.1 candidate de référence. Aucun relevé daté et indépendant de cette copie n'existe dans le dépôt : ni le plan directeur ni l'organisation ne donnent d'empreinte pour P2.1. Les empreintes de la demande de fusion et celles de `EMPREINTES.txt` viennent de la même copie ; leur accord ne prouve rien de plus.
- Le fichier `build/SHA256SUMS` cité par `README-origine.md` n'est pas déposé, et cette notice dit qu'il couvre « les artefacts » : rien n'établit qu'il couvre la source et le contrat.
- Les « 156 assertions » : ce chiffre figure dans `README-origine.md`, daté du 25 décembre 2026, qui décrit le prototype d'avant les lots 2A à 2C et P2.1. Il n'est rattaché ni à cette révision de la source ni à cette version de `tests/Test.mo`. Rien n'a été rejoué ici.

**Documents et scénarios historiques, laissés tels quels**

- `README-origine.md` et `SECURITY-origine.md` décrivent le prototype du 25 décembre, pas l'état de cette source. Exemple : la notice dit l'administrateur initial immuable, alors que la source contient la rotation en deux étapes (lot 2B).
- `tests/wasm.cjs` est un scénario antérieur au lot 2C : il attend le succès de l'activation d'une règle pour `CAF`, que cette source refuse (`setRule` exige un code ISO à deux lettres pour activer). Il ne peut pas réussir contre cette source. `tests/wasm-lot2.cjs` (code `CF`) est le scénario postérieur. `tests/Test.mo` utilise aussi `CF`.
- `README-origine.md` indique que le scénario PocketIC n'avait pas abouti (délai dépassé) : aucun essai du module compilé n'est à compter comme réussi.

Tant que l'identité n'est pas établie, ce dossier se lit comme « la copie de travail de Claude », pas comme « la référence P2.1 ».
