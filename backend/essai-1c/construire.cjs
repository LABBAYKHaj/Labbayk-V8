// Versions installees pour l'essai 1C sur ICP : MEME code que la reference T1-R2, avec deux differences voulues.
//  1. le Candid est public (necessaire au connecteur ICP) ;
//  2. pour le registre, l'inscription libre est fermee par defaut : signup.free vaut 0 au lieu de 1.
//  3. R3, decision du proprietaire du 31 decembre 2026 (constat S6) : la confirmation d'un numero par une agence est fermee
//     par defaut : phone.agencyConfirm vaut 0 au lieu de 1. Rien n'est retire ; la plateforme peut la rouvrir par le reglage.
// Compilation locale, un processus par service. Sorties : backend/essai-1c/{Entreprise,Temoin}/build.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process');const B=path.join(__dirname,'..');
if(process.argv[2]){const [,,name,src,out]=process.argv;const mo=require('motoko');mo.loadPackage(require('motoko/packages/latest/core.json'));mo.setPublicMetadata(['candid:service']);
 mo.write(name+'.mo',fs.readFileSync(src,'utf8'));const o=mo.wasm(name+'.mo','ic');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,name+'.wasm'),Buffer.from(o.wasm));fs.writeFileSync(path.join(out,name+'.did'),o.candid);
 console.log('essai-1c',name,o.wasm.length,'octets',crypto.createHash('sha256').update(Buffer.from(o.wasm)).digest('hex'))}
else{const s=fs.readFileSync(path.join(B,'Entreprise/src/Entreprise.mo'),'utf8');const a='("signup.free", 0, 1, 1), ',b='("signup.free", 0, 1, 0), ';
 if(s.split(a).length!==2)throw new Error('reglage signup.free introuvable ou multiple');fs.mkdirSync(path.join(__dirname,'src'),{recursive:true});const c='("phone.agencyConfirm", 0, 1, 1), ',d='("phone.agencyConfirm", 0, 1, 0), ';
 if(s.split(c).length!==2)throw new Error('reglage phone.agencyConfirm introuvable ou multiple');fs.writeFileSync(path.join(__dirname,'src/Entreprise.mo'),s.replace(a,b).replace(c,d));
 for(const [n,src] of [['Entreprise',path.join(__dirname,'src/Entreprise.mo')],['Temoin',path.join(B,'Temoin/src/Temoin.mo')]]){
  const r=cp.spawnSync(process.execPath,[__filename,n,src,path.join(__dirname,n,'build')],{stdio:'inherit'});if(r.status!==0)process.exit(1);
  fs.copyFileSync(path.join(B,n,'build',n+'.idl.cjs'),path.join(__dirname,n,'build',n+'.idl.cjs'))}}
