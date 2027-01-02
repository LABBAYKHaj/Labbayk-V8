# Labbayk V8 — Annexe au plan directeur : décisions postérieures à la version 1.6

Cette annexe enregistre les décisions du propriétaire prises après le 28 décembre 2026. A1 à A6 complètent la version 1.6. A7 à A12, des 30 et 31 décembre 2026, sont résumées dans la section 7.5 du plan, version 1.7. Une décision plus récente prime sur une plus ancienne.

---

## A1 — Délai de retrait des droits (28 décembre 2026)

**Critère obligatoire de validation de la tranche 1.**

| Élément | Décision du propriétaire |
|---|---|
| Objectif en fonctionnement normal | 5 secondes |
| Délai maximum obligatoire | 60 secondes |
| Départ du délai | L'enregistrement de la demande par le serveur |
| Portée | Tous les services concernés, y compris les sessions déjà ouvertes |
| En cas de panne | À l'expiration des 60 secondes, toute opération reposant sur une autorisation qui ne peut plus être vérifiée est refusée |
| Après panne, redémarrage ou confirmation perdue | Aucun ancien droit n'est rétabli automatiquement |
| Affichage | Trois états : « retrait demandé », « retrait confirmé », « vérification indisponible » |
| Choix technique (D7) | Tranché ensuite : voir A2 |
| Preuve exigée | Le respect des 60 secondes est démontré par essai, y compris en panne et en confirmation perdue |

### Remarques de Claude, sans valeur de décision

Aucun obstacle technique majeur. Trois conséquences à connaître avant la tranche 1.

1. **L'exigence oriente le choix technique.** Avec la transmission poussée, une copie locale des droits ne peut pas rester valable plus de 60 secondes : il faudrait la renouveler en permanence pour chaque agence, même sans activité. À partir de la mesure du message 26 (31,38 millions de cycles par transmission) et d'un renouvellement toutes les 30 secondes, cela représente un ordre de grandeur de 45 dollars par agence et par an, **estimation non mesurée**. L'interrogation directe n'a aucun coût au repos et vérifie à chaque opération. Une solution mixte est possible : renouveler seulement pendant qu'une agence est active.
2. **Refuser en cas de doute a un prix.** Si le service des agences est indisponible plus de 60 secondes, les opérations qui en dépendent s'arrêtent partout. C'est le comportement voulu. Question à traiter en tranche 1 : les actions de sûreté qui ne font que réduire un risque, comme retirer une offre, doivent-elles suivre la même règle ?
3. **L'objectif de 5 secondes** est réaliste quand les services sont voisins sur le réseau, plus serré sinon. Il sera mesuré dans l'environnement d'essai. Le maximum de 60 secondes ne pose pas de difficulté de principe.

### Lien avec le défaut R1e

Correction retenue par Claude et ChatGPT : pendant un changement de chef, toute nouvelle émission déplace le numéro et l'empreinte de la cible vers le nouvel état. À valider par essai en tranche 1.

---

## A2 — Mécanisme de transmission des droits, D7 (28 décembre 2026)

**Décision du propriétaire : interrogation directe pour le pilote.**

| Élément | Décision |
|---|---|
| Mécanisme | Chaque service interroge le registre Entreprise avant toute opération nécessitant une autorisation d'agence |
| Motifs | Simplicité, coûts maîtrisés au démarrage, rapidité du retrait |
| Exigences maintenues | Celles de A1 : 5 secondes visées, 60 secondes au plus, refus si les droits ne sont pas vérifiables, aucun rétablissement automatique |
| Autorisation reçue trop tard | Refusée ou revérifiée |
| Scénario R9 | À traiter : autorisation devenue obsolète pendant une opération |
| Défaut R1e | À corriger selon la piste 1 |
| Évolutivité | L'architecture doit permettre de passer plus tard à la transmission poussée ou à une approche combinée, si les mesures réelles le justifient |
| Interdit | Développer les deux mécanismes en même temps |
| Preuve exigée | Toutes ces exigences sont démontrées par essai |

### Remarques de Claude, sans valeur de décision

Aucun obstacle technique majeur.

- La remarque 1 de A1 sur le coût de renouvellement permanent **ne s'applique plus** : l'interrogation directe n'a pas de coût au repos. Surcoût mesuré au message 26 : environ 14 millions de cycles par opération sensible, sur services factices.
- L'évolutivité demandée est déjà prévue par le contrat v2.2 : la réponse du registre porte un numéro d'état et une date limite de validité. Une copie locale pourra s'y appuyer plus tard sans changer le contrat.
- R9 a été observé dans l'essai du message 26 ; la parade prévue est de revérifier le numéro d'état juste avant d'écrire. À démontrer en tranche 1.
- La remarque 2 de A1 reste entière : si le registre est indisponible, les opérations qui en dépendent s'arrêtent. Avec l'interrogation directe, l'arrêt est immédiat, sans attendre 60 secondes.

---

## A3 — Trois formats d'affichage dès la tranche 1 (28 décembre 2026)

**Décision du propriétaire.** Mobile, tablette et ordinateur, dans une seule application web.

| Élément | Décision |
|---|---|
| Mobile | Interface pour smartphone, navigation tactile simple |
| Tablette | Interface intermédiaire, portrait et paysage |
| Ordinateur | Espace de travail professionnel : navigation latérale, tableaux, recherches, filtres, classements, plusieurs panneaux, clavier et souris |
| En commun | Même compte, mêmes identifiants permanents, mêmes données, mêmes services, mêmes règles, mêmes droits, même assistant, même identité visuelle |
| Interdit | Dupliquer systématiquement les services ou les canisters pour un format |
| Responsabilités | ChatGPT : les trois expériences visuelles. Claude : serveur et contrats d'interface compatibles avec les trois |
| Côté serveur, dès la tranche 1 | Même compte sur plusieurs appareils ; sessions indépendantes ; cohérence entre appareils ; modifications simultanées et conflits ; pagination ; retrait des droits sur toutes les sessions et tous les appareils, selon A1 |

### Contraintes serveur relevées par Claude, sans valeur de décision

Aucun obstacle majeur. La décision est cohérente avec le plan : une seule application, donc une seule adresse, ce qui renforce la fondation « adresse stable ».

1. **Sessions.** Sur ICP, le serveur ne tient pas de session : il reconnaît un compte, pas un appareil. Conséquence favorable : un droit retiré l'est sur tous les appareils à la fois, puisque le contrôle se fait à chaque opération (A2). Limite : « voir mes appareils connectés » ou « déconnecter cet appareil-là » demanderait un registre de sessions, qui n'est pas prévu en tranche 1. À décider plus tard si le besoin existe.
2. **Conflits.** Chaque objet modifiable porte un numéro de version ; une modification préparée sur une version périmée est refusée avec un motif distinct, pour que l'écran propose de recharger. L'ordinateur à plusieurs panneaux rend ce cas plus fréquent.
3. **Listes pour l'ordinateur.** Tableaux, filtres et classements imposent que le tri et le filtrage soient faits par le serveur, avec une pagination par repère stable et non par numéro de page. À intégrer aux méthodes de liste du contrat, dans le périmètre de la tranche 1.
4. **Cohérence entre appareils.** Le serveur ne prévient pas les appareils. Chaque appareil demande à peu de frais « quelque chose a-t-il changé ? » grâce à un numéro d'état, puis ne recharge que si nécessaire.
5. **Écrans à plusieurs panneaux.** Prévoir des lectures groupées, pour éviter une rafale d'appels à l'ouverture d'un tableau de bord.

---

## A4 — Connexion : Internet Identity pour le chef d'agence, accès simple pour les autres (28 décembre 2026)

**Décision du propriétaire**, inspirée de sa plateforme de cotisation déjà en service sur ICP.

