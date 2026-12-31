# Mise à jour du registre d'essai vers R3

Préparé par Claude le 31 décembre 2026. **Autorisation du propriétaire, 31 décembre 2026, 12 h 36, heure de Bangui : « J autorise la repetition local et la mise a jour du registre ».** Elle vaut pour le registre d'essai `ewgf4-nqaaa-aaaau-ahnba-cai` seulement. Exécutant unique : ChatGPT. Production NO-GO.

## Contenu

- `icp.yaml` : un seul canister, `registre`, module préconstruit.
- `wasm/Entreprise-45B-R3.wasm` : `0bcd259a394d396432ddd6714b1858d777f68e24880f781bf108b64773b8aa36`, reconstruit depuis `develop` (`npm run build`).
- `LBK8-registre-R3.tar.gz` : paquet produit par `icp project bundle`, SHA-256 `2f033a0ab00daa0f6a225313eed8554549080514dd6eca41af03a0c0f512097a`. Deux constructions donnent le même fichier.

## Répétition locale, faite avec l'outil `icp` 1.11.0 sur un réseau local

1. Installation du module en ligne `c6eb6e4a…92f9`, puis données fictives : 4 comptes, 1 agence active, 1 chef, 3 membres par invitation, 1 invitation en attente, inscription libre refermée.
2. `icp deploy registre` avec le module R3, mode par défaut, sans `upgrade_args` : mise à jour faite, module `0bcd259a…`.
3. Comparaison de l'export complet avant et après : méta, comptes, agences, membres, nominations, politiques, journal, parrainages, numéros **identiques** ; accès du chef et d'un employé identiques. Seuls écarts, voulus : `signup.dailyMax` apparaît à 500 et `phone.agencyConfirm` passe de 1 à 0.
4. Après : l'administrateur est toujours reconnu, `journalStatus` répond, l'invitation émise avant aboutit, l'inscription libre reste fermée, la confirmation par agence est refusée.
5. Seconde mise à jour, `--mode upgrade`, avec un argument **différent** de l'administrateur en place : état identique octet pour octet, administrateur inchangé, l'identité de l'argument n'est pas administrateur.

Conclusion : avec cet outil, la mise à jour conserve la mémoire et l'argument ne remplace pas l'administrateur.

## Limites

- Prouvé avec l'outil en ligne de commande local, pas avec le connecteur de ChatGPT. Si le connecteur s'appuie sur le même outil et le même paquet, le chemin est le même ; à ChatGPT de le dire.
- Rien n'a été fait sur le réseau.
- Une mise à jour qui échoue est annulée par le réseau et laisse l'ancien module en place. **Ne jamais répondre à un échec par une réinstallation** : elle effacerait les comptes.

## Contrôles à faire sur le réseau

La liste de ChatGPT du ticket n° 23 (11 h 00 UTC) s'applique : état avant, une seule mise à jour, état après, 12 réglages, `journalStatus` lisible par le propriétaire.
