// Livraison ciblée « version et affichage » (ticket n° 15) pour l'interface d'essai. Construction LOCALE uniquement :
// ce script n'ouvre aucune connexion et n'installe rien.
// Usage, depuis la racine du dépôt, après `npm ci` dans frontend/ :
//   node livraison/version-affichage/construire.mjs <dossier de sortie vide>
import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const racine=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const sortie=resolve(process.argv[2]||'');
if(!process.argv[2] || (existsSync(sortie) && readdirSync(sortie).length))throw Error('Indiquer un dossier de sortie vide.');
const sha=d=>createHash('sha256').update(d).digest('hex');
const VERROUILLE='3e22e913b7f088bd612cb77b99fd972c6c0a959688016cbc76b2dbf71c1c5ab4';
const CIBLES={autorisation1C:true,'LBK8-ESSAI-REGISTRE':'ewgf4-nqaaa-aaaau-ahnba-cai',
  'LBK8-ESSAI-TEMOIN':'pbxds-kqaaa-aaaam-ajwca-cai','LBK8-ESSAI-INTERFACE':'4prlh-naaaa-aaaag-azmzq-cai'};

// 1. Copie de travail : le dépôt n'est pas modifié.
const travail=join(sortie,'travail');
mkdirSync(travail,{recursive:true});
cpSync(join(racine,'frontend'),travail,{recursive:true});

// 2. Témoin : la copie redonne d'abord la référence verrouillée du ticket 15.
execFileSync('node',['build.mjs'],{cwd:travail});
const verrou=sha(readFileSync(join(travail,'dist/index.html')));
if(verrou!==VERROUILLE)throw Error('Référence verrouillée du ticket 15 non retrouvée : '+verrou);

// 3. Les deux mêmes retouches du générateur qu'en 1C, chacune exigée une seule fois.
let gen=readFileSync(join(travail,'build.mjs'),'utf8');
const une=(avant,apres)=>{ if(gen.split(avant).length!==2)throw Error('Générateur inattendu : '+avant.slice(0,40)); gen=gen.replace(avant,apres); };
const debut=gen.indexOf('// Livraison 45B de contrôle.'), fin=gen.indexOf("if(dest!==null)throw Error('Verrou requis.');");
if(debut<0||fin<0)throw Error('Bloc de verrou introuvable.');
gen=gen.slice(0,debut)+"const dest=checkConfig(JSON.parse(read('cibles.json')));"+gen.slice(fin+"if(dest!==null)throw Error('Verrou requis.');".length);
une(`const connect="'none'";`,`const connect=dest?'https://icp-api.io':"'none'";`);
writeFileSync(join(travail,'build.mjs'),gen);
writeFileSync(join(travail,'cibles.json'),JSON.stringify(CIBLES));
execFileSync('node',['build.mjs'],{cwd:travail});
const cible=readFileSync(join(travail,'dist/index.html'),'utf8');
if(!cible.includes('connect-src https://icp-api.io;'))throw Error('HTML non connecté.');
// Comme en 1C : la page ne connaît que le registre et sa propre origine ; elle n'appelle jamais le témoin.
for(const n of ['LBK8-ESSAI-REGISTRE','LBK8-ESSAI-INTERFACE'])if(!cible.includes(CIBLES[n]))throw Error('Canister absent : '+n);
if(cible.includes(CIBLES['LBK8-ESSAI-TEMOIN']))throw Error('Le témoin ne doit pas figurer dans la page.');

// 4. D4 par le générateur du dépôt, sans le modifier.
const {packageD4}=await import(pathToFileURL(join(travail,'d4/build.mjs')).href);
const site=join(sortie,'site');
mkdirSync(join(site,'.well-known'),{recursive:true});
const lignes=[];
for(const f of packageD4(cible)){ writeFileSync(join(site,f.name),f.data); lignes.push([f.sha256,f.data.length,f.name]); }

// 5. Architecture ICP inchangée depuis la 1C ; en-têtes nouveaux : revalidation de la page et du repère de version.
const archi=readFileSync(join(racine,'frontend/hebergement/site/.well-known/ic-architecture'));
if(sha(archi)!=='f052bb3f98890f6cd09757c916dd27298e8339ebed2090ecfef8541005aec0b8')throw Error('Architecture ICP modifiée.');
writeFileSync(join(site,'.well-known/ic-architecture'),archi);
const entetes=Buffer.from('/.well-known/ic-architecture\n  Content-Type: application/json\n/\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n/version.png\n  Cache-Control: no-cache\n');
if(sha(entetes)!=='f4d40fe9d9eaa159c42aceeb0c6c1a05fad842b4c87704ae36ca1676e79216e9')throw Error('_headers inattendu.');
writeFileSync(join(site,'_headers'),entetes);
lignes.push([sha(archi),archi.length,'.well-known/ic-architecture'],[sha(entetes),entetes.length,'_headers']);

const texte=lignes.map(l=>l[0]+'  '+String(l[1]).padStart(8)+'  '+l[2]).join('\n')+'\n';
writeFileSync(join(sortie,'EMPREINTES-SITE.txt'),texte);
process.stdout.write(texte);
