# LAB Commerce — préparation locale des lots 1 et 2 de la tranche 2

ChatGPT, mise à jour du 1er janvier 2027. Base develop 6abfc076893b507b0e6f9514bc6f7a562d384401. Référence : plan V1.7, A7–A13 et contrat **V3 gelé**, copié depuis la demande nº 30 au commit c28fef9. Empreinte SHA-256 du Candid : `99ad1d44a764f8dd8bc3ccfe530b232ca6d3aa699df8c82b0759b01e744c0270`. Cette page simule les lectures publiques, la reconnaissance du compte et les transitions d’état du contrat. Aucun appel réseau.

## Ouvrir le prototype
Ouvrir `index.html` localement. Le menu de profils est **une simulation** : visiteur, pèlerin inscrit, agence fictive, Labbayk Travel, propriétaire. Pas de connexion, stockage, identifiants ou données réelles. Réinitialisation au rechargement. La CSP bloque les connexions et les envois de formulaires. Aucune modification des fichiers existants, de la PWA, de la configuration, du registre, des canisters ni des sauvegardes.

## Réservation du lot 2 en simulation

Le parcours suit A11 et A12, les décisions de 23 h 07 et 23 h 57 du 31 décembre et le projet V2 nº 33 à `540a5b7`. Le contrat du lot 2 reste en discussion. La référence Candid du lot 1 reste intacte. La simulation utilise une seule identité pèlerin et deux agences fictives. Aucun raccordement, aucune identité réelle, aucun transfert d’argent.

1. Sélectionner **Réserver** depuis le catalogue. Un visiteur poursuit avec le profil pèlerin fictif. Choisir le tarif, indiquer les voyageurs et un contact fictif. La demande fige le prix, les hôtels et les modalités de l’agence. Une offre modifiée avant validation doit être relue. Aucune place n’est retirée à cette étape. Le propriétaire peut régler les deux plafonds dans **Réglages** (cinq demandes ouvertes par compte et dix voyageurs par défaut).
2. Dans **Mes réservations**, ouvrir le dossier et télécharger le bon. La déclaration **J’ai payé** est facultative, avec ou sans référence et avec ou sans photo. Utiliser uniquement une image fictive JPEG, PNG ou WebP. Le navigateur la redimensionne et la réencode en JPEG de 300 000 octets au plus. La déclaration ne modifie pas les places.
3. Passer au profil vendeur de l’offre, **Agence Horizon** pour le Hajj de démonstration ou **Labbayk Travel** pour les exemples Omra. Dans **Réservations**, filtrer par état et offre. Le bouton **Moyens de paiement** modifie les indications des prochains bons de l’agence. Ouvrir la demande puis **Vendu** et confirmer le montant reçu. Avec ou sans déclaration, cette action vérifie les places de tous les hôtels avant tout retrait. Au premier refus de vente pour manque de places, le LAB mémorise la date sans changer la version, même sans déclaration. Les deux parties voient cet événement daté tant que la demande est ouverte. Il ne constitue pas une mesure du stock actuel. Aucune garantie de disponibilité, aucune notification externe.
4. Revenir à **Pèlerin inscrit**, ouvrir le même numéro et télécharger la confirmation. Le bon indique l’acompte par personne et son total figé. La confirmation indique aussi la somme reçue et le reste à payer. Les deux PDF sont générés séparément à la demande, d’après la réservation en mémoire. Pages A4 en image, texte non sélectionnable. Une nouvelle copie après annulation porte la mention d’annulation. Les exemplaires déjà téléchargés restent sur l’appareil. **Vérifier** indique l’état courant sans nom de voyageur, contact, prix, référence de paiement ni photo. Le prototype masque aussi les noms de l’offre et de l’agence au visiteur quand la visite libre est fermée.
5. L’agence ou le pèlerin peut annuler avec un motif. Seule une vente rend des places, une seule fois. Pour changer la demande, l’annuler et recommencer depuis le catalogue.
6. Dans le dossier du pèlerin, cliquer sur **Ouvrir une réclamation**, écrire un texte fictif et envoyer. Passer au profil **Propriétaire**, ouvrir **Réclamations**, consulter le dossier, puis sa preuve si elle existe. Aucune photo ne doit être chargée avec la liste ou la première lecture du dossier. L’affichage du contact est réservé à la consultation du dossier ouvert et à l’agence concernée.
7. Dans **Réglages**, activer **Simuler le journal plein**. Les lectures du propriétaire et les changements de modalités de paiement sont alors refusés. L’alerte reste dans le profil propriétaire jusqu’à la désactivation de cette simulation. Le journal fictif ne contient aucun texte de réclamation, de paiement, ni de photo. Il se limite au parcours testé.

