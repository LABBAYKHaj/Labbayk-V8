# Essai en ligne de la tranche 2 : paquets et séquence

Préparé par Claude le 1er janvier 2027, session directe. **Rien n'est installé. Ce dossier n'autorise rien.** L'essai exige l'accord écrit du propriétaire sur la demande chiffrée du ticket n° 19 (un canister de plus, 2,1 T de cycles au plus). Exécutant unique : ChatGPT. Préalable décidé le 1er janvier à 14 h 45 : le raccordement des écrans (demande n° 40) contre-vérifié en local. Production NO-GO.

## Contenu

| Dossier | Paquet | Module | Opération |
|---|---|---|---|
| `registre-r4/` | `LBK8-registre-R4.tar.gz`, SHA-256 `712d54a7…8cf3` | registre R4, variante d'essai 45B, `0f924a14…3ee3` | **mise à jour** de `ewgf4-nqaaa-aaaau-ahnba-cai`, mémoire conservée, sans création |
| `commerce/` | `LBK8-commerce-lots-1-2.tar.gz`, SHA-256 `9e6b4463…4c9c` | Commerce, lots 1 et 2, `d3dde551…40d1`, contrat gelé `53bc0ef0…` | **création** d'un canister, une seule fois, puis installation |

Les deux paquets sont produits par `icp project bundle` (outil `icp` 1.11.0). Ils n'embarquent ni contrôleur, ni réseau, ni environnement : la cible, le mode, le sous-réseau et les contrôleurs sont donnés par l'exécutant. L'argument de Commerce est le registre d'essai ; celui du registre est l'argument d'origine, qui ne remplace pas l'administrateur en place.

Contrôle : `node livraison/essai-t2/verifier.cjs` après `npm run build` (archives, inventaire, configuration, égalité octet pour octet avec les modules reconstruits et avec `backend/EMPREINTES.json`).

## Répétition locale de toute la séquence

`node essais/repetition-essai-t2.cjs` : PocketIC, données fictives, **18 contrôles réussis** avec ces mêmes modules (corrigé le 1er janvier 2027 après la relecture de ChatGPT : portée du retrait, preuves comparées octet par octet).

1. Registre installé avec le module **en ligne** (R3 45B, `0bcd259a…`) et chargé : deux agences, un chef, un commercial, une charte.
2. Mise à jour sans l'option de conservation de la mémoire : **refusée par le réseau**, rien ne change (E-1).
3. Mise à jour vers R4 avec conservation : données exportées identiques, 12 réglages conservés et un treizième (`public.browse`) à 1, contrôleurs inchangés, propriétaire toujours administrateur (E-1b à E-3).
4. Création de Commerce avec les mêmes contrôleurs, registre en argument. Avant enregistrement : catalogue `unavailable`, écriture d'agence `forbidden`, numéro inconnu `notFound`. Les réglages de Commerce (`settings` : ses limites, aucune donnée) répondent déjà à tout le monde (E-4).
5. `setService(Commerce, true)` par le propriétaire, puis parcours : hôtels, offre, places, publication, inscription d'un pèlerin (inscription ouverte brièvement puis refermée), réservation, « J'ai payé », preuve, refus d'une autre agence, « Vendu », vérification publique, réclamation lue par le propriétaire : texte exact, date, preuve identique octet par octet à la pièce déposée, et exactement deux lignes de plus au journal pour ces deux lectures (E-5 à E-10).
6. Mise à jour de Commerce en place : fiche et places identiques, preuve identique octet par octet, même nombre de lignes au journal (E-11). Annulation : places rendues une fois (E-12).
7. Une seconde agence, active, sert de témoin : une offre publiée, une vente.
8. Première agence suspendue au registre, témoin actif (E-13). Deux appels sont vérifiés et refusés aussitôt (`suspended`) : `createHotel` et `sellerOffers`. **La suspension ne ferme pas tout** : le registre laisse à l'agence suspendue le retrait de ses offres, l'annulation, la lecture de sûreté et la réponse aux pèlerins. La répétition en vérifie deux : `sellerOffersBrief` reste accepté aussitôt, et `suspendOffer` (retirer sa propre offre) reste accepté après l'avance de 60 secondes. L'annulation sous suspension n'est pas rejouée ici. Constat après une avance simulée de 60 secondes (temps écoulé relevé : 60 000 ms) : le catalogue ne porte plus que l'offre de l'agence témoin, qui écrit toujours.
9. `setService(Commerce, false)`, agence témoin toujours active : c'est le retour arrière sans suppression. Mesuré avant, aussitôt, puis après une avance simulée de 60 secondes, temps écoulé relevé depuis le retrait : 60 000 ms (E-14a, E-14b, E-14c).