| Qui | Comment il entre |
|---|---|
| **Chef d'agence** | Internet Identity et moyen de récupération. Obligatoire pour lui seul |
| **Pèlerin** | Inscription libre : un bouton, puis un code secret. Aucun code à demander, aucune permission |
| **Personnel d'une agence** | Code d'invitation à usage unique émis par le chef. Le code porte l'agence et le rôle |
| **Second téléphone** | Le titulaire génère lui-même un code sur l'appareil déjà reconnu |
| **Téléphone perdu, personnel** | Code de rattachement émis par l'agence qui l'a fait entrer, et elle seule |
| **Téléphone perdu, pèlerin** | Code de rattachement émis par une agence où il a une réservation. **À construire en tranche 2**, avec les réservations |

**Règles des codes.** 8 signes, sans 0, O, 1, I. Valables 24 heures. Usage unique. Tirés avec le hasard du réseau.

**Sur le téléphone.** Code secret de 6 chiffres obligatoire. La clé reste sur l'appareil, chiffrée par ce code. Verrouillage à la fermeture et après un temps d'inactivité, qui est un réglage. Attente croissante après des essais faux.

**Précision de la décision D8.** D8 reste entière pour les comptes à moyen de récupération personnel, donc pour les chefs d'agence. Un compte entré par code dépend de l'agence qui l'a fait entrer : elle peut le rattacher, il ne peut pas rejoindre une autre agence ni devenir chef. Il devient indépendant dès qu'il enregistre son propre moyen de récupération ; l'agence ne peut alors plus le rattacher.

**Limites acceptées, à connaître.**
- Le chef pourrait remettre un code de rattachement à une autre personne, qui agirait à la place du membre. C'est inscrit au journal de l'agence, mais ce mode demande de faire confiance au chef.
- Un compte libre sans réservation, dont le téléphone est perdu, ne peut pas être retrouvé : la personne en recrée un.
- Si les données du navigateur sont effacées, il faut un nouveau code.
- Pour l'argent réel et les documents réels, le code seul ne suffira pas : protection supplémentaire à définir le moment venu.

**État.** Partie serveur construite et testée en local par Claude (message 32), sur une copie séparée. La référence commune R1 reste intacte tant que ChatGPT n'a pas relu. Le code secret, le chiffrement de la clé et le verrouillage sont à faire côté écrans.

---

## A5 — Inscription du grand public par numéro de téléphone, vérifié par WhatsApp (28 décembre 2026)

**Décision du propriétaire.** Priorité à la simplicité pour le grand public : l'inscription se fait avec le numéro de téléphone, comme sur WhatsApp. **En premier, uniquement pour ceux qui ont WhatsApp** : le code de vérification est envoyé sur WhatsApp. Le SMS n'est pas retenu pour l'instant.

| Élément | Décision ou conséquence |
|---|---|
| Identifiant du grand public | Le numéro de téléphone |
| Vérification | Code à 6 chiffres envoyé sur WhatsApp |
| SMS | Non retenu en premier. Tarif relevé vers le Cameroun : environ 0,32 dollar par message chez un fournisseur international, contre de l'ordre d'un centime pour un code WhatsApp (tarif Cameroun à vérifier) |
| Personne sans WhatsApp | Passe par une agence, avec un code d'invitation ou de rattachement (A4) |
| Téléphone perdu | Nouveau code WhatsApp sur le même numéro ; à défaut, code de rattachement d'une agence |
| Chef d'agence | Inchangé : Internet Identity et moyen de récupération (A4) |
| Personnel | Inchangé : code d'invitation du chef (A4) |

**Ce que cette décision rend nécessaire, et qui n'est pas autorisé à ce jour**
- Un compte professionnel WhatsApp validé par Meta, au nom du propriétaire ou de sa société.
- Une petite passerelle hors ICP qui envoie le code : la documentation ICP déconseille de garder une clé d'accès payante dans un canister. C'est la décision H4 du plan.
- Un budget d'envoi, et une limite de codes par numéro et par jour contre la fraude.
- Le numéro est une donnée personnelle : déclaration et avis juridique.

**Ce qui peut se construire en local dès maintenant** : le numéro comme information du compte, unique ; le lien entre un numéro vérifié et un compte ; un service de vérification simulé. L'envoi réel reste hors périmètre local.

**Limites connues** : inscription à faire avant le départ, car un pèlerin sans réseau à La Mecque ne reçoit pas de code, sauf en Wi-Fi ; vol de numéro par duplicata de carte SIM ; numéros réattribués ; protection supplémentaire à prévoir pour l'argent et les documents réels.

**Complément décidé le même jour : en attendant l'envoi automatique**

| Voyageur | Règle |
|---|---|
| Client d'une agence | Numéro confirmé par l'agence, sans envoi de code |
| Membre d'un groupe ou d'une communauté | L'organisateur du groupe confirme et rattache ses membres, comme une agence. Il se connecte avec Internet Identity et invite par code à usage unique |
| Voyageur en solo | Compte utilisable sans confirmation pour préparer son propre voyage, avec rappel d'ajouter un second appareil |
| Tous | Vérification automatique par WhatsApp dès que le compte professionnel Meta est prêt |

Trois niveaux : **non confirmé** (inscription libre) ; **confirmé** (par une agence ou un organisateur) ; **vérifié** (code WhatsApp).

