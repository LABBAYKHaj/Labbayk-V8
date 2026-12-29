// Compare les fichiers compiles aux empreintes de reference. Sortie non nulle au moindre ecart.
const fs=require('fs'),path=require('path'),crypto=require('crypto');const root=path.join(__dirname,'..');const att=require('./EMPREINTES.json');let ko=0;
for(const [f,h] of Object.entries(att)){if(f==='_')continue;let r;try{r=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')}catch(e){r='ABSENT'}
 const ok=r===h;if(!ok)ko++;console.log((ok?'OK    ':'ECART ')+f+(ok?'':'\n      attendu '+h+'\n      obtenu  '+r))}
// Comparaison directe, octet pour octet, des contrats produits par la compilation aux contrats suivis dans contrat/.
for(const n of ['Entreprise','Temoin'])for(const d of ['backend','backend/essai-1c']){const f=d+'/'+n+'/build/'+n+'.did';let ok=false;try{ok=fs.readFileSync(path.join(root,f)).equals(fs.readFileSync(path.join(root,'contrat',n+'.did')))}catch(e){}if(!ok)ko++;console.log((ok?'OK    ':'ECART ')+f+' = contrat/'+n+'.did')}
console.log(ko?ko+' ecart(s)':'Toutes les empreintes concordent.');process.exitCode=ko?1:0;
