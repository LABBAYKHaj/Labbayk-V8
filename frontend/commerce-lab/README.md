# LAB Commerce — préparation locale du lot 1 de la tranche 2

ChatGPT, 31 décembre 2026. Base develop 6abfc076893b507b0e6f9514bc6f7a562d384401. Référence : plan V1.7, A7–A13 et contrat **V3 gelé**, copié depuis la demande nº 30 au commit c28fef9. Empreinte SHA-256 du Candid : `99ad1d44a764f8dd8bc3ccfe530b232ca6d3aa699df8c82b0759b01e744c0270`. Cette page simule les lectures publiques, la reconnaissance du compte et les transitions d’état du contrat. Aucun appel réseau.

## Ouvrir le prototype
Ouvrir `index.html` localement. Le menu de profils est **une simulation** : visiteur, pèlerin inscrit, agence fictive, Labbayk Travel, propriétaire. Pas de connexion, stockage, identifiants ou données réelles. Réinitialisation au rechargement. La CSP bloque les connexions et les envois de formulaires. Aucune modification des fichiers existants, de la PWA, de la configuration, du registre, des canisters ni des sauvegardes.

## Parcours préparés

- Catalogue Hajj / Omra, filtres et détail des prix par personne. Prix, détails et acompte absents de la réponse publique simulée lorsqu’ils sont masqués au visiteur ; le compte inscrit doit être reconnu par la simulation de `hello()`. La carte montre les dates, la description, le nom d’option et l’acompte fournis par le service. Un prix sans ventilation ne présente aucun panneau de détail. Les données fictives restent dans le code.
- Deux agences cloisonnées dans les vues. Labbayk Travel sans Hajj. Création d'un hôtel (distance déclarée), brouillon d'offre à une option, tarif par type de chambre, publication depuis le brouillon, retrait et reprise distincts (`publishOffer`, `suspendOffer`, `resumeOffer`). L’état et la version sont vérifiés pour ces trois transitions simulées. Le vendeur est prévenu avant de publier ou reprendre une offre complète, sans empêcher la publication à zéro. Une offre bloquée reste figée.
- Places indépendantes par couple (offre, hôtel) : exemple Hajj 10 + 3 donne 3 ; une ligne à zéro donne « Complet ». Aucun compteur sans hôtel. Aucun débit à la réservation : celle-ci appartient au lot 2.
- Réglages de visite libre et de prix, contrôle des offres par état/agence, blocage motivé, suspension et agrément fictifs. Sous suspension, affichage de retrait minimal. Déblocage remis en brouillon, conformément à la décision du 31 décembre à 17 h 16. Retrait d’agrément : disparition puis retour des offres toujours publiées si l’agrément revient.
- L'interface reprend le vert et les couleurs du portail ; maquette responsive à éprouver sur téléphone, tablette, ordinateur.

- A13 : aide guidée ouverte aux visiteurs par défaut ; visite libre fermée, aucun nom d’agence, offre ou hôtel montré. Le propriétaire peut fermer l’aide séparément. Aucun modèle externe.
- Les réponses simulées `browseClosed` et `unavailable` ont des affichages distincts. Une lecture indisponible ne conserve pas les anciennes fiches. Le réglage de simulation est uniquement un banc d’essai, pas une commande du registre.

## Reconnaissance simulée du compte

Pour un inscrit, l’écran vérifie la réponse de `hello()` avant la première lecture. Le rôle sélectionné seul ne rend pas les prix visibles. Un rappel cinq secondes avant la fin peut rendre la même échéance en nanosecondes. L’écran conserve alors cette échéance et redemande la reconnaissance à expiration ou au retour sur la page. Si la visite est fermée pour un inscrit, ou si la liste lui revient avec des prix masqués, il y a au plus une nouvelle tentative de reconnaissance et une relecture. Un échec persistant efface la liste sans suggérer à l’inscrit de se réinscrire. Les réponses de démonstration sont synchrones et locales.

## Contrôles

La simulation utilise l’horloge monotone de la page pour le service fictif et le client. La durée est plafonnée à 60 secondes à partir du début de l’appel, sans dépasser l’échéance simulée. Cette origine commune ne démontre pas la synchronisation avec un serveur distant. Au raccordement, garder la borne précédente si l’échéance est inchangée et respecter tout refus du service.

- `node test-model.cjs` : 27 contrôles de modèle et génération de rendu exécutés, tous réussis (Node 24). Ce n'est pas un test de sécurité ni de backend.
- Les tests couvrent l’avance et le recul de deux minutes de l’heure civile, puis le retour au premier plan après expiration avec et sans disponibilité du registre fictif. Le scénario navigateur inclut aussi les deux décalages. Sous Playwright, l’origine de l’horloge simulée pouvait valoir −1 avant le premier appel à `performance.now()`. Sur `d39c70c`, ce cas provoquait un second `hello()` dès le premier affichage. Un test Node reproduit cette initialisation différée et vérifie l’ordre des lectures ainsi que l’horodatage obtenu. Après correction, le navigateur ne sollicite la reconnaissance qu’une fois avant le rappel prévu à 55 secondes.
- `node test-candid.cjs` (avec les dépendances de la racine disponibles) a réussi 13 contrôles, dont encodage/décodage des réponses `publicOffers` et `publicHotel` avec les types extraits du Candid gelé, prix masqués, A13, erreurs, empreinte CSP.
- `CHROMIUM=/chemin/chromium python -u test.py` : 46 contrôles réussis sur Chromium 158.0.8127.0, 320, 360, 390, 768, 1280 px. Ancienne révision b7aa8e7 : échec du démarrage, fonction globale `top`; renommage et CSP recalculée. Vérification hors réseau. Horloge simulée à 55 et 60 secondes, panne pendant une recherche et blocage pendant la saisie des places compris. Aucun test sur téléphone physique.
- Le choix du profil ne confère aucun droit réel. En production, le backend doit faire respecter tous les droits. La durée de 60 s et la perte de reconnaissance sont contrôlées avec une horloge fictive. Les vraies identités, la persistance des versions et les clés d’idempotence restent hors de cette simulation. Le service fait autorité.

- Contrôle complémentaire ponctuel du 31 décembre, hors des scripts ci-dessus. 23 vérifications réussies avec les réponses des Wasm de la demande nº 30 à `1f198d0` en mémoire sous V8, dont le rappel à 55 secondes, l’expiration à 60 secondes, le retrait et la reprise. Les réponses ont été injectées dans le rendu de la page. Le prototype reste déconnecté.

## Suite : raccordement au service après revue du backend
Adapter aussi les écritures et les lectures privées au Candid V3, intégrer ensuite au portail sans modifier les fichiers verrouillés avant revue, puis mettre en œuvre les parcours restants : options multiples et modifications, prestataires, GPS et photos, moyens de paiement gérés par l'agence, gestion des versions et conflits, droits effectifs, cache public, accessibilité et essais navigateur. Réservations/PDF, paiements déclarés, documents et avis : uniquement dans les lots prévus au plan.
Pas de fusion de ce brouillon avant revue croisée. Production NO-GO.