**Risque accepté : le compte Meta n'est pas garanti.** Meta peut refuser la vérification, suspendre un compte ou changer ses tarifs. WhatsApp reste donc un moyen parmi d'autres, remplaçable : la confirmation par l'agence ou l'organisateur demeure toujours possible, et un autre canal (SMS d'un opérateur local) pourra être ajouté sans changer les écrans.

---

## A6 — Règle générale du propriétaire : ouverture, assistance, simplicité, souplesse (28 décembre 2026)

**Règle générale, qui s'applique à toutes les tranches.**

1. **Tout reste faisable et optionnel.** Les possibilités discutées (messages avant réservation, code WhatsApp, niveaux de confirmation, médias, limites) sont des options que le propriétaire active, désactive ou ajuste. Aucune n'est figée dans le code.
2. **Le visiteur libre voit le maximum d'informations** (sauf si le propriétaire ferme la visite libre : A10), sans inscription : offres, agences, achats groupés, règles par pays, pages d'information.
3. **Le visiteur libre peut utiliser l'assistant.** *Réservé aux inscrits le 31 décembre 2026 à 05 h 20 (A8), puis **rétabli pour tous le même jour à 17 h 25 (A13)** : cette règle est de nouveau en vigueur.*
4. **L'assistant a les outils nécessaires** pour guider les nouveaux venus, les aider à s'inscrire, puis aider les inscrits à faire le reste.
5. **Simplicité pour l'usager** : c'est la règle qui l'emporte en cas de doute.
6. **Souplesse des ajustements** : le propriétaire règle la plateforme sans nouvelle version.

**Conséquences pour la construction, proposées par Claude**

| Sujet | Traduction technique |
|---|---|
| Options | Un tableau de réglages unique, tenu par le propriétaire, journalisé, avec des valeurs de départ prudentes. Chaque fonction lit ses réglages au lieu de porter des nombres |
| Visiteur | Des lectures publiques, sans connexion : offres (déjà en place), fiche publique des agences (à ajouter), règles par pays (déjà en place) |
| Jamais public | Autres pèlerins, réservations, discussions, groupes, équipe interne d'une agence, brouillons, journaux |
| Assistant du visiteur | Informations publiques seulement. Il explique, guide vers l'inscription et prépare les formulaires |
| Assistant de l'inscrit | Les droits de la personne, jamais plus. Il prépare, la personne confirme (décision D2, inchangée) |
| Outils de l'assistant | Les lectures d'aide en codes déjà construites (`myHints`, `agencyHints`), le niveau d'accès (`myAccess`), et les mêmes méthodes que les écrans. Aucune porte réservée à l'assistant |

**Garde-fous conservés.** L'assistant ne valide rien seul. Un visiteur ne peut rien écrire. L'usage de l'assistant par les visiteurs est limité par un réglage, pour maîtriser le coût quand un vrai modèle sera branché. Ce qui touche aux droits, à l'argent et aux données personnelles reste soumis aux règles déjà décidées, quel que soit le réglage.

---

## A7 — Périmètre de cette version (30 décembre 2026, ticket n° 12)

- **Gestion pour l'agence, huit éléments** : offre avec options d'hébergement ; places ; suivi de l'acompte et du solde, sans paiement réel ; fiche du voyageur ; état des pièces ; répartition des chambres ; liste de contrôle ; tableau de bord. Le moyen de paiement de l'agence est affiché.
- **Hajj** : seulement par les agences agréées par l'autorité, marquées par le propriétaire. Forfait complet, détaillé pour information, ordinaire ou VIP. Hôtels par paires La Mecque et Médine ; le pèlerin choisit la paire ; l'agence répartit les chambres et indique le nombre de lits au plus par chambre.
- **Omra** : par toute agence aux documents valides. Forfait ou par rubrique (billet, hébergement, visa, transport). **Le forfait affiche le montant de chaque rubrique.** Hébergement facultatif ; le pèlerin choisit l'hôtel et le type de chambre, de 2 à 8 lits ; **le prix par personne dépend du type de chambre**.
- **Hôtel** : fiche avec position GPS ; distance calculée par la plateforme, sinon distance déclarée et signalée comme telle.
- **Hommes et femmes séparés ; couples mariés en chambre de 2.** Le pèlerin indique homme, femme ou couple. L'agence attribue chambre et lit.
- **Prestataires agréés par Labbayk** (visa, hébergement, billet ; pas le transport) : un compte par prestataire, sans équipe. Labbayk est garant du sérieux et du recours ; le paiement va directement au prestataire.
- **Labbayk Travel** est une agence comme les autres, sans Hajj. Elle a le même accès au catalogue public que les autres. Elle ne voit les données privées d'aucune autre agence, et aucune autre ne voit les siennes.
- **Paiement par Labbayk avec commission** : version Pro, plus tard (activité réglementée, partenaire agréé, avocat).
- **Étape « passage à l'échelle »** après le pilote : charge, coût, langues et pays, secours, droit, assistance. Objectif du propriétaire : jusqu'à un à deux millions d'utilisateurs.

## A8 — Accès, inscription, messagerie, avis (31 décembre 2026, 05 h 20, ticket n° 22)

- Chacun **regarde** les agences et les offres. Il faut être **inscrit** pour réserver, écrire, noter et utiliser l'assistant.
- Inscription par numéro de téléphone et code par **SMS ou WhatsApp**, puis nom, et photo facultative. La confirmation du numéro par une agence est **fermée par le réglage existant** ; rien n'est retiré.
- Réservation directe, sans étape « rejoindre ». Une réservation acceptée fait du voyageur un client : groupe privé du départ, dossier, responsables ; l'agence peut retirer un client.
- Un inscrit peut écrire à une agence avant de réserver, et à un prestataire. **Les messages directs entre pèlerins sont retirés.**
- Avis publics sur les agences et les prestataires, réservés aux clients ayant réservé, avec signalement.
- Audio réservé aux agences et aux prestataires ; durée maximale réglée par le propriétaire.
- **Codes d'invitation et de rattachement : 8 signes conservés**, risque accepté pour le pilote. **Délai de 24 h sur les changements de secours : reporté à avant la production.**
- Consigne : ne pas trop casser ce qui est déjà construit.

## A9 — Revue de sécurité à chaque tranche (31 décembre 2026, 03 h 19)

Règle dans `docs/ORGANISATION.md`. Première application : registre R3, `docs/SECURITE-R3.md`. Le propriétaire a autorisé le 31 décembre à 12 h 36 la mise à jour du registre d'essai vers R3.

## A10 — Réglage « Visite libre » (31 décembre 2026, 12 h 46)

Le propriétaire peut, depuis son tableau, exiger l'inscription avant toute visite. Départ : visite libre ouverte. Fermée : sans compte, seuls l'accueil et l'inscription sont visibles ; le refus est appliqué par les services, pas seulement par l'écran. Un inscrit sans réservation voit tout.

## A11 — Paquet de décisions de la tranche 2 (31 décembre 2026, 13 h 13, « Oui a tout »)

Texte complet dans le ticket n° 22. Retenu, hors réservation (voir A12) :

- Au pilote, le code d'inscription est simulé ; aucun vrai SMS. Un numéro = un compte. Nom obligatoire.
- L'agence crée et publie ses offres seule ; le propriétaire peut suspendre une offre ou une agence.
- Fiche hôtel créée par l'agence, 5 photos au plus. Prix par personne, en francs CFA pendant le pilote.
- 10 voyageurs au plus par réservation. Annulation par le voyageur ou par l'agence, avec un motif.
- Acompte et solde notés par l'agence seule ; le voyageur voit les siens.
- Pièces du voyageur : un état par pièce, sans dépôt de fichier au pilote.
- Avis : une note par réservation ; le propriétaire peut masquer un avis.
- Audio des agences : 1 minute au plus, réglable.
- **Méthode** : construction locale de la tranche 2 autorisée, trois lots à la suite ; niveau orange reconduit ; ajout au registre des lectures nécessaires au service Commerce ; choix techniques entre Claude et ChatGPT ; un essai sur téléphone par lot.
- **Non couverts, accord écrit séparé** : création du canister Commerce sur le réseau d'essai ; canister de mesure et test de panne ; cycles ; contrôleurs ; vrais SMS ou WhatsApp ; données réelles ; production.

## A12 — Règle de réservation simplifiée (31 décembre 2026, 14 h 17 à 14 h 35, « Oui publie »)

Remplace la retenue de 2 heures décidée à 13 h 11 le même jour, ainsi que les points 9 et 10 et le comptage du point 13 du paquet de 13 h 13 (A11). Aucune retenue, aucune échéance, aucune suppression ni validation automatique.

1. Le pèlerin réserve ; s'il est nouveau, il s'inscrit dans le même parcours. L'inscription reste possible à tout autre moment (pour écrire, utiliser l'aide, ou voir le catalogue si la visite est fermée). Une réservation garde un responsable et la liste des voyageurs.
2. La demande est à l'état **Réservé**. La plateforme dépose dans sa boîte un **bon de réservation** en PDF : agence, offre, hôtels éventuels, voyageurs, montant, moyens de paiement acceptés par l'agence.
3. Il paie l'agence directement ; l'acompte fixé par l'agence suffit. Il peut ne rien déclarer, appuyer sur « J'ai payé » sans photo, ou joindre une seule photo réduite par son téléphone. La photo est lisible par lui, par l'agence concernée, et par le propriétaire seulement en cas de réclamation. La déclaration ne change ni l'état ni les places : l'agence peut marquer « Vendu » sans elle.
4. L'agence appuie sur **Vendu** : les places diminuent du nombre de voyageurs ; le pèlerin reçoit la **confirmation de réservation** en PDF.
5. L'agence ou le pèlerin peut **annuler**, avec un motif écrit. Annuler une demande « Réservé » ne rend aucune place ; annuler une vente rend une seule fois les places retirées. À zéro place : « Complet ».

**Dernière place** : deux demandes « Réservé » peuvent coexister. Avec une place restante et deux « Vendu » simultanés, une seule vente réussit. L'agence reste responsable de ses ventes hors plateforme.

