// Comparaison indépendante du paquet déposé avec une reconstruction propre.
// Échoue si un fichier manque, diffère ou s'ajoute. N'ouvre aucune connexion, n'installe rien.
// Usage, depuis la racine du dépôt, après `npm ci` dans frontend/ : node livraison/version-affichage/verifier.mjs
import {readFileSync,mkdtempSync,readdirSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {join,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const ici=dirname(fileURLToPath(import.meta.url));
const sha=d=>createHash('sha256').update(d).digest('hex');
const ATTENDU={
  gz:'df8ebb117191309c43a4dd1351ed86651acf217f8ad909a46c904343e58c9f03',
  tar:'dfde53547bfd98386c11fa0f26ca947e4df096881417751c9c9fa29a31aef09f',
  fixes:{ // identiques au paquet 1C déjà installé
    'icp.yaml':'04c8a8a5becd65536a81ef2b69b540fd27933c0dd01f458f989273e44e103cc9',
    'canisters/1b518cfbaec12ff9873151472b8a009182cdd14e4b3517b9fd5048b598fd5ab1.wasm':'1b518cfbaec12ff9873151472b8a009182cdd14e4b3517b9fd5048b598fd5ab1',
    'plugins/6deedcc2127a3bda014af9e08aff83ee58c95125050acb296676aa234906a08e.wasm':'6deedcc2127a3bda014af9e08aff83ee58c95125050acb296676aa234906a08e'}};
const SITE='plugins/frontend/0/dirs/site/';
let echecs=0;
const controle=(nom,ok,detail='')=>{ console.log((ok?'OK    ':'ECHEC ')+nom+(ok?'':'  '+detail)); if(!ok)echecs++; };
const fichiers=d=>readdirSync(d,{recursive:true}).map(String).filter(f=>statSync(join(d,f)).isFile()).map(f=>f.split('\\').join('/')).sort();

// 1. Le fichier déposé et son contenu TAR.
const gz=readFileSync(join(ici,'LBK8-version-affichage-interface.tar.gz'));
controle('paquet .tar.gz',sha(gz)===ATTENDU.gz,sha(gz));
controle('contenu TAR',sha(gunzipSync(gz))===ATTENDU.tar,sha(gunzipSync(gz)));

// 2. Reconstruction propre depuis les sources de cette révision.
const neuf=mkdtempSync(join(tmpdir(),'version-'));
execFileSync('node',[join(ici,'construire.mjs'),join(neuf,'s')],{stdio:'ignore'});
const releve=readFileSync(join(ici,'EMPREINTES-SITE.txt'),'utf8');
controle('relevé versionné = reconstruction',releve===readFileSync(join(neuf,'s/EMPREINTES-SITE.txt'),'utf8'));

// 3. Contenu extrait : liste exacte des chemins, puis chaque fichier.
const ext=join(neuf,'x');
execFileSync('mkdir',['-p',ext]); execFileSync('tar',['-xzf',join(ici,'LBK8-version-affichage-interface.tar.gz'),'-C',ext]);
const reconstruits=fichiers(join(neuf,'s/site'));
const attendus=[...Object.keys(ATTENDU.fixes),...reconstruits.map(f=>SITE+f)].sort();
const presents=fichiers(ext);
controle('liste exacte des chemins ('+attendus.length+')',JSON.stringify(attendus)===JSON.stringify(presents),
  'en trop: '+presents.filter(f=>!attendus.includes(f))+' | manquants: '+attendus.filter(f=>!presents.includes(f)));
for(const [f,h] of Object.entries(ATTENDU.fixes))controle(f.slice(0,28)+'…',presents.includes(f)&&sha(readFileSync(join(ext,f)))===h);
for(const f of reconstruits){
  const a=readFileSync(join(neuf,'s/site',f)), p=join(ext,SITE+f);
  controle('site/'+f,presents.includes(SITE+f)&&a.equals(readFileSync(p)));
}
controle('huit fichiers de site',reconstruits.length===8,String(reconstruits.length));
console.log(echecs?('\n'+echecs+' ECHEC(S)'):'\nPaquet conforme à la reconstruction.');
process.exitCode=echecs?1:0;
