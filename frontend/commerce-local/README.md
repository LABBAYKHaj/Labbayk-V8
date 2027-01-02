# Commerce local · Lots 1 et 2 · Ticket nº 19

Test sur données fictives. Cette construction laisse inchangés le portail livré, sa configuration, le paquet D4 et la simulation historique de `commerce-lab/`. Ne jamais y entrer de données personnelles ni de preuves réelles.

## Préparer la copie de travail

À la racine du dépôt, avec Node 24 et les dépendances des deux fichiers de verrouillage.

```sh
npm ci
npm run build
npm run empreintes
npm --prefix frontend ci
npm --prefix frontend run build
npm --prefix frontend test
```

Le compilateur vérifie la page verrouillée, les interfaces générées, le Candid du lot 2 et les deux Wasm avant de construire la page en mémoire. Un écart de référence arrête la construction. Le dossier de livraison ne reçoit aucun fichier Commerce.

Pour le nº 19, le build courant de Commerce peut dépasser le lot 2. Le portail, les deux transports et le banc utilisent les 46 méthodes gelées. Le contrat `contrat/Commerce-lot2.did` et le module `backend/ref/Commerce-lot2.wasm` doivent concorder avec les empreintes du dépôt et celles du portail. L’interface `frontend/reference/Commerce-lot2.idl.cjs` provient du contrat gelé au format de `backend/idl-gen.cjs` et conserve l’empreinte déjà exigée par le portail. Ne pas la régénérer depuis un service plus récent.

Le test `frontend/tests/commerce-lot2.test.mjs` vérifie les références, les modes des appels et le refus de copies altérées, sans instancier le module. La suite frontend inclut aussi les droits, les réservations et l’horloge avec transport simulé. La compilation des deux variantes et les parcours du banc avec les services restent à jouer séparément.

## Essai depuis la passerelle locale PocketIC

Préparer une seule instance de test, avec progression automatique du temps, horloge proche de celle du navigateur et passerelle HTTP en boucle locale. Dans le banc, créer les deux canisters locaux vides avant de lancer le serveur ci-dessous avec leurs identifiants et le port de la passerelle. Attendre la lecture des identifiants publics à l’étape 1 avant d’initialiser les deux modules à l’étape 2.

```sh
node frontend/commerce-local/serveur.mjs "$PORT_PASSERELLE" "$ID_R4" "$ID_COMMERCE" 4381
```

1. Ouvrir `http://127.0.0.1:4381/` dans des profils de navigateur temporaires distincts, sans extensions. L’écran initial crée un signataire éphémère par onglet et affiche uniquement son identifiant public. Le portail attend le clic pour contacter la passerelle. Le port du portail est modifiable par le quatrième argument. La passerelle doit autoriser cette origine et les lectures certifiées du SDK.
2. Dans le banc de services local, initialiser `backend/essai-1c/Entreprise/build/Entreprise.wasm` (R4 45B) avec l’identifiant public du propriétaire de test, puis `backend/ref/Commerce-lot2.wasm` avec le principal de R4. Déclarer Commerce dans le registre. Préparer les agences, les rattachements fictifs, les conditions acceptées et l’ouverture des inscriptions dans ce banc. Le jeu reproductible est décrit par `init` dans [tests/banc.cjs](tests/banc.cjs). Le serveur d’interface ne crée et n’installe rien.
3. Choisir **Ouvrir le portail**, puis **Se connecter**. Pour les identifiants publics précédents, utiliser **Identité locale éphémère**. Pour le pèlerin, on peut créer un compte avec le téléphone fictif et le coffre de la tranche 1. Utiliser un navigateur vierge par compte d’appareil. Après verrouillage, une identité éphémère disparaît. Pour la remplacer, repartir de la page initiale et rattacher le nouvel identifiant sur le banc. Un compte d’appareil se rouvre avec son code.
4. Ouvrir **Offres et réservations**. Les accès sont relus depuis R4 et Commerce. Le service tranche à chaque appel. Les deux acteurs partagent le même agent et la même identité. Le navigateur récupère la clé racine du banc local uniquement. Aucune connexion Internet Identity, aucun choix manuel de rôle ni aucun jeu de données de secours.
5. Créer un hôtel et une offre, saisir les places, publier, réserver, télécharger le bon, déclarer un paiement fictif et envoyer une image de test. Vérifier la vente et sa confirmation PDF, le retour unique des places après annulation, l’ouverture d’une réclamation, la confidentialité du texte et le refus d’une autre agence. Vérifier le numéro en visite libre et fermée. Enfin retirer les droits en cours de session. Relever les deux SHA Git, les empreintes, la version de PocketIC et les résultats du parcours depuis la page.

La fermeture de session efface les opérations en attente de l’interface. Tant que la session est ouverte, la reprise d’une création incertaine conserve sa clé et sa saisie. Après une fermeture, consulter d’abord la liste sur le service. La mise en arrière-plan ferme la vue Commerce et efface le formulaire affiché. Les téléchargements PDF restent sur l’appareil.

