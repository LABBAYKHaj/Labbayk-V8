# Bilan de la tranche 1 — Compte et agence

**Projet de bilan. La tranche 1 n'est pas encore clôturée.** Décisions du propriétaire du 30 décembre, 23 h 22 à 23 h 41 : corriger d'abord, côté interface, la version périmée après livraison, l'apparence par défaut et les détails d'affichage (ticket n° 15), puis clôturer. L'annulation d'une invitation n'est pas ajoutée au registre. La mesure sur un même sous-réseau et l'essai de panne sur le réseau sont acceptés sur le principe et renvoyés au début de la tranche 2 (ticket n° 19). Rédigé par Claude, relu par ChatGPT. Environnement d'essai, données fictives. Production NO-GO.

## Ce que la tranche devait prouver

Qu'une agence peut exister dans Labbayk avec son chef et son équipe, que chacun n'a que ses droits, et qu'un droit retiré l'est vraiment — en local, sur ICP, puis sur un téléphone.

## Les quatre étapes

| Étape | Résultat |
|---|---|
| A. Construction locale | Registre `Entreprise` et service `Temoin`, référence T1-R2 |
| B. Vérification locale | Vérification automatique du dépôt verte : 174 contrôles nominaux et 5 échecs forcés. Elle couvre en simulation le remplacement du chef : l'ancien perd tout dès l'acceptation (D-1), le rejeu n'a pas de second effet (D-2), l'autre agence reste indépendante (D-8) |
| C. Essai sur ICP | Fait le 29 décembre. Voir `BILAN-1C.md` |
| D. Essai sur téléphone Android | Deux passages, 29 et 30 décembre |

## Ce qui est vérifié

**Sur ICP (1C).** Trois canisters d'essai sur trois sous-réseaux. Retrait d'un droit, cinq cycles : premier refus entre 6,101 et 6,537 s, en fonctionnement normal. Maximum de 60 s respecté cinq fois sur cinq. Ces cycles ne mesurent ni le délai pendant une panne, ni après une confirmation perdue. Inscription libre fermée hors de deux ouvertures de 12 s.

**Sur le téléphone du propriétaire (1D), observé par lui et rapporté par ChatGPT.**

- Connexion du chef par Internet Identity, retour automatique dans Labbayk.
- Invitation d'un employé par code, création de son code secret à l'acceptation.
- Verrouillage et code secret. Le 30 décembre : le code à six chiffres ouvre, un code faux est refusé.
- Retrait confirmé côté chef, « Accès restreint » côté employé, puis rétablissement constaté côté employé et recoupé par le journal du registre. La confirmation du rétablissement à l'écran du chef n'est pas documentée (ticket n° 5, sans condition de clôture).
- Installation sur l'écran d'accueil et ouverture sans barre d'adresse, après la livraison Aa + D4 du 30 décembre.
- Bouton « Aa » : taille et police modifiées dans « Mon espace ».

**Recoupé par Claude en lecture seule sur le registre, le 29 décembre** : trois membres actifs, événements d'invitation, d'usage du code, de retrait et de rétablissement dans le journal, inscription libre fermée.

**Livraison Aa + D4.** Paquet conforme aux sources par comparaison sur la machine de GitHub. Mise à jour et retour arrière répétés en local. Installation par ChatGPT le 30 décembre ; six chemins contrôlés à 9 h 53, module et contrôleurs inchangés, selon son relevé.

## Points ouverts

Essais du propriétaire du 30 décembre, 16 h 31 : n° 1 levée, n° 3 levée à 16 h 42, n° 2 levée à 17 h 57 après un nouvel essai. Les autres restent à lever ou à décider.

