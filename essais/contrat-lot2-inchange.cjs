'use strict';
// Le projet de contrat du lot 3 ne doit changer AUCUNE des 46 methodes gelees des lots 1 et 2 : memes arguments, memes resultats, memes modes,
// types developpes jusqu'au bout. Meme methode que essais/contrat-lot1-inchange.cjs.
// node essais/contrat-lot2-inchange.cjs            compare contrat/Commerce-lot2.did a contrat/Commerce-lot3.did
// node essais/contrat-lot2-inchange.cjs --fautif   prouve que le controle echoue sur trois contrats volontairement fautifs (sortie 0 si les trois sont detectes)
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const racine=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(racine,'backend/idl-gen.cjs'),'utf8').replace(/\nfor\(const n of[^\n]*\n?$/,'\n');
const develop=texte=>{const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'contrat-'));fs.mkdirSync(path.join(tmp,'Commerce/build'),{recursive:true});fs.writeFileSync(path.join(tmp,'Commerce/build/Commerce.did'),texte);
 const ctx={require:require('node:module').createRequire(path.join(racine,'backend/x.cjs')),__dirname:tmp,console,JSON,Map,Error};vm.runInNewContext(source+'\ngenerate("Commerce");',ctx);
 const js=fs.readFileSync(path.join(tmp,'Commerce/build/Commerce.idl.cjs'),'utf8');fs.rmSync(tmp,{recursive:true,force:true});
 const m={exports:{}};new Function('exports',js)(m.exports);const {IDL}=require(path.join(racine,'node_modules/@icp-sdk/core/lib/cjs/candid/index.js'));
 const svc=m.exports.idlFactory({IDL});return new Map(svc._fields.map(([n,f])=>[n,JSON.stringify([f.argTypes.map(t=>t.display()),f.retTypes.map(t=>t.display()),f.annotations])]))};
const lire=f=>fs.readFileSync(path.join(racine,f),'utf8');
const ecarts=(avant,apres)=>[...avant].filter(([n,t])=>apres.get(n)!==t).map(([n])=>n);
let lot2,lot3,texte3;try{lot2=develop(lire('contrat/Commerce-lot2.did'));texte3=lire('contrat/Commerce-lot3.did');lot3=develop(texte3)}catch(e){console.error('ERREUR',e.message);process.exit(2)}
if(process.argv.includes('--fautif')){
 // Trois fautes : un cas d'erreur ajoute au type du lot 2, un champ ajoute a Reservation, une lecture rapide devenue appel ordinaire.
 const fautes=[['cas ajoute a BookingError',t=>t.replace('type BookingError = \n variant {','type BookingError = \n variant {\n   tooLate;'),14],
  ['champ ajoute a Reservation',t=>t.replace('type Reservation = \n record {','type Reservation = \n record {\n   ready: bool;'),4],
  ['verifyReservation n\'est plus une lecture rapide',t=>t.replace(/(verifyReservation: [^;]*?) query;/,'$1;'),1]];
 let ko=0;for(const [nom,f,attendu] of fautes){const t=f(texte3);let n=-1;if(t!==texte3){try{n=ecarts(lot2,develop(t)).length}catch(e){n=-2}}
  const ok=n===attendu;if(!ok)ko++;console.log((ok?'PASS':'FAIL')+' contrat fautif « '+nom+' » : '+(n<0?'faute non appliquee ou contrat illisible':n+' methode(s) signalee(s), '+attendu+' attendue(s)'))}
 process.exitCode=ko?1:0}
else{
 const ko=ecarts(lot2,lot3);for(const n of ko)console.log('FAIL '+n+' : la signature developpee des lots 1 et 2 a change dans le projet du lot 3');
 const ajoutees=[...lot3.keys()].filter(n=>!lot2.has(n));
 console.log((ko.length?'FAIL':'PASS')+' contrat : '+(lot2.size-ko.length)+' methodes des lots 1 et 2 sur '+lot2.size+' inchangees, types developpes ; '+ajoutees.length+' methodes ajoutees par le projet du lot 3 ('+ajoutees.join(', ')+')');
 process.exitCode=ko.length?1:0}