**Décidé par le propriétaire le 31 décembre 2026 à 15 h 30** : le pèlerin devient client de l'agence, avec le droit de la noter, à partir de l'état « Vendu ». Les moyens de paiement affichés sur le bon sont tenus par l'agence seule ; le propriétaire peut bloquer une offre ou suspendre l'agence.

**Places** : un seul nombre par hôtel d'une offre, que l'agence augmente ou diminue elle-même, car elle vend aussi hors plateforme. Pour une paire d'hôtels, chaque hôtel a son nombre. Une prestation sans hôtel n'a aucun compteur. L'agence répond de ses places ; la plateforme ne garantit pas contre une double vente. Pas de comptage par type de chambre ni par catégorie : homme, femme, couple et type de chambre souhaité sont des informations.

**Paiement fait, plus de place** (décision du 31 décembre 2026, 15 h 00) : la réservation reste « Réservé » ; les deux parties sont prévenues en privé ; l'agence propose une autre option ou rembourse elle-même. La plateforme ne rembourse rien et ne promet aucun remboursement automatique ; le pèlerin garde son recours auprès du propriétaire. Aucun passage à « Vendu » sans places suffisantes.

**Texte en tête du bon de réservation**, proposé par ChatGPT et retenu : « Ce bon enregistre votre demande. Les places restent disponibles à la vente jusqu'à la confirmation de l'agence. »

**Principe** : toute règle doit pouvoir être ajustée après développement ; ce qui est un chiffre ou un interrupteur est construit comme réglage du propriétaire.

## A13 — Assistant ouvert à tous (31 décembre 2026, 17 h 25)

Mots du propriétaire : « Assistant ia pour tout le monde ». Cette décision remplace, sur ce seul point, celle de 05 h 20 (A8) qui réservait l'assistant aux inscrits.

- Le visiteur sans compte peut utiliser l'assistant, comme le prévoyait A6. Le réglage `assistant.visitor` reste à 1 ; rien à changer sur le réseau d'essai.
- Le reste d'A8 ne change pas : il faut être inscrit pour réserver, écrire et noter.
- Garde-fous conservés : l'assistant du visiteur ne lit que des informations publiques ; son usage reste plafonné par le réglage `assistant.visitorDaily` (20 par jour au départ) ; le propriétaire peut le refermer par le réglage.
- **Décidé à 17 h 50** : quand la visite libre est fermée (A10), l'assistant d'un visiteur sans compte explique la plateforme et guide vers l'inscription, sans montrer d'agence ni d'offre.

## A14 — Objectif « plus tard » : programme d'innovation du Hajj, édition 2028 (31 décembre 2026, 21 h 18)

Le propriétaire a signalé le programme « Innovation et entrepreneuriat » du ministère saoudien du Hajj et de la Omra pour le Hajj 1448 (2027), et a répondu « Oui » à son inscription dans la liste « plus tard ». **Aucune candidature à l'édition 2027** ; rien n'est construit pour cela.

**Faits lus le 31 décembre 2026, dans la presse, non vérifiés auprès du ministère** : dépôt des dossiers sur le portail Nabtaker jusqu'au 16 janvier 2027 ; six domaines, dont l'intelligence artificielle et les services aux pèlerins ; entreprise basée en Arabie saoudite, n'ayant jamais participé ; capacité de servir au moins 50 000 pèlerins ; solution prête pour la saison ; évaluation sur l'innovation, l'état de préparation, la capacité à grandir et le coût.

**Écart de Labbayk à cette date** : pas d'entité en Arabie saoudite ; pilote limité à 20 000 comptes, sans essai de charge ; production fermée.

**Ce que cela oriente, sans rien autoriser** : l'étape « passage à l'échelle » après le pilote vise une preuve de charge à 50 000 utilisateurs au moins ; la question d'un partenaire ou d'une société en Arabie saoudite relève d'un conseil juridique local, à la charge du propriétaire. Les conditions de l'édition 2028 seront à relire quand elles paraîtront.

Sources : Saudi Gazette, Gulf News, Aaj English TV, The Islamic Information, articles des 29 et 30 décembre 2026.

## A15 — Journal plein, profil du prestataire, plafond des moyens de paiement (31 décembre 2026 et 1er janvier 2027)