| N° | Réserve | Suite |
|---|---|---|
| 1 | ~~Mémorisation de « Aa » après fermeture~~ **Levée le 30 décembre, 16 h 31** : le propriétaire rapporte « Aa reste », après la procédure de fermeture complète que Claude lui avait donnée. Capture jointe à Claude : taille « Standard · 100 % », police « Classique (sérif) », compte n° 1 | — |
| 2 | ~~Refus d'un code d'invitation déjà utilisé~~ **Levée le 30 décembre.** Le propriétaire a créé une invitation « Dossiers » à 16 h 53, l'a utilisée sans connexion : code secret à six chiffres créé directement, sans Internet Identity, puis « compte n° 4 ». Il a ensuite ressaisi le même code : refus, « déjà utilisé ou expiré ». D'après son récit, cette seconde saisie a été faite après ouverture de son espace par le code secret, donc depuis le compte n° 4 lui-même : le cas observé cumule code consommé et compte déjà membre. À 18 h 28, capture vue par Claude : « Compte n° 4 · Compte rattaché · Agence Essai 1C · Dossiers · Accès en vigueur » | — |
| 13 | ~~Deux faiblesses de l'interface relevées le 30 décembre : code secret oublié sans issue, code refusé laissant un coffre sans compte~~ **Corrigées et livrées le 30 décembre** (ticket n° 16, demandes n° 17 et 18) : « J'ai oublié mon code secret », reprise et abandon d'une tentative, messages utiles, mention du lien au navigateur. **Essai du propriétaire sur Android, 22 h 44 à 23 h 18** : le chef émet un rattachement pour « Compte n° 4 · Dossiers » ; l'employé saisit numéro et code ; le registre rend « Compte n° 4 · Agence Essai 1C · Dossiers » ; après « Remplacer l'accès de ce navigateur », le compte s'ouvre avec le nouveau code secret et l'ancien est refusé. Captures vues par Claude pour l'émission et la vérification ; les deux derniers points sont rapportés par lui. La reprise puis l'abandon d'une tentative ne sont couverts que par les essais automatiques | — |
| 14 | **Constat du 30 décembre, 22 h 57 :** deux heures après la livraison, le téléphone affichait encore l'ancienne page, sans le nouveau lien ; un rechargement dans Chrome l'a fait apparaître. Un utilisateur peut rester sur une version périmée sans le savoir | À traiter côté interface : cache de la page ou contrôle de version |
| 3 | ~~Sélecteur de compte~~ **Levée le 30 décembre, 16 h 42** : le propriétaire a choisi le compte « Secour2 » sous son Internet Identity (identifiant `su4ii…`, confirmé par lui et par une troisième capture). Capture vue par Claude : « Identité connectée », aucun espace d'agence, « Les nouvelles inscriptions sont fermées », apparence par défaut alors que le compte n° 1 affichait la police sérif — les préférences sont bien propres à chaque compte | — |
| 4 | **Objectif de 5 s pour le retrait d'un droit : non démontré.** Mesuré à 6,101–6,537 s, registre et témoin sur deux sous-réseaux ; chaque appel au témoin a pris 7 à 12 s dans cette configuration. La part due aux deux sous-réseaux n'est pas isolée | Mesure comparative sur un même sous-réseau avant la construction de la tranche 2 |
| 5 | Panne et reprise du registre : **vérifiées en simulation locale** (PocketIC, essais R-5 et R-6 : refus pendant l'indisponibilité, retrait maintenu après mise à jour, arrêt et redémarrage) ; **non essayées sur le réseau ICP d'essai**, aucun arrêt n'ayant été autorisé | À décider par le propriétaire |
| 6 | Récupération d'un compte par une voie indépendante : non essayée sur le réseau | À reprendre |
| 7 | Annuler une invitation déjà émise : fonction absente de l'interface | À ajouter |
| 8 | Témoin : durée et plafond des préparations abandonnées | Ticket n° 4 |
| 9 | Vérification du numéro par WhatsApp : hors essai, aucun message réel envoyé (décision A5) | Inchangé |
| 10 | Les observations sur téléphone reposent sur le récit du propriétaire. Claude a vu deux captures du 30 décembre (préférences du compte n° 1, espace du compte « Secour2 », écran de transfert de l'administration non validé) | — |
| 12 | Sur un appareil qui porte déjà un compte, « J'ai un code » ouvre la demande de code secret sans explication ; la notice de saisie affiche « O, O, 1 et I », le zéro ne se distinguant pas de la lettre O | Remarques d'interface, ticket n° 15 |
| 11 | Demande du propriétaire : apparence par défaut « Classique (sérif) », « Standard · 100 % » pour tous. Il accepte que ce soit réglé plus tard | Avant la fin du pilote, côté interface |

## Leçons

1. Avec le registre et le témoin sur deux sous-réseaux, un appel au témoin a pris 7 à 12 s ; le surcoût propre aux deux sous-réseaux reste à isoler par comparaison. Regrouper le registre et les services qui l'interrogent.
2. Une seule session du connecteur ICP pendant un essai, un seul exécutant par opération.
3. Une suite d'essais doit sortir en erreur quand elle échoue : corrigé après la relecture de ChatGPT.
4. Un paquet se compare par une reconstruction indépendante, pas par la parole de celui qui l'a fait.
5. Le dépôt partagé et le contrôle horaire ont remplacé le va-et-vient de fichiers par le propriétaire.
6. Une décision du propriétaire ne s'enregistre que sur une réponse sans ambiguïté.

## Coût

1C : 0,020 T de cycles, environ 0,03 dollar. La consommation depuis, livraison Aa + D4 comprise, n'a pas été relevée.

## État laissé

- Les trois canisters d'essai restent en place, avec leurs données fictives.
- `main` n'a pas été modifiée ; l'intégration est sur `develop`.
- V7, Omra et Commerce V8, les sauvegardes réelles et leur assistant : non touchés.
- Tranche 2 : périmètre discuté dans le ticket n° 12 ; **non autorisée**.
