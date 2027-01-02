# Après la vente · Lot 3b

Cet écran d’essai utilise des données fictives en mémoire. Il fonctionne sans compte réel et sans appel à ICP. Changer de profil permet de suivre le même séjour. Recharger la page réinitialise toutes les modifications.

## Lancer la démonstration

Depuis la racine du dépôt, avec Node 24, lancer la commande suivante puis ouvrir http://127.0.0.1:4394/ sur le même ordinateur.

```sh
node frontend/commerce-relation/service.mjs
```

Le serveur accepte uniquement la lecture des huit fichiers de l’écran sur la boucle locale. Les formulaires restent dans l’onglet. Ne saisir aucune donnée réelle.

## Parcours à vérifier

1. Choisir **Pèlerin**, publier une note seule puis la modifier avec un commentaire. Avec **Chef d’agence**, répondre une fois. Ouvrir **Visiteur** et contrôler que le numéro de réservation et le compte ne figurent pas dans l’avis.
2. Choisir **Propriétaire**, puis **Modération**. Masquer un avis signalé avec un motif. Dans les avis masqués, le dossier nº 4 n’a jamais été signalé. Son texte reste absent. Le rétablissement demande un motif. La note publique disparaît sous trois avis visibles.
3. Déposer une réclamation comme pèlerin. Le propriétaire ouvre le dossier, puis consulte séparément les versements. Ces deux lectures nécessitent chacune un clic. Après clôture, le pèlerin et le chef voient la conclusion. Seul le pèlerin retrouve son propre texte.
4. Ouvrir un dossier comme chef. Le pèlerin ne voit que la date du dépôt, y compris après la clôture. Le Commercial lit les conclusions des réclamations des pèlerins sans ouvrir les dossiers de l’agence. Les tests contrôlent aussi le refus de création au Commercial et le cas d’un prestataire agissant pour son propre compte.
5. Retirer l’agrément Hajj comme propriétaire. Vérifier sa disparition chez le visiteur. Enregistrer ensuite un document fictif complet avec le pays, l’autorité, le numéro, la saison hégirienne et l’échéance civile (dernier jour valide en UTC).

## Preuves et limites

```sh
node --test frontend/tests/relation.test.mjs
```

Le parcours Chromium est appelé depuis `frontend/tests/parcours-45.py`. Il intercepte localement les ressources du LAB à 320, 390, 820 et 1 366 pixels. Il ne nécessite pas de serveur HTTP.

Le contrat de référence est [Commerce-lot3b.did](../../contrat/Commerce-lot3b.did). Le transport sépare les lectures et les écritures. Il refuse les envois hors rôle et ignore une réponse arrivée après un changement de profil. Les tests confrontent les résultats du simulateur aux types du contrat. Ils ne prouvent pas les droits, les traces ni les écritures du service réel.

Le propriétaire masque depuis la liste des signalements avec la version lue. Depuis les avis publics, le retrait de sûreté explicite vise la dernière version, sans version lue (zéro). Seule la simulation illustre cet accord de la nº 58. Le rétablissement impose toujours la version exacte. Un signalement ne change pas la version. Le compteur indique les avis visibles signalés.

Après une réponse incertaine à l’ouverture d’un dossier, relire la liste. Dans le même profil, la même réservation conserve sa clé pour une reprise manuelle, sans stocker le texte du formulaire. Si le dépôt apparaît, utiliser « Je reconnais le dossier nº … » sur la ligne correspondante. Ce geste libère la clé sans envoi. L’écran ne déduit aucune correspondance du texte ou de la date. Changer de profil ou quitter la page perd cette protection. Ne jamais renvoyer sans vérification.

## Parcours avec les deux services locaux

Le même scénario de `tests/parcours.mjs` utilise les vues, les formulaires et le transport de l’interface avec deux sources de données. Le test Node ci-dessus utilise les acteurs simulés. Après la compilation et la vérification des empreintes du dépôt, `node frontend/tests/wasm-check.cjs` exécute aussi ce scénario avec les modules Wasm Entreprise et Commerce dans V8. Le banc vérifie les empreintes et les contrats, prépare une vente fictive puis détruit les instances en mémoire.

Le parcours couvre l’avis, la réponse, la réclamation, les versements, les conclusions, la perte de réponse après dépôt du vendeur et le retrait de l’agrément. La variante Wasm vérifie aussi les refus du registre pour la lecture seule, les limites du Commercial et la fermeture de la visite libre. L’horloge et les appels entre modules sont simulés. Aucun service en ligne, aucun paquet des lots 1 et 2 modifié. Le navigateur de démonstration reste sur les données fictives de l’onglet. Ce banc ne mesure ni les délais réseau ni le comportement sur téléphone.

Le formulaire d’avis et celui de réponse relisent `review.commentMax` dans le vecteur `settings()` avant la saisie. Le simulateur fournit ce réglage avec les bornes du contrat de service. Une valeur absente, dupliquée ou incohérente rend la saisie indisponible. Le service reste responsable de la validation à l’écriture.

Le parcours Chromium remplace en mémoire la fabrique d’acteurs du LAB. Il vérifie un plafond réduit puis une réponse perdue après enregistrement, la relecture et la reconnaissance explicite sans second envoi. Il ne valide ni un lecteur d’écran ni un téléphone physique.

Dans le seul sélecteur de la simulation, Dossiers, Comptabilité et Logistique partagent avec le Commercial la vue des conclusions de l’agence. Ces profils ne remplacent jamais une vérification de `readRequests` par le registre. Le dossier du vendeur reste réservé au Chef de l’agence.

### Chromium et modules Wasm sur données fictives

Après le parcours de démonstration, `frontend/tests/parcours-45.py` rejoue les vues à quatre largeurs avec une vente neuve par contexte. Playwright remplace uniquement dans la copie interceptée la fabrique d’acteurs et les identifiants de la vente. Un processus Node reçoit les appels par entrée standard. Le navigateur est hors ligne, la liste des fichiers et des méthodes est fermée et aucune adresse d’écoute n’est créée.

Le test perd la réponse après le premier dépôt enregistré, compte les envois, puis vérifie les deux lectures explicites du propriétaire, les quatre profils lecteurs et l’effacement de la conclusion après un refus. Il couvre aussi l’octroi, le retrait et la fermeture de la visite libre. Le registre contrôle les permissions dans les modules locaux. Le changement d’identité forcé pour le test de lecture seule ne mesure pas un délai de retrait en réseau. Ces tests ne changent ni le site d’essai ni son paquet.
