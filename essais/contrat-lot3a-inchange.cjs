'use strict';
// Le projet de contrat du lot 3b ne doit changer AUCUNE des 69 methodes gelees des lots 1, 2 et 3a : memes arguments, memes resultats,
// memes modes, types developpes jusqu'au bout. Meme methode que essais/contrat-lot2-inchange.cjs. Il controle aussi les vues par destinataire du 3b.
// node essais/contrat-lot3a-inchange.cjs            compare contrat/Commerce-lot3a.did a contrat/Commerce-lot3b.did
// node essais/contrat-lot3a-inchange.cjs --fautif   prouve que le controle echoue sur des contrats volontairement fautifs (sortie 0 si tous sont detectes)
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
// Champs d'un type enregistrement du fichier Candid, tries.
const champs=(texte,nom)=>{const m=new RegExp('type '+nom+' = \\n record \\{([^}]*)\\}').exec(texte);return m?m[1].split(';').map(x=>x.trim().split(':')[0]).filter(Boolean).sort().join(','):'ABSENT'};
// Vues par destinataire du 3b : ce que chacun ne doit PAS recevoir. Rend la liste des manques ; vide si tout est conforme.
const VUES=[
 ['SellerReview','at,comment,displayName,editedAt,hidden,id,offer,offerTitle,rating,reply,version','le vendeur ne recoit ni reservation ni compte de l auteur'],
 ['PublicReview','at,comment,displayName,editedAt,id,offer,offerTitle,rating,reply,seller','le public ne recoit ni reservation, ni etat masque, ni version'],
 ['ReviewReport','at,comment,displayName,hidden,id_absent','(controle a part)'],
 ['SellerClosedClaim','closedAt,code,conclusion,id,openedAt,reservation','le vendeur ne recoit pas le texte du pelerin'],
 ['AdminClosedClaim','closedAt,code,conclusion,id,openedAt,reservation,seller','le proprietaire ne garde pas le texte apres la cloture'],
 ['CaseNotice','at,closed,id','le pelerin ne recoit que l existence et la date'],
 ['PublicHajjApproval','authority,country,number,season,validUntil','le public ne recoit ni version ni date d enregistrement']];
const vues=texte=>{const ko=[];for(const [nom,attendu,pourquoi] of VUES){const c=champs(texte,nom);
  if(nom==='ReviewReport'){for(const interdit of ['reservation','account','code'])if(c.split(',').includes(interdit))ko.push(nom+' porte '+interdit)}
  else if(c!==attendu)ko.push(nom+' : '+c+' ('+pourquoi+')')}
 return ko};
let a,b,texteB;try{a=develop(lire('contrat/Commerce-lot3a.did'));texteB=lire('contrat/Commerce-lot3b.did');b=develop(texteB)}catch(e){console.error('ERREUR',e.message);process.exit(2)}
if(process.argv.includes('--fautif')){
 const fautes=[
  ['cas ajoute a TrackError (type du 3a)',t=>t.replace('type TrackError = \n variant {','type TrackError = \n variant {\n   tooLate;'),'signature'],
  ['champ ajoute a Ledger (type du 3a)',t=>t.replace('type Ledger = \n record {','type Ledger = \n record {\n   note: text;'),'signature'],
  ['verifyReceipt n est plus une lecture rapide',t=>t.replace(/(verifyReceipt: [^;]*?) query;/,'$1;'),'signature'],
  ['reservation rendue au vendeur dans un avis',t=>t.replace('type SellerReview = \n record {','type SellerReview = \n record {\n   reservation: ReservationId;'),'vue'],
  ['texte du pelerin rendu au vendeur apres cloture',t=>t.replace('type SellerClosedClaim = \n record {','type SellerClosedClaim = \n record {\n   "text": text;'),'vue'],
  ['texte de la reclamation du vendeur rendu au pelerin',t=>t.replace('type CaseNotice = \n record {','type CaseNotice = \n record {\n   "text": text;'),'vue'],
  ['compte de l auteur rendu au proprietaire dans un signalement',t=>t.replace('type ReviewReport = \n record {','type ReviewReport = \n record {\n   account: AccountId;'),'vue']];
 let ko=0;for(const [nom,f,genre] of fautes){const t=f(texteB);if(t===texteB){console.log('FAIL '+nom+' : texte introuvable');ko++;continue}
  let vu;try{vu=genre==='signature'?ecarts(a,develop(t)).length:vues(t).length}catch(e){vu=1}
  console.log((vu?'PASS ':'FAIL ')+'contrat fautif detecte : '+nom+(vu?'':' — NON detecte'));if(!vu)ko++}
 console.log(ko?ko+' contrat(s) fautif(s) non detecte(s)':'Les '+fautes.length+' contrats fautifs sont tous detectes.');process.exit(ko?1:0)}
const changes=ecarts(a,b),ajoutees=[...b.keys()].filter(n=>!a.has(n)),rapides=[...b].filter(([,t])=>JSON.parse(t)[2].includes('query')).length,v=vues(texteB);
console.log(`Methodes des lots 1, 2 et 3a : ${a.size}. Inchangees dans le projet du lot 3b : ${a.size-changes.length}.`+(changes.length?' MODIFIEES : '+changes.join(', '):''));
console.log(`Methodes du projet du lot 3b : ${b.size}, dont ${ajoutees.length} ajoutees et ${rapides} lectures rapides.`);
console.log(v.length?'Vues par destinataire NON conformes : '+v.join(' ; '):'Vues par destinataire conformes (vendeur, public, proprietaire, pelerin).');
process.exit(changes.length||v.length?1:0);
