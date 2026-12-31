'use strict';
// Le contrat du lot 2 ne doit changer AUCUNE des 32 methodes gelees du lot 1 : memes arguments, memes resultats, types developpes jusqu'au bout.
// (Reserve de ChatGPT, demande n° 33 : un cas d'erreur ajoute au type commun aurait elargi 31 methodes sur 32.)
// node essais/contrat-lot1-inchange.cjs
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const racine=path.resolve(__dirname,'..');
// Reprend la fonction de developpement de backend/idl-gen.cjs, sans sa boucle finale ni ses ecritures dans backend/.
const source=fs.readFileSync(path.join(racine,'backend/idl-gen.cjs'),'utf8').replace(/\nfor\(const n of[^\n]*\n?$/,'\n');
const develop=did=>{const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'contrat-'));fs.mkdirSync(path.join(tmp,'Commerce/build'),{recursive:true});fs.writeFileSync(path.join(tmp,'Commerce/build/Commerce.did'),fs.readFileSync(did));
 const ctx={require:require('node:module').createRequire(path.join(racine,'backend/x.cjs')),__dirname:tmp,console,JSON,Map,Error};vm.runInNewContext(source+'\ngenerate("Commerce");',ctx);
 const js=fs.readFileSync(path.join(tmp,'Commerce/build/Commerce.idl.cjs'),'utf8');fs.rmSync(tmp,{recursive:true,force:true});
 const m={exports:{}};new Function('exports',js)(m.exports);const {IDL}=require(path.join(racine,'node_modules/@icp-sdk/core/lib/cjs/candid/index.js'));
 const svc=m.exports.idlFactory({IDL});return new Map(svc._fields.map(([n,f])=>[n,js.length&&JSON.stringify([f.argTypes.map(t=>t.display()),f.retTypes.map(t=>t.display()),f.annotations])]))};
let lot1,lot2;try{lot1=develop(path.join(racine,'contrat/Commerce-lot1.did'));lot2=develop(path.join(racine,'contrat/Commerce-lot2.did'))}catch(e){console.error('ERREUR',e.message);process.exit(2)}
let ko=0;for(const [n,t] of lot1){if(lot2.get(n)!==t){ko++;console.log('FAIL '+n+' : la signature developpee du lot 1 a change dans le contrat du lot 2')}}
const ajoutees=[...lot2.keys()].filter(n=>!lot1.has(n));
console.log((ko?'FAIL':'PASS')+' contrat : '+(lot1.size-ko)+' methodes du lot 1 sur '+lot1.size+' inchangees, types developpes ; '+ajoutees.length+' methodes ajoutees par le lot 2 ('+ajoutees.join(', ')+')');
process.exitCode=ko?1:0;
