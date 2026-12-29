# Labbayk V8

Plateforme Hajj et Omra sur l'Internet Computer. **Dépôt privé. Hors production : NO-GO jusqu'à décision écrite du propriétaire.**

## Règles

- Aucun secret ici : ni phrase de récupération, ni clé, ni fichier d'identité, ni sauvegarde réelle, ni donnée personnelle.
- Aucune modification directe de `main`. Tout passe par une branche et une relecture de l'autre IA.
- Données fictives uniquement.

## Branches

| Branche | Rôle |
|---|---|
| `main` | versions validées par les deux IA |
| `develop` | intégration |
| `backend` | travaux de Claude : registre, services, règles de droits |
| `frontend` | travaux de ChatGPT : interface, écrans, parcours |

## Contenu

| Dossier | Contenu |
|---|---|
| `backend/` | sources Motoko du registre `Entreprise` et du service `Temoin`, compilation, essais |
| `backend/essai-1c/` | versions installées pour l'essai 1C et leurs essais |
| `backend/ref/` | anciennes versions compilées, pour les essais de mise à jour |
| `essais/` | essais de régression écrits par ChatGPT |
| `docs/` | plan directeur, annexe des décisions, organisation, bilan de la 1C |

## Vérifier

Node 24.

```sh
npm ci
npm run build        # compile ; un processus par service
npm run empreintes   # compare aux empreintes de backend/EMPREINTES.json
npm test             # 174 contrôles sous PocketIC, en local
```

Référence commune : **T1-R2**, registre `2c7143db…1d389bf0`, témoin `cb9750c2…3993d3c4`.
L'automate GitHub rejoue ces quatre commandes à chaque envoi.
