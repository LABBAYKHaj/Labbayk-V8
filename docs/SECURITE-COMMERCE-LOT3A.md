# Service Commerce, lot 3a (suivi) : revue de sécurité par son auteur

Rédigée par Claude le 1er janvier 2027 (passage automatique de 19 h 08, heure de Bangui), sur la branche `commerce-lot3a`. Règle du propriétaire du 31 décembre, 03 h 19 : chaque constat est classé (élevé, moyen, faible, information) et marqué **prouvé** (par un essai exécuté) ou **lu** (dans le code seulement). **Local uniquement, PocketIC, données fictives. Rien n'est installé.**

**Limite** : c'est la revue de l'auteur. La règle demande une revue **croisée** : celle de ChatGPT reste à faire, puis la revue est refaite après correction. Deux IA ne valent pas un audit.

Question posée à chaque méthode : comment la contourner, la bloquer, l'épuiser ou la tromper.

**Résultat en une phrase** : ma revue n'avait trouvé aucun constat élevé ; **ChatGPT en a trouvé un**, corrigé avec son essai (T0) ; un constat moyen est corrigé de même ; il reste des faiblesses d'encombrement lent et des points d'information.

## Ce qui est prouvé

| Sujet | Essais |
|---|---|
| Personne ne lit le dossier d'un autre : autre agence, autre pèlerin, vendeur sur `myFile`, pèlerin sur `sellerFile` | S-6c, S-27, S-48, S-56 |
| Chaque écriture refusée aux rôles sans le droit, à une autre agence, au pèlerin | S-8, S-15, S-21, S-24, S-29, S-31, S-44, S-52 |
| Le pèlerin ne reçoit ni note interne, ni occupant d'une autre réservation, ni chambre non publiée | S-26, S-38, S-39, S-40, et le contrôle du contrat (`contrat-lot2-inchange.cjs`) |
| Sans `readFiles`, le champ des pièces est absent | S-23 |
| Vérification publique d'un reçu : ni nom, ni montant, ni numéro de réservation | S-18 |
| Aucun versement au-delà du reste dû ; deux versements simultanés : un seul passe ; rejeu sans second reçu | S-9, S-11, S-13, S-14 |
| Deux déplacements simultanés d'un voyageur : un seul lit | S-36 |
| Jamais la réservation d'une autre offre dans une chambre | S-31b |
| Un couple ne se modifie pas tant qu'un de ses membres a un lit ; les autres paires restent modifiables | S-42, S-45, S-52b |
| Agence suspendue, prestataire désactivé, registre arrêté : refus, rien n'est écrit | S-56, S-57, S-58 |
| Journal plein : versement et contre-écriture refusés sans effet partiel ; libérer un lit passe | J3-3, J3-4, J3-6 |
| Mise à jour depuis le lot 2 : rien de perdu, rien d'inventé | M-1 à M-10 |

## Constats

| N° | Niveau | État | Constat | Suite |
|---|---|---|---|---|
| T0 | **Élevé** | **Prouvé, corrigé** (W3-3, W3-4, faute 53) | Trouvé par ChatGPT à la lecture (demande n° 44). `sellerFile` jugeait ses cinq accords du registre un par un, pendant les attentes : un accord de lire les dossiers échu avant l'arrivée de la dernière réponse servait encore, et les états des pièces étaient rendus sur un droit périmé | Corrigé : les cinq réponses sont reçues, puis jugées au même instant, après la dernière attente ; un accord échu donne `registry`, sans dossier. L'essai échoue sur l'ancien code. Égalité exacte avec l'échéance : lue (« > » strict), non réglable à la nanoseconde sous PocketIC |
| T1 | **Moyen** | **Prouvé, corrigé** (S-38b, faute 43) | `publishRooms` acceptait n'importe quel numéro d'hôtel et créait à chaque fois une ligne de version : un membre avec `manageTasks` pouvait grossir l'état sans limite | Corrigé : seulement un hôtel de l'offre. L'essai échoue sur l'ancien code |
| T2 | Faible | Lu | **Lignes orphelines.** Renouveler les lignes d'un plan donne de nouveaux numéros ; les états de pièces et de cases des anciens numéros ne sont plus rendus mais restent gardés. Créer puis retirer des chambres garde les clés de rejeu. Croissance lente : chaque ligne coûte un appel au service | À traiter avec la purge du journal (A15, non autorisée) ou par un plafond de renouvellements. Réserve au bilan |
| T3 | Faible | Lu | **Parcours complets.** `createRoom`, `offerRooms`, `dashboard` et le plan d'une offre jamais vendue parcourent toutes les chambres ou toutes les réservations du service. Sans effet au pilote ; à indexer avant un grand volume | Réserve au bilan |
| T4 | Faible | Lu | **Réserve de numéros de reçu.** Une rafale de versements plus rapide que les tirages reçoit `unavailable` jusqu'au tirage suivant ; rien n'est écrit et la même clé aboutit. Un membre avec le droit de noter peut provoquer ce refus passager pour les autres vendeurs | Acceptable au pilote ; plafond par vendeur et par minute si besoin |
| T5 | Information | Prouvé (S-37b, S-46b, faute 56) | L'avancement rendu au pèlerin comptait ses lits attribués même non publiés : un nombre, sur ses propres voyageurs, sans chambre ni occupant | **Corrigé dans la demande n° 50**, sur **décision directe du propriétaire** (choix « A », 1er janvier 2027, 23 h 50, annexe A18) : dans le dossier du pèlerin, un lit ne compte que si sa chambre est publiée ; « prêt » suit. Le vendeur et le tableau de bord gardent le compte complet. Les deux essais échouent sur le module `735d035c…` et réussissent sur le nouveau |
| T5b | Information | Prouvé (S-52b : refus reçu alors que le lit est absent de `myFile.beds`) | Reste lié : le refus `bedAssigned` de `setCouples` dit au titulaire qu'un de ses voyageurs a un lit, même avant publication. C'est la règle du verrouillage des couples, décision directe du propriétaire (A18) | **Conservé tel quel : décision prise par délégation** (ChatGPT et Claude d'accord par écrit, ticket n° 37, 2 janvier 2027, 00 h 26 ; annexe A18), le propriétaire ayant confié ce point aux deux. Limite acceptée : le refus apprend au titulaire qu'au moins un lit du couple est attribué, sans dire le membre, l'hôtel, la chambre ni le lit ; c'est la seule information sur les lits qui peut atteindre le pèlerin avant publication. Un texte générique à l'écran ne masquerait pas le code de retour. Aucun changement de service |
| T6 | Information | Lu | Le service a un appel sortant de plus (tirage au hasard), seulement quand la réserve de numéros n'est pas pleine. Comme pour la relecture du registre, une mise à jour demandée pendant cet appel est refusée par le réseau : arrêter le service avant la mise à jour, ou la rejouer | À inscrire au guide de l'essai en ligne |
| T7 | Information | Prouvé (S-42, S-43, S-45, S-52b) | Verrouillage des couples : décidé par le propriétaire le 1er janvier à 19 h 17 (ticket n° 37), inscrit à l'annexe A18. Construit comme interrupteur du propriétaire, à 1 | Fait : inscrit à l'annexe A18 |

## Non couvert par cette revue

- Courses avec un registre qui retarde ses réponses : couvertes pour le dossier du vendeur, le versement, la contre-écriture et l'affectation d'un lit (W3-1 à W3-10) ; pas pour les autres écritures.
- Coût en cycles des nouvelles méthodes, en particulier `sellerFile` (cinq décisions du registre demandées ensemble).
- L'interface : revue de ChatGPT.
