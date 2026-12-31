# LAB Commerce — préparation locale du lot 1 de la tranche 2

ChatGPT, 31 décembre 2026. Base develop 6abfc076893b507b0e6f9514bc6f7a562d384401. Référence : plan V1.7, A7–A13 et contrat **V3 gelé**, copié depuis la demande nº 30 au commit c28fef9. Empreinte SHA-256 du Candid : `99ad1d44a764f8dd8bc3ccfe530b232ca6d3aa699df8c82b0759b01e744c0270`. Cette page simule les réponses des lectures publiques du contrat ; elle ne prétend pas implémenter le service Commerce.

## Ouvrir le prototype
Ouvrir `index.html` localement. Le menu de profils est **une simulation** : visiteur, pèlerin inscrit, agence fictive, Labbayk Travel, propriétaire. Pas de connexion, stockage, identifiants ou données réelles. Réinitialisation au rechargement. La CSP bloque les connexions et les envois de formulaires. Aucune modification des fichiers existants, de la PWA, de la configuration, du registre, des canisters ni des sauvegardes.

## Parcours préparés

- Catalogue Hajj / Omra, filtres et détail des prix par personne. Prix, détails et acompte absents de la réponse publique simulée lorsqu’ils sont masqués au visiteur ; un compte inscrit conserve la lecture. Les données fictives restent dans le code.
- Deux agences cloisonnées dans les vues. Labbayk Travel sans Hajj. Création d'un hôtel (distance déclarée), brouillon d'offre à une option, tarif par type de chambre, publication et retrait fictifs.
- Places indépendantes par couple (offre, hôtel) : exemple Hajj 10 + 3 donne 3 ; une ligne à zéro donne « Complet ». Aucun compteur sans hôtel. Aucun débit à la réservation : celle-ci appartient au lot 2.
- Réglages de visite libre et de prix, contrôle des offres par état/agence, blocage motivé, suspension et agrément fictifs. Sous suspension, affichage de retrait minimal. Déblocage remis en brouillon, conformément à la décision du 31 décembre à 17 h 16. Retrait d’agrément : disparition puis retour des offres toujours publiées si l’agrément revient.
- L'interface reprend le vert et les couleurs du portail ; maquette responsive à éprouver sur téléphone, tablette, ordinateur.

- A13 : aide guidée ouverte aux visiteurs par défaut ; visite libre fermée, aucun nom d’agence, offre ou hôtel montré. Le propriétaire peut fermer l’aide séparément. Aucun modèle externe.
- Les réponses simulées `browseClosed` et `unavailable` ont des affichages distincts. Une lecture indisponible ne conserve pas les anciennes fiches. Le réglage de simulation est uniquement un banc d’essai, pas une commande du registre.

## Contrôles
- `node test-model.cjs` : 16 contrôles de modèle et génération de rendu exécutés, tous réussis (Node 24). Ce n'est pas un test de sécurité ni de backend.
- `node test-candid.cjs` (après `npm ci` à la racine) : 10 contrôles, dont encodage/décodage des réponses `publicOffers` et `publicHotel` avec les types extraits du Candid gelé, prix masqués, A13, erreurs, empreinte CSP.
- `CHROMIUM=/chemin/chromium python -u test.py` : 30 contrôles réussis sur Chromium 143.0.7499.0, 320, 360, 390, 768, 1280 px. Ancienne révision b7aa8e7 : échec du démarrage, fonction globale `top`; renommage et CSP recalculée. Vérification hors réseau. Aucun test sur téléphone physique.
- Le choix du profil ne confère aucun droit réel. En production, le backend doit faire respecter tous les droits. La validité de 60 s, la vérification de `hello`, la reprise après erreur, les clés d'idempotence et les vraies versions ne sont pas modélisées. La simulation ne contrôle pas les droits : le service fait autorité. Le prix et l’état public sont rendus depuis les réponses simulées, non depuis une source réseau.

## Suite : raccordement au service après revue du backend
Adapter aussi les écritures et les lectures privées au Candid V3, intégrer ensuite au portail sans modifier les fichiers verrouillés avant revue, puis mettre en œuvre les parcours restants : options multiples et modifications, prestataires, GPS et photos, moyens de paiement gérés par l'agence, gestion des versions et conflits, droits effectifs, cache public, accessibilité et essais navigateur. Réservations/PDF, paiements déclarés, documents et avis : uniquement dans les lots prévus au plan.
Pas de fusion de ce brouillon avant revue croisée. Production NO-GO.
