// Compare les fichiers compiles aux empreintes de reference. Sortie non nulle au moindre ecart.
const fs=require('fs'),path=require('path'),crypto=require('crypto');const root=path.join(__dirname,'..');const att=require('./EMPREINTES.json');let ko=0;
for(const [f,h] of Object.entries(att)){if(f==='_')continue;let r;try{r=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')}catch(e){r='ABSENT'}
 const ok=r===h;if(!ok)ko++;console.log((ok?'OK    ':'ECART ')+f+(ok?'':'\n      attendu '+h+'\n      obtenu  '+r))}
console.log(ko?ko+' ecart(s)':'Toutes les empreintes concordent.');process.exitCode=ko?1:0;