À l’échéance, les lectures métier, les envois et la navigation dans Commerce s’arrêtent. Pendant la vérification, on peut continuer à écrire dans un nouvel hôtel, une nouvelle offre ou la recherche d’un numéro. Le champ reste en place. Les noms issus du service, les choix d’hôtels et le résultat précédent sont masqués. Les dossiers, listes et modifications préremplies restent entièrement masqués. Aucun brouillon n’est enregistré dans le navigateur.

La reprise exige les mêmes droits et une nouvelle échéance. Un refus, une erreur ou dix secondes écoulées depuis l’échéance ferment la vue. Une réponse tardive ne la rouvre pas. Après une reprise, il faut valider soi-même pour envoyer. Si une opération était déjà en cours à l’échéance, consulter la liste avant de la retenter.

### Heure du service et durée des droits

Le SDK vérifie le certificat de la réponse à `hello`. L’interface soustrait l’heure de ce certificat de `validUntil`, puis décompte cette durée dès le départ de l’appel avec `performance.now()`. Le trajet et les lectures de droits sont donc compris dans la limite de 60 secondes. Une échéance déjà observée ne peut jamais être repoussée par le cache. S’il reste moins de trois secondes pour ouvrir le dossier, la vue reste vide ou masquée jusqu’à expiration, puis l’interface relit les droits. Deux nouvelles tentatives au plus sont permises. Un refus du service ou l’absence d’heure certifiée bloque l’accès. Aucune écriture métier n’est rejouée.

Sur la passerelle, garder l’heure du banc assez proche de celle de l’appareil pour les contrôles du SDK. Vérifier le renouvellement avec une avance de 20 et 40 secondes, en visite et avec un compte. La correction concerne la durée d’affichage des droits. Elle ne modifie ni la signature des requêtes ni les limites d’horloge de la passerelle.

## Répétition sans passerelle

Dans un environnement disposant de Playwright Python et de Chromium, depuis la racine. La variable facultative `CHROMIUM` désigne l’exécutable. `WIDTHS` sélectionne les largeurs du parcours global, les quatre formats étant activés par défaut.

```sh
node --test frontend/commerce-local/tests/*.test.mjs
node frontend/commerce-local/tests/parcours-wasm.cjs
python frontend/commerce-local/tests/offres-parcours.py
python frontend/commerce-local/tests/parcours.py
WIDTHS=820 FIN_MS=600 python frontend/commerce-local/tests/parcours.py
python frontend/commerce-local/tests/horloge.py
python frontend/commerce-local/tests/saisie.py
```

Le banc charge R4 recompilé et le Wasm gelé de Commerce lot 2 et leurs interfaces. V8 reproduit l’API IC en mémoire. Les appels interservices et les règles métier passent par les modules. L’adaptateur transmet les appels Candid par entrée et sortie standard et réveille le minuteur du service. Les identifiants de l’environnement V8 ne sortent jamais sur le réseau. La page de cette répétition utilise `connect-src 'none'`. Son transport de test est exclu de la page PocketIC.

- Le test des offres cible les formulaires, les photos, les prix multiples, l’agrément, les places, les prestataires et la modération. Son cadre contrôle les permissions d’affichage de façon isolée.
- Le parcours global utilise le portail, quatre sessions, les dossiers et les PDF. À 320 px, il perd volontairement la réponse à une réservation et rejoue la même clé. À 390 px, il inscrit le pèlerin avec le coffre, publie une nouvelle offre et rouvre le compte avec le code. Les quatre formats retardent une réponse au-delà du verrouillage.
- `FIN_MS` cible la dernière seconde de la reconnaissance du pèlerin. L’essai mesure la marge réelle du premier `hello`, retarde de 1,1 seconde la réponse du dossier et exige une nouvelle échéance, une seule lecture du dossier et le même numéro affiché.
- Le parcours d’horloge compare cinq visiteurs (−40, 0, +10, +20 et +40 secondes) et deux chefs d’agence (+20 et +40 secondes) à 8, 45, 75 et 110 secondes, puis vérifie la fermeture sur refus du registre. L’heure simulée vient du banc V8.
- Le test de saisie utilise les vrais écrans avec une session et des réponses simulées. Il retarde `hello` de 3,5 secondes à l’échéance, vérifie le texte, le curseur et le défilement sur quatre largeurs, puis contrôle les refus, la perte de session et une réponse au bout de 11 secondes. Il vérifie aussi deux renouvellements successifs sur une offre et l’absence d’envoi automatique.
- Le banc V8 ne vérifie ni les signatures sur le transport HTTP, ni le consensus, ni les frais, ni les délais d’une réplique. Rejouer le parcours sur PocketIC avant de valider cette correction.

## Deux limites du contrat à examiner

- L’agrément Hajj exige la version que l’agence voit sur sa fiche. Le propriétaire la saisit explicitement. Il n’existe pas de lecture dédiée à cette version côté propriétaire.
- En suspension simple, le registre peut encore autoriser l’annulation de précaution tout en refusant la liste complète des réservations. Le numéro public ne donne ni l’identifiant interne ni la version. L’interface garde les dossiers fermés et propose le retrait des offres si autorisé. Un moyen de retrouver la référence minimale pour annuler reste à préciser avec le responsable du service.

Production NO-GO.
