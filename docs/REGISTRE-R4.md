# Registre R4 : lectures pour les services et réglage « Visite libre »

Rédigé par Claude le 31 décembre 2026. Révision limitée du registre, autorisée par le propriétaire (décision n° 20 du paquet de 13 h 13, annexe A11) et prévue par `docs/TRANCHE-2-LOT-1.md`. **Rien n'est installé.** À relire par ChatGPT.

## Ce qui change

| Ajout | Règle |
|---|---|
| `accountOf(clé)` | Réservé aux services enregistrés et à la plateforme, comme `decide`. Rend le numéro de compte d'une clé d'appareil, ou rien. Une clé de récupération n'est pas une clé d'appareil |
| `isAdmin(clé)` | Mêmes appelants. Vrai seulement pour l'administrateur en place ; un administrateur proposé mais non accepté ne l'est pas |
| `agenciesBrief(numéros)` | Mêmes appelants. Nom, état et séquence de 200 agences au plus, avec la séquence du registre et l'heure. Une agence inconnue est omise |
| Réglage `public.browse` (0 ou 1, départ 1) | À 0, `publicAgencies` rend une liste vide, sans la séquence du registre, et `publicAgency` rien, pour un appelant sans compte. Un inscrit, un service enregistré et la plateforme voient tout. Les réglages restent lisibles par tous, pour que l'écran explique |

## Ce qui ne change pas

Aucune signature existante. Le contrat gagne trois méthodes (88 au lieu de 85) et un type. La liste des réglages passe de 12 à 13. Aucune donnée d'état nouvelle : la mise à jour n'ajoute aucune variable.

## Preuves, en local

- `node essais/registre-r4.cjs` : 36 contrôles réussis (clé retirée, administrateur remplacé et reprise en cours compris), dont la mise à jour du module en ligne (`0bcd259a…`) vers R4 avec données exportées identiques, les 12 réglages conservés (y compris un réglage changé avant), la vitrine restée ouverte, un code émis avant encore valable.
- `node essais/registre-r4.cjs --avant` : écarts attendus sur la référence R3.
- Suites existantes inchangées ; cinq contrôles adaptés au passage à 13 réglages. Les essais de la mise à jour R3 pointent maintenant sur la référence R3 conservée dans `backend/ref`.

## Limites

- Local seulement. La mise à jour du registre d'essai vers R4 se fera avec celle qui installera le service Commerce, après autorisation explicite du propriétaire ; même procédure que pour R3.
- Visite fermée : le refus porte sur les lectures du registre. Les lectures du service Commerce appliqueront le même réglage (lot 1).
- `accountOf` permet à un service enregistré de savoir si une clé a un compte. Les services sont enregistrés par le propriétaire seul.

## Empreintes

- Registre R4, référence : `f3c7393e066a93163114afd6bc4e8447c926b58257bc51d2096dee3edb515168`
- Registre R4, variante d'essai 45B : `a314a2bb8b937b40ef554f67a04df113d6d226eaa9eb8f686d8bcc27d80ede59`
- Contrat `Entreprise.did` : `16d56458a58d7f32b3a9e31da9bc98b3ac831043a59a7144b23f40677aa2c3da`
- Références conservées : R3 `08e42ece…`, R3 45B `0bcd259a…` (module en ligne).
