// Compile en local (aucun acces reseau) : Wasm, Candid et empreintes. Chaque service est compile dans un processus separe,
// pour que son empreinte ne depende pas de ce qui a ete compile avant lui.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process');
if(process.argv[2]){const [,,name,src,out]=process.argv;const mo=require('motoko');mo.loadPackage(require('motoko/packages/latest/core.json'));
 const f=name+'.mo';mo.write(f,fs.readFileSync(src,'utf8'));const ds=mo.check(f);for(const d of ds.filter(d=>d.severity===1))console.error(src,(d.range.start.line+1)+':'+(d.range.start.character+1),d.message.slice(0,260));
 if(ds.some(d=>d.severity===1))process.exit(1);const o=mo.wasm(f,'ic');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,name+'.wasm'),Buffer.from(o.wasm));fs.writeFileSync(path.join(out,name+'.did'),o.candid);
 console.log(path.relative(__dirname,path.join(out,name+'.wasm')),o.wasm.length,'octets',crypto.createHash('sha256').update(Buffer.from(o.wasm)).digest('hex'))}
else{
 // Variante d'essai a plafonds reduits : MEME code, seules quatre constantes changent. Elle ne sert qu'a tester les plafonds.
 const s=fs.readFileSync(path.join(__dirname,'Entreprise/src/Entreprise.mo'),'utf8');const sub=[['MAX_ACCOUNTS : Nat = 20_000','MAX_ACCOUNTS : Nat = 12'],['MAX_AGENCIES : Nat = 2_000','MAX_AGENCIES : Nat = 3'],['MAX_MEMBERS : Nat = 200','MAX_MEMBERS : Nat = 3'],['MAX_EVENTS : Nat = 20_000','MAX_EVENTS : Nat = 40']];
 let v=s;for(const [a,b] of sub){if(!v.includes(a))throw new Error('constante introuvable '+a);v=v.replace(a,b)}fs.mkdirSync(path.join(__dirname,'variante/src'),{recursive:true});fs.writeFileSync(path.join(__dirname,'variante/src/Entreprise.mo'),v);
 for(const [n,src,out] of [['Entreprise','Entreprise/src/Entreprise.mo','Entreprise/build'],['Temoin','Temoin/src/Temoin.mo','Temoin/build'],['Entreprise','variante/src/Entreprise.mo','variante/build'],['Commerce','Commerce/src/Commerce.mo','Commerce/build']]){
  const r=cp.spawnSync(process.execPath,[__filename,n,path.join(__dirname,src),path.join(__dirname,out)],{stdio:'inherit'});if(r.status!==0)process.exit(1)}}
