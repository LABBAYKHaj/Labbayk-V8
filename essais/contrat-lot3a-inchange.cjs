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
// Vues par destinataire du 3b. Le controle part du RESULTAT de chaque methode, types developpes jusqu'au bout (types imbriques compris) :
//  1. le resultat developpe doit etre EXACTEMENT celui de contrat/Commerce-lot3b.vues.json : un champ ajoute, retire, renomme ou retype,
//     a n'importe quelle profondeur, ou un type de resultat remplace par un autre, fait echouer ;
//  2. aucun des champs interdits a ce destinataire ne doit y figurer (controle independant du fichier de reference).
// node essais/contrat-lot3a-inchange.cjs --ecrire-vues   reecrit le fichier de reference : a ne faire qu'avec une relecture du contrat.
const FICHIER_VUES=path.join(racine,'contrat/Commerce-lot3b.vues.json');
const INTERDITS={
 sellerReviews:['reservation','account','publicId','seller'],           // le vendeur ne recoit ni reservation ni compte de l'auteur
 publicReviews:['reservation','account','publicId','hidden','version'], // le public : ni reservation, ni etat masque, ni version
 reviewReports:['reservation','account','publicId','code','travelers','travelerName','contact'],   // le proprietaire modere sans connaitre l'auteur ni les signalants
 sellerClosedClaims:['text','account','proof'],                         // le vendeur ne recoit pas le texte du pelerin
 closedClaims:['text','account','proof'],                               // le proprietaire ne garde pas le texte apres la cloture
 caseNotices:['id','closed','closedAt','text','conclusion','code','reservation','seller','status','version'],   // le pelerin : l'existence et la date (A18)
 hajjApproval:['version','recordedAt','expired','agency'],              // le public : seulement l'agrement en cours
 sellerRating:['reservation','account'],offerRating:['reservation','account'],
 myReview:['account'],claimRight:['text','conclusion'],myClosedClaims:['account','seller'],mySellerCases:['account','travelers','contact','proof','status'],
 sellerHajjApproval:['account'],sellerCases:['account','travelers','contact','proof','paymentInfo']};
