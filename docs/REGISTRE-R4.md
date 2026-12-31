# Registre R4 : lectures pour les services et réglage « Visite libre »

Rédigé par Claude le 31 décembre 2026. Révision limitée du registre, autorisée par le propriétaire (décision n° 20 du paquet de 13 h 13, annexe A11) et prévue par `docs/TRANCHE-2-LOT-1.md`. **Rien n'est installé.** À relire par ChatGPT.

## Ce qui change

| Ajout | Règle |
|---|---|
| `accountOf(clé)` | Réservé aux services enregistrés et à la plateforme, comme `decide`. Rend le numéro de compte d'une clé d'appareil, ou rien. Une clé de récupération n'est pas une clé d'appareil |
| `isAdmin(clé)` | Mêmes appelants. Vrai seulement pour l'administrateur en place ; un administrateur proposé mais non accepté ne l'est pas |
| `accountsExist(numéros)` | Mêmes appelants. Ajoutée le 31 décembre 2026 à la demande de ChatGPT (demande n° 30). Dit, pour 200 numéros de compte au plus, lesquels existent ; rien d'autre n'est révélé. Sert à refuser l'agrément d'un prestataire sur un numéro de compte futur |
| `agenciesBrief(numéros)` | Mêmes appelants. Nom, état et séquence de 200 agences au plus, avec la séquence du registre et l'heure. Une agence inconnue est omise |
| Réglage `public.browse` (0 ou 1, départ 1) | À 0, `publicAgencies` rend une liste vide, sans la séquence du registre, et `publicAgency` rien, pour un appelant sans compte. Un inscrit, un service enregistré et la plateforme voient tout. Les réglages restent lisibles par tous, pour que l'écran explique |

## Ce qui ne change pas

Aucune signature existante. Le contrat gagne quatre méthodes (89 au lieu de 85) et un type. La liste des réglages passe de 12 à 13. Aucune donnée d'état nouvelle : la mise à jour n'ajoute aucune variable.

## Preuves, en local

- `node essais/registre-r4.cjs` : 39 contrôles réussis (clé retirée, administrateur remplacé, reprise en cours et clé de récupération sous visite fermée compris), dont la mise à jour du module en ligne (`0bcd259a…`) vers R4 avec données exportées identiques, les 12 réglages conservés (y compris un réglage changé avant), la vitrine restée ouverte, un code émis avant encore valable.
- `node essais/registre-r4.cjs --avant` : écarts attendus sur la référence R3.
- `node essais/registre-r4-fautif.cjs` : onze fautes introduites (dont, pour `accountsExist`, un compte inexistant déclaré existant et le plafond retiré) une à une dans une copie du registre, compilée à part (lectures ouvertes à tous, lectures servies pendant une reprise, clé de récupération prise pour une clé d'appareil, administrateur proposé reconnu trop tôt, état lu sans la suspension, plafond retiré, visite fermée non appliquée, visite fermée ouverte à une clé de récupération, séquence laissée dans une réponse refusée). La suite doit sortir en erreur sur les contrôles attendus : les neuf sont détectées. Aucune copie fautive n'est conservée.
- Suites existantes inchangées ; cinq contrôles adaptés au passage à 13 réglages. Les essais de la mise à jour R3 pointent maintenant sur la référence R3 conservée dans `backend/ref`.

## Limites

- Local seulement. La mise à jour du registre d'essai vers R4 se fera avec celle qui installera le service Commerce, après autorisation explicite du propriétaire ; même procédure que pour R3.
- Visite fermée : le refus porte sur les lectures du registre. Les lectures du service Commerce appliqueront le même réglage (lot 1).
- `accountOf` permet à un service enregistré de savoir si une clé a un compte. Les services sont enregistrés par le propriétaire seul.

## Empreintes

- Registre R4, référence : `da407e72827742ea933f0633007ec6e25965b78578db48dc9ea50661a6bd6857`
- Registre R4, variante d'essai 45B : `0f924a146cd24167e4e08fb7162df06ac04a49d6645d52988aa8232027773ee3`
- Contrat `Entreprise.did` : `c8918cb9b5e03a21101d98eab799c3f6f786a6bbb9283ef686cf1d2672cd15fe`
- Références conservées : R3 `08e42ece…`, R3 45B `0bcd259a…` (module en ligne).