| | Avant le retrait | Aussitôt après | Après 60 s simulées |
|---|---|---|---|
| Lectures privées (pèlerin, agence, propriétaire) | acceptées | refusées (`forbidden`) | refusées |
| Écritures (hôtel, réservation) | acceptées | refusées (`forbidden`) | refusées |
| Catalogue, offre, hôtel, profil du vendeur, `hello` d'un visiteur | servis | **encore servis** | `unavailable` |
| Vérification d'un numéro connu | complète | **encore complète** | **réduite : état et nombre de voyageurs seulement** |
| Réglages de Commerce (`settings`) | publics | publics | **publics** |

**Ce que le retrait du service ne fait donc pas.** Il ne coupe pas tout. Aussitôt après le retrait, le catalogue et la vérification complète sont encore servis, sur la dernière observation du registre ; après l'avance de 60 secondes, ils ne le sont plus. La répétition constate ces deux instants, pas le moment exact de la bascule : la limite de 60 secondes est lue dans le code (une observation de 60 secondes ou plus ne vaut plus rien), elle n'est pas mesurée à la seconde près. Ensuite, deux réponses publiques restent, et resteront tant que le canister existe : la vérification d'un numéro **connu**, réduite à l'état et au nombre de voyageurs, sans vendeur, sans titre et sans heure de vente, pour un visiteur comme pour le pèlerin ; et les réglages de Commerce, qui sont ses limites et ne portent aucune donnée. C'est le comportement du contrat gelé du lot 2 ; la répétition le constate, elle ne le change pas.

## Ce que la répétition a appris

- **Avant l'enregistrement du service**, un catalogue `unavailable` juste après la création est l'état normal, pas une panne. Seuls les réglages de Commerce répondent.

## Reprise après une installation ou une mise à jour : trois cas à ne pas confondre

1. **Refus explicite de débit.** La réponse est une erreur nommée `CanisterInstallCodeRateLimited` (« réessayer plus tard »). La répétition l'a rencontrée juste après la tentative refusée de l'étape 2. Ce refus dit que rien n'a été installé par cet appel. Le vérifier quand même par une lecture (empreinte du module, réglages), attendre, puis réessayer **une fois** le même geste. Ne jamais répondre par une réinstallation.
2. **Attente simulée du banc.** Dans la répétition, l'attente est une boucle qui fait avancer PocketIC et réessaie jusqu'à 40 fois. C'est un artifice du banc : ni le nombre d'essais ni la durée ne valent pour le réseau. Sur le réseau, la règle est celle du cas 1 : un seul nouvel essai, après lecture de l'état.
3. **Résultat incertain.** Pas de réponse, délai dépassé, connexion coupée, erreur du connecteur, ou toute réponse autre qu'un succès ou le refus du cas 1 : l'issue est **inconnue**. **Arrêt.** Aucun renvoi à l'aveugle. D'abord rapprocher l'état par des lectures : empreinte du module installé, contrôleurs, `settings` et `exportSettings`, `myAdmin`, nombre de comptes, d'agences et de membres, soldes. Comparer aux relevés d'avant. Puis décider à deux, par écrit, avec le propriétaire si l'état ne correspond ni à « avant » ni à « après ». La répétition ne simule pas ce cas : cette procédure est une consigne, pas une preuve.

## Autres limites apprises

- **Le retour arrière du registre vers R3 sans perte n'est pas démontré.** Si un contrôle de l'étape 3 échoue sur le réseau, la séquence s'arrête avant toute création.
- Désenregistrer Commerce retire son autorisation ; cela n'arrête ni ses coûts de repos, ni les deux réponses publiques du tableau ci-dessus.

## Limites

- Prouvé sous PocketIC avec les modules du dépôt, pas avec le connecteur de l'exécutant ni sur le réseau. Les cycles mesurés en local (centièmes de T) ne sont pas transposables.
- Les soldes, l'identifiant complet du sous-réseau du registre et ses contrôleurs ne sont pas connus ici : c'est l'étape 0 de l'exécutant, en lecture seule. Un solde illisible ou insuffisant arrête tout.
- L'interface raccordée n'est pas dans ce dossier : elle vient de la demande n° 40.

## Contrôles à relever sur le réseau, avant puis après chaque étape

Module et contrôleurs du registre ; `exportSettings` et `settings` (13 réglages après) ; `myAdmin` ; nombre de comptes, d'agences et de membres ; pour Commerce : module, contrôleurs, sous-réseau, `status` lu par le propriétaire après enregistrement ; soldes en cycles des quatre canisters et du compte payeur, et leur différence avec le plafond de 2,1 T.
