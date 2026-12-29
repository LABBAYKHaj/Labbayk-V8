# Contrat entre l'interface et les services

`Entreprise.did` et `Temoin.did` sont le contrat de référence T1-R2, tel que le compilateur le produit.

- L'interface ne dépend que de ces deux fichiers.
- Toute modification du contrat passe par une demande de fusion relue par les deux IA, **avant** le code.
- `npm run empreintes` échoue si le contrat suivi ici diffère de celui que produit la compilation.

Empreintes : `Entreprise.did` `c070751c…f0980e4b`, 84 méthodes ; `Temoin.did` `6338aa06…2ef72e0c`, 4 méthodes.