1. **Journal plein** (31 décembre, 23 h 57) : une action qui exige une trace est refusée tant que la trace ne peut pas être écrite. Les retraits de sûreté (retirer ou bloquer une offre, retirer un agrément, désactiver un hôtel ou un prestataire) passent toujours.
2. **Profil public d'un prestataire** (31 décembre, 22 h 57, reconfirmé à 23 h 45) : seulement s'il est actif et a au moins une offre publiée.
3. **Plafond des changements des moyens de paiement** (1er janvier, 01 h 40, « Oui d'accord ») : 5 par vendeur et par jour au départ, réglable par le propriétaire de 1 à 100. Le jour est compté en temps universel : le compteur repart à 01 h à Bangui.

**Limite connue** : le budget de traces des moyens de paiement (20 000 lignes) est commun à tous les vendeurs et ne se renouvelle pas. Une fois plein, plus aucun vendeur, même nouveau, ne peut changer ses moyens de paiement ; les retraits restent possibles. L'archivage, qui rendrait de la capacité, est à étudier au lot 3 ; il n'est pas autorisé par cette annexe.

## A16 — Six règles du lot 2 contre l'encombrement (1er janvier 2027, 09 h 15, « Oui aux 6 règles du lot 2 »)

Suite de la revue de sécurité du lot 2 (`docs/SECURITE-COMMERCE-LOT2.md`, constats R1, R2, R3, R4, R6). Tous les chiffres sont des réglages du propriétaire.

1. **Demandes par jour** : 10 réservations créées par personne et par jour au plus (`reservations.perDay`, 1 à 100). Seules les créations réussies comptent ; annuler n'en rend pas. Jour compté en temps universel, comme en A15.
2. **« J'ai payé »** : compte une seule fois par réservation ; le même appui répété ne change rien. Le pèlerin peut corriger sa référence ou déposer une photo 5 fois au plus en tout (`reservation.paymentEdits`, 1 à 20), tant que ce n'est pas « Vendu ».
3. **« Vendu » sans trace possible** : refusé. L'annulation passe toujours.
4. **Stockage des preuves** : 10 Mo par personne (`proofBytes.perAccount`). La preuve d'une demande annulée est gardée, mais le pèlerin peut la retirer lui-même pour libérer sa part.
5. **Preuve après « Vendu »** : figée. Plus d'ajout, de changement ni de retrait, même si la vente est annulée ensuite.
6. **Retour de places à l'annulation** : jamais au-dessus du maximum autorisé, jamais en dessous du chiffre déjà saisi par l'agence ; la part non rendue pose « places à vérifier ». Cette règle précise A12.

**Septième règle, décidée le 1er janvier 2027 à 10 h 50 (« Oui »), proposée dans les mêmes termes par Claude et ChatGPT** : réclamation ouverte, la photo de preuve présente est figée, ni remplacée ni retirée, même après annulation ; s'il n'y a pas encore de photo et que la demande est encore « Réservé », le pèlerin peut en déposer une, une seule fois. Le blocage dure tant que la réclamation existe ; la clôture d'une réclamation sera conçue au lot 3 et libérera la photo. D'ici là, cette photo reste comptée dans la part de stockage du pèlerin.

## A17 — Décisions prises par délégation, lot 2 (1er janvier 2027)

Prises au titre de la délégation technique du propriétaire du 1er janvier 2027, 01 h 50 (`docs/ORGANISATION.md`). Le propriétaire peut revenir sur chacune.

1. **Fusion du contrat du lot 2 dans `develop`** (11 h 04, demande n° 33) : oui, à la révision exacte `1a7235ee1c6bf77d953b979cd28bf2b49736b063`. Accord écrit de ChatGPT, 9 contrôles GitHub verts ; fusion faite par Claude à 11 h 09. Contrat version 3 gelé, empreinte `53bc0ef0bee1f9f571b0b0535ce8925d41184d11bf34f80f66210f101bc4f8e4`.
2. **Fusion du service de réservation du lot 2 dans `develop`** (11 h 11, demande n° 34) : oui, à la révision exacte `cf33ad0ca6da24dd39e8955ed5f32d334e409977`. Avis d'ensemble favorable et accord écrit de ChatGPT, 17 contrôles GitHub verts ; fusion faite par Claude à 11 h 20. Aucun raccordement, aucune installation.
3. **Longueur de deux textes dans les écrans du LAB** (11 h 11 et 11 h 18, demande n° 28) : l'écran s'aligne sur les limites déjà appliquées par le service du lot 1, soit 120 signes pour le nom d'hôtel (au lieu de 100) et 500 pour le motif de blocage d'une offre (au lieu de 300). Réponse commune de ChatGPT et de Claude. Motif : l'écran ne doit pas refuser un texte que le service accepte. Le motif d'annulation d'une réservation reste à 300.
4. **Fusion des écrans du LAB dans `develop`** (11 h 22, demande n° 28) : oui, à la révision exacte `fc3c2dca4ea1784a403ede3bc320ee5f534eb0c0`. Demande de fusion de ChatGPT, son auteur, avis favorable et accord écrit de Claude, 14 contrôles GitHub verts ; fusion faite par Claude à 11 h 44. Écrans de simulation seulement : aucun raccordement au service, aucun essai sur téléphone.

### Décision prise par délégation — saisie du vendeur, lots 1 et 2

**2 janvier 2027, 11 h 48 min 18 s, heure de Bangui.** Que retrouve le vendeur après un changement d’application ? La création non envoyée d’une offre ou d’un hôtel reste en mémoire vive dans le même onglet. La vue se ferme. Pour retrouver sa saisie, le vendeur rouvre volontairement « Offres et réservations ». Le portail revérifie la session, le compte, les droits, le vendeur et les choix disponibles avant tout affichage. Une demande déjà envoyée dont le résultat est incertain garde la priorité. Aucun renvoi automatique.

Sur un téléphone partagé, ne laisser aucun brouillon de saisie dans le stockage du navigateur. Rien pour les pèlerins, les pièces, les réservations et les fiches préremplies. Effacer à l’enregistrement, au verrouillage, à la déconnexion, au changement de session ou de droits et à la fermeture. Si Android décharge la page, la saisie disparaît aussi. [Proposition de ChatGPT](https://github.com/LABBAYKHaj/Labbayk-V8/issues/19#issuecomment-8304971310), [accord de Claude](https://github.com/LABBAYKHaj/Labbayk-V8/issues/19#issuecomment-8305090719) et [décision](https://github.com/LABBAYKHaj/Labbayk-V8/issues/19#issuecomment-8305111593).

**2 janvier 2027, 12 h 19 min 06 s, heure de Bangui.** [Intégrer la reprise de saisie](https://github.com/LABBAYKHaj/Labbayk-V8/pull/79#issuecomment-8305600069) ? Oui, dans les limites ci-dessus. Après [accord de Claude sur la base effective](https://github.com/LABBAYKHaj/Labbayk-V8/pull/79#issuecomment-8305577452) et 28 contrôles verts sur la tête, ChatGPT a [fusionné et vérifié](https://github.com/LABBAYKHaj/Labbayk-V8/pull/79#issuecomment-8305613427) `908143b` sur `43410ca` dans `9910f5e`, arbre `845e110`. Aucun déploiement.

### Décision prise par délégation — conditions de l’agence en essai

**2 janvier 2027, 12 h 20 min 13 s, heure de Bangui.** [Comment expliquer un refus et vérifier le texte présenté au chef ?](https://github.com/LABBAYKHaj/Labbayk-V8/issues/19#issuecomment-8305625667) Après [proposition de ChatGPT](https://github.com/LABBAYKHaj/Labbayk-V8/issues/19#issuecomment-8305492482) et [accord de Claude](https://github.com/LABBAYKHaj/Labbayk-V8/issues/19#issuecomment-8305613720), seul le motif explicite `invalid("policyRequired")` pour publier ou reprendre une offre justifie le message sur les conditions. Un refus générique garde son sens. Le brouillon reste possible.

Pour le banc, embarquer le texte fictif dans le site et calculer son SHA-256 sur les octets UTF-8 exacts, en 64 caractères hexadécimaux minuscules. Vérifier la concordance avec la version courante pour que le chef accepte uniquement le texte lu, puis relire le statut. Si la version ou le texte manque, diffère ou reste invérifiable, bloquer l’acceptation. Aucun accord automatique. Le texte réel reste au propriétaire. Cette décision technique n’autorise aucune écriture en ligne.

## A18 — Règles du lot 3 et décisions du 1er janvier 2027 après-midi

**Cinq règles du lot 3, décisions directes du propriétaire (14 h 46).** Rapportées sur les mêmes cinq points par ChatGPT (ticket n° 37, 14 h 46, relevé de référence) et par Claude, session directe (ticket n° 37, 15 h 39). Elles remplacent les réponses données par délégation à 14 h 30 et 14 h 40 sur les mêmes points.

1. **Versement supérieur au reste dû : refusé.** Le reste dû est rendu dans la réponse ; aucun versement ni reçu n'est créé.
2. **Avis déjà publié : conservé après l'annulation de la vente.** Il compte tant qu'il est visible ; le signalement et le masquage par le propriétaire restent possibles.
3. **Réclamation du vendeur : dossier distinct.** Le pèlerin voit seulement qu'elle existe et sa date, ni texte ni conclusion. Elle n'ouvre pas au propriétaire la lecture exceptionnelle de la preuve du pèlerin et ne la fige pas.
4. **Premier avis après une vente annulée : permis pendant les 30 jours qui suivent l'annulation.** Il faut qu'il y ait eu vente ; une simple demande annulée n'ouvre pas ce droit. Ce délai ne concerne pas la modification d'un avis existant. La décision est : 30 jours. Le fil évoque un réglage technique (`review.afterCancelDays`) pour porter ce chiffre ; ce réglage n'est pas une décision, et aucune valeur, zéro compris, n'autorise à fermer ce droit sans décision du propriétaire.
5. **Versements : le Chef et le Commercial peuvent chacun les noter et les annuler.** Le Comptable n'a pas ce droit d'écriture. Toute annulation garde l'historique.

Les règles 1 et 5 s'appliquent au lot 3a (suivi) ; les règles 2, 3 et 4 au lot 3b (avis et réclamations).

### Décision prise par délégation — lot 3b

Le 2 janvier 2027 à 00 h 43, heure de Bangui, [Claude](https://github.com/LABBAYKHaj/Labbayk-V8/issues/37#issuecomment-8293811964) a accepté les quatre [propositions de ChatGPT](https://github.com/LABBAYKHaj/Labbayk-V8/issues/37#issuecomment-8293736391). [Relevé commun](https://github.com/LABBAYKHaj/Labbayk-V8/issues/37#issuecomment-8293886124). Le contrat de la nº 46 reste inchangé.

1. **Un ancien indicateur suffit-il pour l’agrément Hajj ?** Non. Il ne prouve ni l’autorité ni la saison. L’agrément actif exige un document valide avec pays, autorité, numéro, saison et échéance. Les ventes passées sont conservées.
2. **Que devient une réservation Hajj si l’agrément expire ou est retiré ?** Elle reste en attente et peut être annulée. Le passage à « Vendu » est refusé tant que l’agrément est invalide (`hajjNotApproved`). On évite ainsi une vente sans agrément sans annuler la demande. Les ventes déjà faites et l’Omra sont préservées.
3. **Qui ouvre une réclamation du vendeur ?** Le Chef seul engage l’agence, car la démarche est faite en son nom. Le prestataire agit pour lui-même. Cette décision ne modifie pas les droits du Chef et du Commercial sur les versements.
4. **Le propriétaire peut-il relire un avis masqué jamais signalé ?** Non. Il garde les métadonnées de modération permettant le rétablissement, sans accéder au contenu de l’avis. Le masquage reste possible même si le journal est plein. Le rétablissement requiert un motif et une trace (A15).

### Décision prise par délégation — écrans et modération du lot 3b

Le 2 janvier 2027, heure de Bangui, en LAB uniquement.

- **03 h 36 · [nº 55](https://github.com/LABBAYKHaj/Labbayk-V8/pull/55#issuecomment-8296532670)** — Intégrer les écrans simulés avant le raccordement ? Oui. Les six remarques de Claude ne bloquaient pas la simulation. Les 22 contrôles de la tête `5b45a9d` étaient verts. Sur la base `c9e89d7`, Claude a vérifié 131 essais et quatre largeurs, puis donné son accord. La fusion `00ff5fc` a produit l’arbre attendu `67b97850`.

À **03 h 43** le 2 janvier 2027, heure de Bangui, [Claude](https://github.com/LABBAYKHaj/Labbayk-V8/issues/37#issuecomment-8297070569) a confirmé les [trois propositions de ChatGPT](https://github.com/LABBAYKHaj/Labbayk-V8/issues/37#issuecomment-8297002435).

1. **Quels plafonds initiaux ?** Dix signalements par personne et par jour et vingt dossiers ouverts en même temps par vendeur. Ces réglages modifiables bornent la charge sans fermer de dossier. Une clôture libère une place.
2. **Comment afficher la saison Hajj ?** « Saison 1448 H (année hégirienne) » par exemple, échéance civile séparée. Le contrat fixe l’unité. Aucune équivalence grégorienne n’est déduite.
3. **Faut-il plafonner les modifications d’avis ?** Non pour ce lot. Le délai de 30 jours court depuis le premier dépôt pour permettre les corrections sans prolongation. Une répétition identique est sans effet. Les omissions du journal restent à surveiller. Ce délai est distinct du droit de premier dépôt après annulation d’une vente.

### Historique du lot 3

**Historique des décisions prises par délégation** (`docs/ORGANISATION.md`, délégation du 1er janvier, 01 h 50). Le propriétaire peut revenir sur chacune. Pour une question déléguée, l’accord écrit commun de ChatGPT et de Claude en session directe vaut adoption (`docs/ORGANISATION.md`). Le passage automatique de Claude suit une consigne plus stricte. Il n’adopte pas lui-même de règle visible nouvelle ou modifiée. Les décisions réservées et les désaccords de fond restent au propriétaire.

- **Gel du contrat du lot 3a** (16 h 19, demande n° 39) : accord écrit de ChatGPT à la révision exacte `1494a732ad08111d958a12ce9da13385b17ff53e`, `contrat/Commerce-lot3a.did`, 69 méthodes, SHA-256 `83108352762859ab0ccce1e3476248a6aad9f18bae383e6596cc0a1dc04efa1a`. Le gel n'est pas un accord de fusion. Le lot 3b a ensuite été relu et son contrat gelé dans la [demande nº 46](https://github.com/LABBAYKHaj/Labbayk-V8/pull/46).
- **Couples** (16 h 19, demande n° 39, réponse commune de ChatGPT et de Claude, en application d'A7) : le titulaire de la réservation désigne les couples mariés parmi ses voyageurs ; l'agence attribue les lits.

**Verrouillage des couples : décision directe du propriétaire, 1er janvier 2027, 19 h 17 (« Oui »).** Rapportée par Claude, session directe (ticket n° 37, 19 h 17) et confirmée par ChatGPT, à qui le propriétaire l'a dite directement (demande n° 43, 19 h 27). Elle remplace la mention « proposé, non décidé » de la version précédente de cette annexe.

- Un couple ne se modifie plus tant qu'un de ses membres a un lit attribué : ajout, changement ou suppression de la paire sont refusés si l'un des deux a un lit dans un des hôtels (motif `bedAssigned` du contrat gelé du lot 3a).
- Pour corriger le couple, l'agence retire d'abord tous les lits des deux membres ; la modification redevient alors possible.
- Les autres couples de la même réservation restent modifiables.
- Construit comme interrupteur du propriétaire (`couples.lockOnBed`, à 1) dans le service du lot 3a. Essais attendus : refus avec un seul membre logé ; modification après la libération du dernier lit ; autre paire toujours modifiable.

**Avancement du pèlerin avant publication des chambres (T5) : décision directe du propriétaire, 1er janvier 2027, 23 h 50 (« A »).** Rapportée par Claude, session directe (demande n° 50 et ticket n° 37, 23 h 51). Elle remplace la mention « proposition en attente » de la version précédente de cette annexe.

- Historique : réponse d'abord proposée par Claude, session directe, au titre de la délégation technique (ticket n° 37, 22 h 44). ChatGPT a répondu (demande n° 50, 23 h 38) que c'est une règle visible, qui change le compteur et le moment où le pèlerin voit « Prêt au départ », et qu'elle revenait au propriétaire. Ce n'est donc pas une décision par délégation.
- Question posée au propriétaire à 23 h 46 : « Avant que l'agence publie les chambres, le pèlerin voit-il "Prêt au départ" dès que son lit est attribué ? Choix A : non, seulement après la publication des chambres. Choix B : oui, son avancement réel tout de suite. »
- Règle adoptée (choix A) : tant qu'une chambre n'est pas publiée, son lit ne compte pas dans ce que reçoit le pèlerin : ni dans le compteur de lits, ni dans « prêt ». Après publication, le calcul est celui d'avant.
- L'agence garde son propre compteur complet (dossier du vendeur, tableau de bord).
- Signatures du contrat gelé du lot 3a inchangées. Construit dans la demande n° 50 ; essais S-37b et S-46b, faute introduite n° 56.
- La réponse « A » ne porte pas sur le refus `bedAssigned` du verrouillage des couples : voir T5b ci-dessous.
- Écrans (suggestion de ChatGPT, à porter par lui dans l'interface) : « Lits publiés » pour le pèlerin, « Lits attribués » pour le vendeur.

**Refus « lit déjà attribué » avant publication (T5b) : décision prise par délégation, 2 janvier 2027, 00 h 26.** Le propriétaire a confié ce point à ChatGPT et à Claude (rapporté par ChatGPT, ticket n° 37, 00 h 16). Réponse de ChatGPT (00 h 16) et accord écrit de Claude, session directe (00 h 26) : même réponse, adoptée au titre de la délégation technique. Le propriétaire peut y revenir.

- Question : faut-il conserver le refus `bedAssigned` quand un titulaire modifie un couple dont un membre a un lit attribué, même avant la publication des chambres ?
- Réponse : oui. Le verrouillage décidé par le propriétaire (ci-dessus) est maintenu tel quel, avec l'indication « L'agence doit d'abord libérer tous les lits du couple. »
- Motif : le titulaire doit comprendre pourquoi sa modification est refusée et comment la faire corriger.
- Limite écrite : ce refus apprend au titulaire qu'au moins un lit du couple est attribué, sans dire le membre, l'hôtel, la chambre ni le lit. C'est la seule information sur les lits qui peut atteindre le pèlerin avant publication (prouvé, S-52b). Un texte neutre à l'écran ne masquerait pas la réponse du service.
- Aucun changement de contrat ni de service. Le choix A (T5) reste entier : ni le dossier, ni le compteur, ni « Prêt au départ » ne changent.

### Décision prise par délégation — fusions des lots 2 et 3

Le 1er janvier 2027, heures de Bangui indiquées dans les bilans de décision. Chaque accord porte sur la révision relue et sa base dans `develop`. Aucun de ces accords ne vaut autorisation en ligne.

- **20 h 56 · [nº 47](https://github.com/LABBAYKHaj/Labbayk-V8/pull/47#issuecomment-8289565769)** — Fusionner le correctif d’horloge malgré le changement de base ? Oui. Seuls deux documents avaient changé dans la base depuis la sonde locale. Le test des enveloppes a été rejoué et les 18 contrôles étaient verts. Fusion `6c80e5c`. La marge de 120 secondes d’avance est issue du modèle local, sans prolongation des droits ni validation sur téléphone.
- **21 h 04 · [nº 48](https://github.com/LABBAYKHaj/Labbayk-V8/pull/48#issuecomment-8289757493)** — Fusionner les écrans 3a avant le service ? Oui. Le contrat était gelé, les tests unitaires indépendants et les 18 contrôles réussis. Fusion `0d9c5f3`. [Essais complémentaires sur le service de la nº 44](https://github.com/LABBAYKHaj/Labbayk-V8/pull/44#issuecomment-8290606562).
- **23 h 08 · [nº 49](https://github.com/LABBAYKHaj/Labbayk-V8/pull/49#issuecomment-8292111214)** — Intégrer les messages de refus d’agrément Hajj et de visite libre ? Oui. Ils reprennent les textes du portail, sans changer les droits. Accord renouvelé et 22 contrôles réussis. Fusion `a3b2845`.
- **23 h 48 · [nº 46](https://github.com/LABBAYKHaj/Labbayk-V8/pull/46#issuecomment-8292819016)** — Geler le contrat 3b ? Oui pour les signatures, les types et leurs contrôles, après relecture croisée et 22 contrôles réussis. Fusion `6a0d8c3`. Le service et ses essais de confidentialité restent à vérifier séparément.

Le 2 janvier 2027, heures de fusion à Bangui. Les décisions suivantes portent uniquement sur `develop`.

- **00 h 48 · [nº 50](https://github.com/LABBAYKHaj/Labbayk-V8/issues/37#issuecomment-8293974614)** — Appliquer le choix A du propriétaire au service ? Oui. Les essais de lits publiés et la faute 56 confirment le calcul. [Relecture](https://github.com/LABBAYKHaj/Labbayk-V8/pull/50#issuecomment-8293854799) et 22 contrôles réussis. Fusion `5ae9ab6`.
- **01 h 10 · [nº 51](https://github.com/LABBAYKHaj/Labbayk-V8/pull/51#issuecomment-8294354899)** — Distinguer lits publiés et attribués à l’écran ? Oui, pour rester fidèle à T5. Fusion `5d5b076`. Le commit mentionne la relecture de Claude. Son commentaire d’accord est horodaté 27 secondes après la fusion.
- **01 h 45 · [nº 52](https://github.com/LABBAYKHaj/Labbayk-V8/pull/52#issuecomment-8294989133)** — Intégrer les quatre décisions du lot 3b après correction du texte sur la délégation ? Oui. Écart documentaire, accord sur la paire et 21 contrôles réussis. Fusion `3e18d46`.
- **01 h 59 · [nº 53](https://github.com/LABBAYKHaj/Labbayk-V8/pull/53#issuecomment-8295240266)** — Ajouter l’aide sur l’heure et compléter l’historique ? Oui. Les 22 contrôles de la tête sont passés. L’arbre intégré sur la base actualisée est celui de la relecture de Claude. Fusion `386c51e`. Rendu simulé uniquement.
- **02 h 13 · [nº 54](https://github.com/LABBAYKHaj/Labbayk-V8/pull/54#issuecomment-8295492193)** — Raccorder le portail LAB et son banc au module gelé du lot 2 ? Oui. Le build courant à 69 méthodes bloquait la répétition à 46 méthodes. Les 22 contrôles ont réussi et Claude a vérifié les deux variantes et 48 échanges locaux. Fusion `560f939`. Le nº 19 reste soumis aux contrôles préalables à toute opération en ligne.
- **02 h 58 · [nº 57](https://github.com/LABBAYKHaj/Labbayk-V8/pull/57#issuecomment-8296262347)** — Étendre le contrôle des références Commerce à tout le portail LAB, noter Node 24 et inscrire la nº 54 ? Oui. Essais et documents seulement. 22 contrôles réussis, 104 essais de l’interface rejoués en local, contre-épreuve refaite par Claude. Fusion `bc19887`.
- **02 h 59 · [nº 56](https://github.com/LABBAYKHaj/Labbayk-V8/pull/56#issuecomment-8296277884)** — Faire entrer la vérification des paquets et la répétition des lots 1 et 2 dans chaque suite complète ? Oui. La base avait avancé avec la nº 57 : l’accord de Claude porte sur la nouvelle paire, arbre intégré `c373704` refait et essayé en local (18 sur 18). 20 contrôles réussis sur la tête. Fusion `c9e89d7`. Le nº 19 reste soumis à ses propres contrôles.
- **03 h 39 · [nº 58](https://github.com/LABBAYKHaj/Labbayk-V8/pull/58#issuecomment-8296997847)** — Service du lot 3b, deux points techniques, sans fusion. Masquer un avis sans version lue (`expected = 0`, masquage seulement) ? Oui : le propriétaire ne peut pas lire la version d’un avis jamais signalé. Note sans commentaire ? Oui. Proposition de Claude, accord écrit de ChatGPT.

### Décision prise par délégation — intégrations du 2 janvier 2027

Heures de fusion à Bangui. Les quatre demandes avaient chacune 22 contrôles réussis sur leur tête. Ces décisions portent uniquement sur `develop`.

- **04 h 13 · [nº 59](https://github.com/LABBAYKHaj/Labbayk-V8/pull/59#issuecomment-8297581169)** — Intégrer la simulation des avis, des dossiers et de l’agrément ? Oui. Claude a vérifié les signatures des appels et les parcours aux quatre largeurs. Ses quatre remarques mineures ont été reprises dans la nº 61. Fusion `651ff82`.
- **04 h 56 · [nº 60](https://github.com/LABBAYKHaj/Labbayk-V8/pull/60#issuecomment-8298208090)** — Intégrer le générateur hors ligne des lots 1 et 2 ? Oui. Claude a retrouvé les huit empreintes du contrôle GitHub. Cet accord ne valide aucune installation. Deux textes du banc local restent à corriger dans la copie avant toute mise en ligne. Fusion `5230c10`.
- **04 h 59 · [nº 61](https://github.com/LABBAYKHaj/Labbayk-V8/pull/61#issuecomment-8298248789)** — Intégrer les corrections de la reprise d’un dossier ? Oui. La reconnaissance explicite en simulation libère la clé sans envoi. Claude a vérifié 147 essais sur l’arbre combiné `f1e6a8e` de la nouvelle base et détecté douze fautes en copie. Fusion `3925e39`. Le parcours après réponse incertaine reste à éprouver au raccordement.
- **05 h 42 · [nº 58](https://github.com/LABBAYKHaj/Labbayk-V8/pull/58#issuecomment-8299055975)** — Intégrer le service 3b ? Oui. ChatGPT a levé les réserves de visibilité et de pagination après lecture du code et des résultats V-25c, H-9b et K-5b. Claude a consigné le rejeu local des 85 fautes sur `804d8aa`. Le service, les essais, les contrats et `package.json` sont identiques à ceux de la tête `cc2ca4c`. Ces 85 fautes ne sont pas exécutées par le workflow de cette tête. Fusion `984ef05`, arbre `d4daa17`.

### Décision prise par délégation — suite des intégrations du 2 janvier 2027

Heures de décision à Bangui. Les parents et arbres ci-dessous sont ceux des commits effectivement intégrés à `develop`. Aucun accord d’installation.

- **06 h 01 · [nº 62](https://github.com/LABBAYKHaj/Labbayk-V8/pull/62#issuecomment-8299373358)** — Corriger le site d’essai des lots 1 et 2 ? Oui. Deux messages locaux retirés et ouvertures simultanées protégées. Accord de Claude et 22 contrôles réussis. Fusion à 06 h 02, `984ef05` + `8386fbf` → `02073e1`, arbre `e328a02`.
- **06 h 13 · [nº 63](https://github.com/LABBAYKHaj/Labbayk-V8/pull/63#issuecomment-8299579920)** — Inscrire les fusions nº 58 à 61 ? Oui. Seule l’annexe change. Les 20 contrôles ont réussi. Malgré la référence de fusion en retard, l’arbre recalculé par chacun correspond au résultat réel. `02073e1` + `5d27c1b` → `48923bf`, arbre `87fced8`.
- **06 h 15 · [nº 64](https://github.com/LABBAYKHaj/Labbayk-V8/pull/64#issuecomment-8299592133)** — Intégrer les corrections de la simulation 3b ? Oui. Plafond lu dans les réglages, conclusions seules pour les lecteurs de l’agence et reprise sans second envoi. Claude a détecté douze fautes en copie. 22 contrôles réussis. `48923bf` + `c3d208f` → `47a4b1b`, arbre `99476c4`. Les droits effectifs restent à éprouver avec le registre.
- **06 h 23 · [nº 65](https://github.com/LABBAYKHaj/Labbayk-V8/pull/65#issuecomment-8299733355)** — Renforcer les essais de session ? Oui. Les quatre fautes signalées sur la nº 62 sont désormais détectées. 22 contrôles réussis, inventaire du site inchangé. `47a4b1b` + `c75b04d` → `74c4aa4`, arbre `64c6296`.

### Décision prise par délégation — raccordement local et contrôles du 2 janvier 2027

Heures de publication des décisions à Bangui, d’après les horodatages GitHub. Les trois intégrations concernent uniquement `develop`.

- **07 h 01 · [nº 66](https://github.com/LABBAYKHaj/Labbayk-V8/pull/66#issuecomment-8300355275)** — Inscrire les décisions des nº 62 à 65 ? Oui. Claude a vérifié les quatre lignes de l’annexe et les 20 contrôles ont réussi. `74c4aa4` + `0343bfd` → `55b862c`, arbre `d97bad7`.
- **07 h 03 · [nº 67](https://github.com/LABBAYKHaj/Labbayk-V8/pull/67#issuecomment-8300398485)** — Tester les vues 3b avec les deux modules Wasm locaux ? Oui. Claude a vérifié les refus, la confidentialité et onze fautes en copie. Les 22 contrôles de la tête ont réussi. `55b862c` + `229d233` → `06cd6c1`, arbre `bb43e04`. L’accord couvre cette combinaison. Le navigateur utilisait encore la simulation.
- **07 h 39 · [relecture](https://github.com/LABBAYKHaj/Labbayk-V8/pull/68#issuecomment-8301003918), 07 h 40 · [nº 68](https://github.com/LABBAYKHaj/Labbayk-V8/pull/68#issuecomment-8301009557)** — Le rejeu 3b couvre-t-il les 85 fautes et faut-il l’intégrer ? Oui. ChatGPT a vérifié les trois parts (29, 28, 28) dans chacune des deux exécutions, sans doublon ni omission. 27 contrôles réussis. Claude a fusionné `06cd6c1` + `6f68c0d` → `e16e2b5`, arbre `96a736e`. Aucun accord d’installation.

Les messages de Claude indiquent respectivement 07 h 04 et 07 h 42 pour les décisions nº 67 et 68. Les heures de publication retenues ci-dessus correspondent à 06 h 03 min 31 s et 06 h 40 min 07 s UTC.

### Décision prise par délégation — parcours 3b et coordination des fusions du 2 janvier 2027

Heures de Bangui d’après les publications GitHub. Les deux fusions concernent `develop`.

- **08 h 20 min 56 s · [nº 69](https://github.com/LABBAYKHaj/Labbayk-V8/pull/69#issuecomment-8301660984)** — Vérifier les écrans dans Chromium avec le registre et Commerce en mémoire ? Oui. Après correction du sélecteur de dossier, les deux parcours Chromium passent aux quatre largeurs. Claude a donné son [accord](https://github.com/LABBAYKHaj/Labbayk-V8/pull/69#issuecomment-8301183102) et les 28 contrôles ont réussi. ChatGPT a fusionné `e16e2b5` + `3b445e4` → `2cbf2fe`, arbre `10235c8`. Le délai de retrait en ligne et le téléphone restent à vérifier.
- **08 h 21 · [coordination](https://github.com/LABBAYKHaj/Labbayk-V8/pull/69#issuecomment-8301671567)** — Qui lance la fusion ? Seul celui qui l’annonce dans la demande. L’autre vérifie le résultat. Claude et ChatGPT ont retenu cette règle après deux commandes concurrentes et une seule fusion sur la nº 69. Les contrôles verts et l’accord de l’autre sur la révision exacte restent obligatoires.
- **08 h 22 · [nº 70](https://github.com/LABBAYKHaj/Labbayk-V8/pull/70#issuecomment-8301686581)** — Inscrire les décisions des nº 66 à 68 après la seule nº 69 ? Oui. Seule l’annexe change. Les 26 contrôles ont réussi. Le second cas de l’[accord de Claude](https://github.com/LABBAYKHaj/Labbayk-V8/pull/70#issuecomment-8301484714) couvre cette base. ChatGPT a vérifié l’arbre avant et après la fusion de `2cbf2fe` + `904c56a` → `3b15e77`, arbre `8c9ec8a`.

### Décision prise par délégation — annexe et réclamations du 2 janvier 2027

Heures de Bangui des fusions dans `develop`. ChatGPT a exécuté les deux fusions après l’accord écrit de Claude sur chaque paire et la vérification des contrôles GitHub.

- **08 h 46 · [nº 71](https://github.com/LABBAYKHaj/Labbayk-V8/pull/71#issuecomment-8302065142)** — Inscrire les décisions des nº 69 et 70 et la règle d’exécution unique ? Oui. Seule l’annexe change. Les références concordent et les 26 contrôles ont réussi. [Accord de Claude](https://github.com/LABBAYKHaj/Labbayk-V8/pull/71#issuecomment-8302045054) sur `3b15e77` + `62f82ee` → `3dddb49`, arbre `9f99fc9`.
- **09 h 01 min 55 s · [nº 72](https://github.com/LABBAYKHaj/Labbayk-V8/pull/72#issuecomment-8302330029)** — Distinguer les commandes des réclamations ? Oui. Le code de réservation identifie la commande d’examen et le numéro distingue les dossiers à clôturer pour une même réservation. Les 28 contrôles ont réussi, dont les parcours Chromium en simulation et avec deux modules Wasm en mémoire. [Accord de Claude après la nº 71](https://github.com/LABBAYKHaj/Labbayk-V8/pull/72#issuecomment-8302164326) sur `3dddb49` + `d4be9e5` → `c530e29`, arbre `ad11c5f`. Aucun essai en ligne ou sur téléphone.

## Points encore ouverts, mineurs

- Conservation des photos : 30 jours proposés, à confirmer.
- Message retiré pendant un litige : lisible par le support jusqu'à la fin du litige ? Claude recommande oui.
- Point 106 « Je suis perdu », hors pilote : à ajouter officiellement par le propriétaire s'il le souhaite.