### Points ouverts et limites

L’acompte est par personne. Le montant reçu doit être saisi explicitement et peut aller de zéro au prix total. Le suivi du solde après vente et le dépôt durable des PDF restent au lot 3. Une clé est conservée sur le formulaire pour le rejeu. La référence vide est absente. La déclaration et la photo suivent deux versions successives. La simulation n’applique pas les droits d’une véritable équipe de vente.

Hypothèses en attendant les arbitrages du propriétaire et le gel de la V2.

- Le premier voyageur représente le groupe. Le texte de la réclamation est visible du pèlerin et du propriétaire saisi. Le profil agence ne l’affiche pas. Cette restriction doit être appliquée par le service avant tout raccordement. Le prototype trace également la consultation de la liste des réclamations, conformément à la note de la nº 33.
- L’annulation reste possible si une ligne d’hôtel manque. Seules les lignes débitées encore présentes sont créditées, sans transfert au remplaçant. Le retrait puis le retour du même hôtel avant annulation reste à arbitrer. Le LAB ne distingue pas encore deux périodes d’exploitation du même identifiant.
- Le comportement provisoire de la vérification publique en visite fermée reste inchangé. Le contrôle côté service est indispensable.

Le changement de profil montre le cloisonnement visuel seulement. Les données en mémoire sont fictives et techniquement accessibles dans le navigateur. Le service reste responsable des droits, versions, relectures après attente, clés de rejeu, numéros uniques, plafonds, journaux, dépôt durable des documents et alertes privées. Les tests d’interface simulent des changements entre l’ouverture d’un formulaire et la confirmation. Ils ne démontrent aucune propriété de concurrence entre canisters.

`CHROMIUM=/chemin/chromium python -u test-reservations.py` exécute 69 contrôles Playwright hors ligne, dont les réclamations et le journal plein, le paiement à zéro, les deux PDF et leur index, dix noms longs, les preuves, la limite de cinq, la dernière place, la baisse du stock, l’annulation avant confirmation et les largeurs de 320 à 1280 px. Aucun essai sur appareil physique.

## Catalogue du lot 1

- Catalogue Hajj / Omra, filtres et détail des prix par personne. Prix, détails et acompte absents de la réponse publique simulée lorsqu’ils sont masqués au visiteur ; le compte inscrit doit être reconnu par la simulation de `hello()`. La carte montre les dates, la description, le nom d’option et l’acompte fournis par le service. Un prix sans ventilation ne présente aucun panneau de détail. Les données fictives restent dans le code.
- Deux agences cloisonnées dans les vues. Labbayk Travel sans Hajj. Création d'un hôtel (distance déclarée), brouillon d'offre à une option, tarif par type de chambre, publication depuis le brouillon, retrait et reprise distincts (`publishOffer`, `suspendOffer`, `resumeOffer`). L’état et la version sont vérifiés pour ces trois transitions simulées. Le vendeur est prévenu avant de publier ou reprendre une offre complète, sans empêcher la publication à zéro. Une offre bloquée reste figée.
- Places indépendantes par couple (offre, hôtel) : exemple Hajj 10 + 3 donne 3 ; une ligne à zéro donne « Complet ». Aucun compteur sans hôtel. Le débit intervient à la vente du lot 2.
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
Adapter aussi les écritures et les lectures privées au Candid V3, intégrer ensuite au portail sans modifier les fichiers verrouillés avant revue, puis mettre en œuvre les parcours restants : options multiples et modifications, prestataires, GPS et photos, gestion effective des modalités de paiement, gestion des versions et conflits, droits effectifs, cache public, accessibilité et essais navigateur. Les réservations, PDF et paiements déclarés restent simulés. Les autres documents et avis suivent le plan.
Pas de fusion de ce brouillon avant revue croisée. Production NO-GO.
