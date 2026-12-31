# Registre R3 : corrections de la revue de sécurité (ticket n° 23)

Rédigé par Claude le 31 décembre 2026. Rien n'est installé : ce document accompagne une demande de fusion à relire par ChatGPT. L'installation sur le réseau d'essai est une mise à jour du registre, à faire par un seul exécutant, après information du propriétaire.

## Ce qui change

| Constat | Correction | Essais |
|---|---|---|
| S1, table des quotas remplie par des clés jetables | Le quota appartient au compte, plus à la clé. Une clé sans compte ne prend aucune ligne. Tous les appareils d'un compte partagent le plafond. Retirer une de ses clés et récupérer son compte restent possibles quota atteint. Les retraits de droits par le chef étaient déjà hors quota. | S1-a à S1-j |
| S2, aucun filtre à l'entrée | Un argument de plus de 16 384 octets est refusé avant exécution, sauf pour la plateforme. La limite compte les octets de l'argument encodé, pas les signes : 16 384 passe, 16 385 est refusé. | S2-a à S2-j |
| S3, codes devinables | Décision du propriétaire : les codes restent à 8 signes pour le pilote, risque accepté. Ajout d'un compteur du jour des codes faux, lisible par la plateforme ; les codes ne sont pas consignés ; personne n'est bloqué. | S3-a à S3-c |
| S4, plafond de 20 000 comptes épuisable | Nouveau réglage `signup.dailyMax` (0 à 20 000, départ 500) : nombre de comptes libres créés par jour. Les comptes créés par invitation n'y entrent pas ; une reconnexion n'est pas comptée. Les trois voies de création libre (`register`, `declarePhone`, `phoneSignIn`) partagent ce seul compteur, remis à zéro au changement de jour. | S4-a à S4-r |
| S5, journal plein sans alerte | Lecture `journalStatus`, plateforme seule : événements, plafond, événements non consignés, codes faux et inscriptions du jour, lignes de quota. | S5-a |
| S6, une agence confirme n'importe quel numéro | Décision du propriétaire : fermé par le réglage existant. Dans le module d'essai (variante 45B), `phone.agencyConfirm` vaut 0 par défaut. Rien n'est retiré ; si la plateforme le rouvre, la faiblesse revient. | M-2, M-2b |
| S7, clé volée | Reporté par le propriétaire à avant la production. Non corrigé. |  |
| S8, S9 | Hors du registre (interface) ou décision d'organisation. Non traités ici. |  |

## Ce qui ne change pas

Les méthodes existantes gardent leur signature. Le contrat gagne une seule méthode, `journalStatus`. La liste des réglages passe de 11 à 12 ; l'interface actuelle lit ses réglages par leur nom et accepte une ligne de plus (lu dans `frontend/src/settings.js`, non exécuté).

## Preuves

- `node essais/securite-r3.cjs` : 42 contrôles réussis sur R3, avec 5 000 clés jetables réelles en local.
- `node essais/securite-r3.cjs --avant` : le même essai sur la référence T1-R2 montre les écarts (24 en mode court, 27 avec 5 000 clés).
- `node essais/mise-a-jour-r3.cjs` : mise à jour du module actuellement installé (`c6eb6e4a…92f9`) vers R3, 9 contrôles : données exportées identiques, accès du chef et d'un employé identiques, code émis avant encore valable, inscription libre restée fermée, quota conservé à la seconde mise à jour.
- Suites existantes : 79, 32, 17, 21, 7, 8, 5 et 5 contrôles réussis. Quatre contrôles anciens ont été adaptés : N-1 (quota par compte), G-2, U-4, U-5 et F1 (12 réglages).

## Limites

- Essais en local seulement (PocketIC). Rien n'a été essayé sur le réseau.
- Chaque appel refusé coûte encore des cycles ; le filtre réduit ce coût, il ne l'annule pas.
- Coût d'une écriture mesuré jusqu'à 5 000 comptes actifs le même jour : ordre de 40 à 55 millions de cycles, mesure bruitée. Non mesuré à 20 000.
- La variable d'état `usage` (ancienne table par clé) reste déclarée pour la compatibilité de mise à jour ; elle n'est plus alimentée.
- Le compteur de quota du jour repart de zéro à la première mise à jour vers R3.

## Empreintes

- Registre R3, référence : `08e42ece570cb890648ef7c2902df570e3481ef22c18d15a4f3938b836427dda`
- Registre R3, variante d'essai 45B : `0bcd259a394d396432ddd6714b1858d777f68e24880f781bf108b64773b8aa36`
- Contrat `Entreprise.did` : `0c8caca07c1643bd52b01e5e5bb14988c632633ee800bf678e90023dd87cec73`
- Points de départ conservés dans `backend/ref` : T1-R2 `2c7143db…9bf0`, T1-R2 45B `c6eb6e4a…92f9`.