const resultats=texte=>{const m=develop(texte);const r={};for(const n of Object.keys(INTERDITS)){const t=m.get(n);r[n]=t?JSON.parse(t)[1].join(' | '):'ABSENTE'}return r};
const nomsDeChamps=d=>new Set([...d.matchAll(/(?:^|[{;]\s*)"?([A-Za-z_][A-Za-z0-9_]*)"?\s*:/g)].map(x=>x[1]));
const vues=texte=>{const ko=[];let ref;try{ref=JSON.parse(fs.readFileSync(FICHIER_VUES,'utf8'))}catch(e){return ['fichier de reference des vues illisible']}
 const r=resultats(texte);for(const n of Object.keys(INTERDITS)){
  if(r[n]!==ref[n])ko.push(n+' : resultat different de la reference');
  const c=nomsDeChamps(r[n]);for(const i of INTERDITS[n])if(c.has(i))ko.push(n+' rend le champ interdit « '+i+' »')}
 for(const n of Object.keys(ref))if(!(n in INTERDITS))ko.push(n+' : dans la reference mais sans regle');
 return ko};
let a,b,texteB;try{a=develop(lire('contrat/Commerce-lot3a.did'));texteB=lire('contrat/Commerce-lot3b.did');b=develop(texteB)}catch(e){console.error('ERREUR',e.message);process.exit(2)}
if(process.argv.includes('--ecrire-vues')){fs.writeFileSync(FICHIER_VUES,JSON.stringify(resultats(texteB),null,1)+'\n');console.log('Reference des vues ecrite : '+path.relative(racine,FICHIER_VUES));process.exit(0)}
if(process.argv.includes('--fautif')){
 const fautes=[
  ['cas ajoute a TrackError (type du 3a)',t=>t.replace('type TrackError = \n variant {','type TrackError = \n variant {\n   tooLate;'),'signature'],
  ['champ ajoute a Ledger (type du 3a)',t=>t.replace('type Ledger = \n record {','type Ledger = \n record {\n   note: text;'),'signature'],
  ['verifyReceipt n est plus une lecture rapide',t=>t.replace(/(verifyReceipt: [^;]*?) query;/,'$1;'),'signature'],
  ['reservation rendue au vendeur dans un avis',t=>t.replace('type SellerReview = \n record {','type SellerReview = \n record {\n   reservation: ReservationId;'),'vue'],
  ['texte du pelerin rendu au vendeur apres cloture',t=>t.replace('type SellerClosedClaim = \n record {','type SellerClosedClaim = \n record {\n   "text": text;'),'vue'],
  ['texte du pelerin garde par le proprietaire apres cloture',t=>t.replace('type AdminClosedClaim = \n record {','type AdminClosedClaim = \n record {\n   "text": text;'),'vue'],
  ['texte de la reclamation du vendeur rendu au pelerin',t=>t.replace('type CaseNotice = record {at: Time;};','type CaseNotice = record {at: Time; "text": text;};'),'vue'],
  ['numero et etat du dossier vendeur rendus au pelerin (projet version 1)',t=>t.replace('type CaseNotice = record {at: Time;};','type CaseNotice = record {at: Time; closed: bool; id: CaseId;};'),'vue'],
  ['caseNotices rend le dossier complet du vendeur (vec SellerCase)',t=>{const u=t.replace(/(caseNotices: \([^)]*\) -> \()[^)]*\)/,'$1CareResult_X)');return u===t?t:u.replace('type CaseNotice = record','type CareResult_X = variant { ok: vec SellerCase; err: CareError; };\ntype CaseNotice = record')},'vue'],
  ['compte de l auteur rendu au proprietaire dans un signalement',t=>t.replace('type ReviewReport = \n record {','type ReviewReport = \n record {\n   account: AccountId;'),'vue'],
  ['nom d un voyageur rendu au proprietaire dans un signalement (travelerName)',t=>t.replace('type ReviewReport = \n record {','type ReviewReport = \n record {\n   travelerName: text;'),'vue'],
  ['champ ajoute dans un type imbrique (Reply, rendu dans tous les avis)',t=>t.replace('type Reply = \n record {','type Reply = \n record {\n   author: AccountId;'),'vue'],
  ['champ retype sans changer de nom (PublicHajjApproval.number)',t=>t.replace(/(type PublicHajjApproval = \n record \{[^}]*?number: )text/,'$1nat'),'vue'],
  ['champ retire d une vue (HajjApprovalState.version)',t=>t.replace(/(type HajjApprovalState = \n record \{[^}]*?)\n   version: Version;/,'$1'),'vue'],
  ['vue limitee a la date refusee a tort ? non : le contrat conforme passe',t=>t+'\n','conforme']];
 let ko=0;for(const [nom,f,genre] of fautes){const t=f(texteB);if(t===texteB){console.log('FAIL '+nom+' : texte introuvable');ko++;continue}
  if(genre==='conforme'){const v=vues(t);console.log((v.length?'FAIL ':'PASS ')+'contrat conforme accepte : CaseNotice limitee a la date'+(v.length?' — REFUSE : '+v.join(' ; '):''));if(v.length)ko++;continue}
  let vu,detail='';try{if(genre==='signature')vu=ecarts(a,develop(t)).length;else{const v=vues(t);vu=v.length;detail=' ['+v.join(' ; ')+']'}}catch(e){vu=0;detail=' [contrat fautif illisible : '+e.message+']'}
  console.log((vu?'PASS ':'FAIL ')+'contrat fautif detecte : '+nom+(vu?detail:' — NON detecte'+detail));if(!vu)ko++}
 console.log(ko?ko+' controle(s) en echec':'Les '+(fautes.length-1)+' contrats fautifs sont tous detectes, et le contrat conforme est accepte.');process.exit(ko?1:0)}
const changes=ecarts(a,b),ajoutees=[...b.keys()].filter(n=>!a.has(n)),rapides=[...b].filter(([,t])=>JSON.parse(t)[2].includes('query')).length,v=vues(texteB);
console.log(`Methodes des lots 1, 2 et 3a : ${a.size}. Inchangees dans le projet du lot 3b : ${a.size-changes.length}.`+(changes.length?' MODIFIEES : '+changes.join(', '):''));
console.log(`Methodes du projet du lot 3b : ${b.size}, dont ${ajoutees.length} ajoutees et ${rapides} lectures rapides.`);
console.log(v.length?'Vues par destinataire NON conformes : '+v.join(' ; '):'Vues par destinataire conformes (vendeur, public, proprietaire, pelerin).');
process.exit(changes.length||v.length?1:0);
