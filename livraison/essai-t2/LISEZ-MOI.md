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

`node essais/repetition-essai-t2.cjs` : PocketIC, données fictives, **16 contrôles réussis** avec ces mêmes modules.

1. Registre installé avec le module **en ligne** (R3 45B, `0bcd259a…`) et chargé : deux agences, un chef, un commercial, une charte.
2. Mise à jour sans l'option de conservation de la mémoire : **refusée par le réseau**, rien ne change (E-1).
3. Mise à jour vers R4 avec conservation : données exportées identiques, 12 réglages conservés et un treizième (`public.browse`) à 1, contrôleurs inchangés, propriétaire toujours administrateur (E-1b à E-3).
4. Création de Commerce avec les mêmes contrôleurs, registre en argument. Avant enregistrement : catalogue `unavailable`, écriture `forbidden` (E-4).
5. `setService(Commerce, true)` par le propriétaire, puis parcours : hôtels, offre, places, publication, inscription d'un pèlerin (inscription ouverte brièvement puis refermée), réservation, « J'ai payé », preuve, refus d'une autre agence, « Vendu », vérification publique, réclamation lue par le propriétaire (E-5 à E-10).
6. Mise à jour de Commerce en place : réservation, preuve et places identiques (E-11). Annulation : places rendues une fois (E-12).
7. Agence suspendue au registre : offres sorties du catalogue et écritures refusées après 60 secondes au plus (E-13).
8. `setService(Commerce, false)` : plus rien n'est servi ni écrit. C'est le retour arrière sans suppression (E-14).

## Ce que la répétition a appris

- **Limite de débit des installations.** Juste après une installation (ici, la tentative refusée de l'étape 2), le réseau a répondu `CanisterInstallCodeRateLimited` : « réessayer dans quelques minutes ». **Ce n'est pas un échec de la mise à jour.** Attendre, puis réessayer une fois ; ne jamais répondre par une réinstallation.
- **Avant l'enregistrement du service, Commerce ne sert rien** : un catalogue `unavailable` juste après la création est l'état normal, pas une panne.
- **Le retour arrière du registre vers R3 sans perte n'est pas démontré.** Si un contrôle de l'étape 3 échoue sur le réseau, la séquence s'arrête avant toute création.
- Désenregistrer Commerce retire son autorisation ; cela n'arrête pas ses coûts de repos.

## Limites

- Prouvé sous PocketIC avec les modules du dépôt, pas avec le connecteur de l'exécutant ni sur le réseau. Les cycles mesurés en local (centièmes de T) ne sont pas transposables.
- Les soldes, l'identifiant complet du sous-réseau du registre et ses contrôleurs ne sont pas connus ici : c'est l'étape 0 de l'exécutant, en lecture seule. Un solde illisible ou insuffisant arrête tout.
- L'interface raccordée n'est pas dans ce dossier : elle vient de la demande n° 40.

## Contrôles à relever sur le réseau, avant puis après chaque étape

Module et contrôleurs du registre ; `exportSettings` et `settings` (13 réglages après) ; `myAdmin` ; nombre de comptes, d'agences et de membres ; pour Commerce : module, contrôleurs, sous-réseau, `status` lu par le propriétaire après enregistrement ; soldes en cycles des quatre canisters et du compte payeur, et leur différence avec le plafond de 2,1 T.
