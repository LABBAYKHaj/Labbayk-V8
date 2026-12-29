# Labbayk V8 — Annexe au plan directeur V1.6 : décisions postérieures

Le plan directeur V1.6 reste inchangé. Cette annexe enregistre les décisions du propriétaire prises après sa clôture. Elle n'autorise aucun développement.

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
2. **Le visiteur libre voit le maximum d'informations**, sans inscription : offres, agences, achats groupés, règles par pays, pages d'information.
3. **Le visiteur libre peut utiliser l'assistant.**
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

## Points encore ouverts, mineurs

- Conservation des photos : 30 jours proposés, à confirmer.
- Message retiré pendant un litige : lisible par le support jusqu'à la fin du litige ? Claude recommande oui.
- Point 106 « Je suis perdu », hors pilote : à ajouter officiellement par le propriétaire s'il le souhaite.
