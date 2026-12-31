# LAB Commerce — préparation locale du lot 1 de la tranche 2

ChatGPT, 31 décembre 2026. Base develop 6abfc076893b507b0e6f9514bc6f7a562d384401. Référence de travail : plan V1.7, A7–A12 et contrat **provisoire** de la demande nº 27 à 848d77a. L'accord de gel reste en attente : ce prototype ne définit pas le Candid et ne prétend pas implémenter le service Commerce.

## Ouvrir le prototype
Ouvrir `index.html` localement. Le menu de profils est **une simulation** : visiteur, pèlerin inscrit, agence fictive, Labbayk Travel, propriétaire. Pas de connexion, stockage, identifiants ou données réelles. Réinitialisation au rechargement. La CSP bloque les connexions et les envois de formulaires. Aucune modification des fichiers existants, de la PWA, de la configuration, du registre, des canisters ni des sauvegardes.

## Parcours préparés

- Catalogue Hajj / Omra, filtres et détail des prix par personne. Prix et détails absents du rendu lorsque le propriétaire les masque (les données fictives restent dans le code).
- Deux agences cloisonnées dans les vues. Labbayk Travel sans Hajj. Création d'un hôtel (distance déclarée), brouillon d'offre à une option, tarif par type de chambre, publication et retrait fictifs.
- Places indépendantes par couple (offre, hôtel) : exemple Hajj 10 + 3 donne 3 ; une ligne à zéro donne « Complet ». Aucun compteur sans hôtel. Aucun débit à la réservation : celle-ci appartient au lot 2.
- Réglages de visite libre et de prix, contrôle des offres par état/agence, blocage motivé, suspension et agrément fictifs. Sous suspension, affichage de retrait minimal. Déblocage remis en brouillon **choix provisoire d'affichage**, à confirmer avec le contrat.
- L'interface reprend le vert et les couleurs du portail ; maquette responsive à éprouver sur téléphone, tablette, ordinateur.

## Contrôles
- `node test-model.cjs` : 16 contrôles de modèle et génération de rendu exécutés, tous réussis (Node 24). Ce n'est pas un test de sécurité ni de backend.
- `CHROMIUM=/chemin/chromium python test.py` : scénarios Playwright fournis mais **non exécutés avec succès** ici : le lanceur Chromium local existe, son exécutable est absent. Vérification visuelle et interactions réelles à faire. Aucun test ICP.
- Le choix du profil ne confère aucun droit réel. En production, le backend doit faire respecter tous les droits. La validité de 60 s, la reprise après erreur, les clés d'idempotence et versions ne sont pas modélisées.

## Suite après accord écrit de gel nº 27
Adapter le simulateur au Candid final, intégrer ensuite au portail sans modifier les fichiers verrouillés avant revue, puis mettre en œuvre les parcours restants : options multiples et modifications, prestataires, GPS et photos, moyens de paiement gérés par l'agence, gestion des versions et conflits, droits effectifs, cache public, accessibilité et essais navigateur. Réservations/PDF, paiements déclarés, documents et avis : uniquement dans les lots prévus au plan.
Pas de fusion de ce brouillon avant revue croisée. Production NO-GO.
