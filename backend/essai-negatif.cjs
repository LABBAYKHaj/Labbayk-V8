// Essai negatif : un controle en echec doit faire sortir chaque suite avec un code non nul.
// Sans cela, l'automate afficherait un succes alors qu'un controle a echoue (defaut trouve par ChatGPT, demande n° 2).
// Chaque suite est relancee avec un echec force ; on exige le code de sortie 1 et la mention d'au moins un FAIL.
const cp=require('child_process'),path=require('path');const d=__dirname;
const suites=[['t1-tests.cjs'],['criteres-34b.cjs',path.join(d,'Entreprise/build/Entreprise.wasm')],['essai-1c/ferme.cjs',path.join(d,'essai-1c')],['essai-1c/ordre-etapes-4-5.cjs',path.join(d,'essai-1c')],['essai-1c/ajout-direct.cjs',path.join(d,'essai-1c')]];
let ko=0;
for(const [f,...args] of suites){const r=cp.spawnSync(process.execPath,[path.join(d,f),...args],{env:{...process.env,LABBAYK_FORCER_ECHEC:'1'},encoding:'utf8'});
 const m=/(\d+) PASS, (\d+) FAIL/.exec(r.stdout||'');const ok=r.status===1&&m&&Number(m[2])===1;if(!ok)ko++;
 console.log((ok?'PASS ':'FAIL ')+'echec force dans '+f+' : code de sortie '+r.status+', bilan « '+(m?m[0]:'absent')+' »')}
console.log(ko?ko+' suite(s) ne signalent pas un echec':'Les cinq suites signalent un echec par leur code de sortie.');process.exitCode=ko?1:0;
