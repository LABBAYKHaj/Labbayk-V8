# Mise à jour du registre d'essai vers R3

Préparé par Claude le 31 décembre 2026. **Autorisation du propriétaire, 31 décembre 2026, 12 h 36, heure de Bangui : « J autorise la repetition local et la mise a jour du registre ».** Elle vaut pour le registre d'essai `ewgf4-nqaaa-aaaau-ahnba-cai` seulement. Exécutant unique : ChatGPT. Production NO-GO.

## Contenu

- `icp.yaml` : un seul canister, `registre`, module préconstruit.
- `wasm/Entreprise-45B-R3.wasm` : `0bcd259a394d396432ddd6714b1858d777f68e24880f781bf108b64773b8aa36`, reconstruit à l'époque depuis `develop` ; depuis R4 la construction courante n'est plus R3, et la référence est conservée dans `backend/ref/Entreprise-R3-45B.wasm`.
- `LBK8-registre-R3.tar.gz` : paquet produit par `icp project bundle`, SHA-256 `2f033a0ab00daa0f6a225313eed8554549080514dd6eca41af03a0c0f512097a`. Deux constructions donnent le même fichier.

## Répétition locale, faite avec l'outil `icp` 1.11.0 sur un réseau local

1. Installation du module en ligne `c6eb6e4a…92f9`, puis données fictives : 4 comptes, 1 agence active, 1 chef, 3 membres par invitation, 1 invitation en attente, inscription libre refermée.
2. `icp deploy registre` avec le module R3, mode par défaut, sans `upgrade_args` : mise à jour faite, module `0bcd259a…`.
3. Comparaison de l'export complet avant et après : méta, comptes, agences, membres, nominations, politiques, journal, parrainages, numéros **identiques** ; accès du chef et d'un employé identiques. Seuls écarts, voulus : `signup.dailyMax` apparaît à 500 et `phone.agencyConfirm` passe de 1 à 0.
4. Après : l'administrateur est toujours reconnu, `journalStatus` répond, l'invitation émise avant aboutit, l'inscription libre reste fermée, la confirmation par agence est refusée.
5. Seconde mise à jour, `--mode upgrade`, avec un argument **différent** de l'administrateur en place : état identique octet pour octet, administrateur inchangé, l'identité de l'argument n'est pas administrateur.

Conclusion : avec cet outil, la mise à jour conserve la mémoire et l'argument ne remplace pas l'administrateur.

## Contrôle indépendant du paquet (relecture de ChatGPT, demande n° 26)

`node livraison/registre-r3/verifier.cjs`, rejoué par l'automate GitHub à la fin de `npm test`, donc après `npm run build`. Il échoue si l'un de ces points diffère :

- empreinte de l'archive `2f033a0a…` et de son contenu TAR ;
- inventaire exact : `icp.yaml` et `canisters/0bcd259a….wasm`, rien d'autre ;
- configuration embarquée figée par empreinte : un seul canister `registre`, une seule étape préconstruite, aucun contrôleur fixé, aucun réseau ni environnement, même argument que le manifeste du dossier ;
- égalité octet pour octet entre le module embarqué, celui du dossier et la référence R3 45B conservée dans `backend/ref`, et accord avec `backend/EMPREINTES.json`.

Ce contrôle prouve ce que contient le paquet. Il ne prouve pas ce que le connecteur en fait.

## Confirmation par agence : valeur implicite ou enregistrée

Une valeur enregistrée prime sur le défaut du module. `essais/mise-a-jour-r3.cjs` couvre les deux cas, sur données fictives :

- **M-2c, valeur implicite** (aucune ligne `phone.agencyConfirm` dans `exportSettings`) : la valeur effective passe de 1 à 0 par la mise à jour.
- **M-9 et M-10, valeur enregistrée à 1** : la ligne est conservée, la valeur effective reste 1, la confirmation reste ouverte. La fermeture demande alors `setSetting("phone.agencyConfirm", 0)`.

À relever sur le réseau, avant puis après : `exportSettings` (ligne présente ou absente) **et** `settings` (valeur effective). Ne conclure à la fermeture que sur la valeur effective constatée après.

## Limites

- Prouvé avec l'outil en ligne de commande local, pas avec le connecteur de ChatGPT. Si le connecteur s'appuie sur le même outil et le même paquet, le chemin est le même ; à ChatGPT de le dire.
- La cible, le mode `upgrade` et l'interdiction de création ne sont pas portés par le paquet : ils dépendent des paramètres donnés par l'exécutant. Le paquet embarque `controllers: null` ; les contrôleurs sont à relever avant et après.
- Rien n'a été fait sur le réseau.
- Une mise à jour qui échoue est annulée par le réseau et laisse l'ancien module en place. **Ne jamais répondre à un échec par une réinstallation** : elle effacerait les comptes.

## Contrôles à faire sur le réseau

La liste de ChatGPT du ticket n° 23 (11 h 00 UTC) s'applique : état avant, une seule mise à jour, état après, 12 réglages, `journalStatus` lisible par le propriétaire.
