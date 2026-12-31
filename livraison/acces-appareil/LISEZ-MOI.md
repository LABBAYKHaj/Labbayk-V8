# Livraison ciblée « accès sur appareil » (ticket n° 16) — interface d'essai uniquement

Préparée en local par Claude à partir de `develop` `256d83b` (fusion de la demande n° 17). Rien n'est installé par ces fichiers.
Cible unique : `4prlh-naaaa-aaaag-azmzq-cai`. Registre et témoin non concernés. Production NO-GO.

Contenu : bouton « J'ai oublié mon code secret », reprise et abandon d'une tentative, messages d'erreur, mention du lien au navigateur. Aa et D4 conservés.

## Reconstruire et comparer

```
cd frontend && npm ci && cd ..
node livraison/acces-appareil/verifier.mjs
```

Le comparateur recalcule l'empreinte du paquet déposé, reconstruit le site par `construire.mjs`, et compare la liste des dix chemins et chaque fichier. Il sort en erreur au moindre écart. La vérification automatique du dépôt l'exécute contre les sources de `256d83b`.

## Empreintes

| Élément | SHA-256 |
|---|---|
| `index.html` connecté | `3cd1a1f9905ea7a9b8a216b6ef93942cedef1659f604c71867c0df3dbc69792c` |
| Référence verrouillée dont il dérive | `1db883d00e7835d17b8d4a3ebd420835844ef76b271c855fc445158d00c77574` |
| Paquet, contenu TAR — **référence commune** | `82070ddb489bd02203bc50e31f27d70abc39e385ebcc8cdef31829f6c77c7c4c` |
| Paquet `.tar.gz` (outil `icp` 1.11.0, deux fabrications identiques) | `ce88b66b742363b74284409613bf9627663952f4a299662159b5ba24ad54b5b1` |
| Module serveur, module de synchronisation, `icp.yaml` | inchangés depuis la 1C |

Les six autres fichiers du site sont identiques à ceux de la livraison Aa + D4 : voir `EMPREINTES-SITE.txt`.

## Installation

Mise à jour du canister existant, sans création (`no_create`), un seul exécutant. Relever les six chemins avant et après ; module et contrôleurs doivent rester inchangés.

## Retour arrière

Réinstaller le paquet Aa + D4 actuellement en ligne : `livraison/aa-d4/LBK8-AaD4-interface.tar.gz`, `8cef00d35a2503203258ae2c7a50485f791a85a3f8bcfa3f18a25da76fd7408a`, `index.html` `75eb1627eefb5992e59c2e7c068eec70231a01ddf238e9041550f68b88292767`.

**Attention, propre à cette livraison** : la nouvelle interface peut écrire dans le navigateur une entrée provisoire que l'ancienne ne connaît pas. Après un retour arrière, une tentative en cours resterait invisible jusqu'à la réinstallation. Le coffre principal garde le même format.

## Limites

- La répétition locale « mise à jour puis retour arrière » n'a pas été refaite : seul `index.html` change, et le comportement du serveur a été relevé le 29 décembre sur les mêmes sept chemins.
- Rien ici ne remplace l'essai sur le téléphone.
