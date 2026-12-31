'use strict';
// Controle independant du paquet de mise a jour du registre d'essai (demande de fusion n° 26, relecture de ChatGPT).
// Compare le paquet depose, le module du dossier et le module RECONSTRUIT par `npm run build`.
// N'ouvre aucune connexion, n'installe rien. Usage, depuis la racine, apres `npm run build` : node livraison/registre-r3/verifier.cjs
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),zlib=require('node:zlib'),cp=require('node:child_process');
const ici=__dirname,racine=path.resolve(ici,'../..');
const sha=d=>crypto.createHash('sha256').update(d).digest('hex');
const MODULE='0bcd259a394d396432ddd6714b1858d777f68e24880f781bf108b64773b8aa36';
const ATTENDU={
  gz:'2f033a0ab00daa0f6a225313eed8554549080514dd6eca41af03a0c0f512097a',
  tar:'6bc008b529c837a1f597d1e6f53f9c0c4d2c3a2e6fec0a2ba2a2546c33769f27',
  yaml:'f15a2b77baabafd5744130bb4bc6d34e206a7c493f1c7fd5f72c05e88c61834e',
  chemins:['canisters/'+MODULE+'.wasm','icp.yaml']};
let echecs=0;const controle=(nom,ok,detail='')=>{console.log((ok?'OK    ':'ECHEC ')+nom+(ok?'':'  '+detail));if(!ok)echecs++};
const fichiers=d=>fs.readdirSync(d,{recursive:true}).map(String).filter(f=>fs.statSync(path.join(d,f)).isFile()).map(f=>f.split('\\').join('/')).sort();

// 1. Le fichier depose.
const gz=fs.readFileSync(path.join(ici,'LBK8-registre-R3.tar.gz'));
controle('paquet .tar.gz = empreinte annoncee',sha(gz)===ATTENDU.gz,sha(gz));
controle('contenu TAR',sha(zlib.gunzipSync(gz))===ATTENDU.tar,sha(zlib.gunzipSync(gz)));

// 2. Inventaire exact : deux fichiers, rien d'autre (ni greffon, ni second canister, ni script).
const ext=fs.mkdtempSync(path.join(os.tmpdir(),'registre-r3-'));
cp.execFileSync('tar',['-xzf',path.join(ici,'LBK8-registre-R3.tar.gz'),'-C',ext]);
const presents=fichiers(ext);
controle('inventaire exact ('+ATTENDU.chemins.length+' fichiers)',JSON.stringify(presents)===JSON.stringify(ATTENDU.chemins),presents.join(', '));

// 3. Configuration embarquee : figee par empreinte, puis relue ligne a ligne.
const yaml=fs.readFileSync(path.join(ext,'icp.yaml'),'utf8');
controle('configuration embarquee = empreinte figee',sha(yaml)===ATTENDU.yaml,sha(yaml));
controle('un seul canister, nomme registre',(yaml.match(/^- name:/gm)||[]).length===1&&/^- name: registre$/m.test(yaml));
controle('une seule etape, module preconstruit, meme empreinte',(yaml.match(/- type:/g)||[]).length===1&&yaml.includes('type: pre-built')&&yaml.includes('path: canisters/'+MODULE+'.wasm')&&yaml.includes('sha256: '+MODULE));
controle('aucun controleur fixe par le paquet',/^\s+controllers: null$/m.test(yaml)&&(yaml.match(/controllers/g)||[]).length===1);
controle('aucun reseau, environnement ni dependance embarques',/^dependencies: \[\]$/m.test(yaml)&&/^networks: \[\]$/m.test(yaml)&&/^environments: \[\]$/m.test(yaml));
controle('argument embarque = argument du manifeste du dossier',yaml.includes('value: (principal "rrkah-fqaaa-aaaaa-aaaaq-cai")')&&fs.readFileSync(path.join(ici,'icp.yaml'),'utf8').includes("init_args: '(principal \"rrkah-fqaaa-aaaaa-aaaaq-cai\")'"));

// 4. Egalite octet pour octet : module embarque, module du dossier, module reconstruit, reference versionnee.
const embarque=fs.readFileSync(path.join(ext,'canisters',MODULE+'.wasm'));
const dossier=fs.readFileSync(path.join(ici,'wasm/Entreprise-45B-R3.wasm'));
// Depuis R4, la construction courante n'est plus R3 : la reference R3 45B est conservee dans backend/ref.
const reconstruitP=path.join(racine,'backend/ref/Entreprise-R3-45B.wasm');
controle('module embarque : empreinte',sha(embarque)===MODULE,sha(embarque));
controle('module embarque = module du dossier, octet pour octet',embarque.equals(dossier));
if(fs.existsSync(reconstruitP))controle('module embarque = reference R3 45B conservee (backend/ref), octet pour octet',embarque.equals(fs.readFileSync(reconstruitP)));
else controle('reference R3 45B presente',false,'backend/ref/Entreprise-R3-45B.wasm manquant');
const ref=JSON.parse(fs.readFileSync(path.join(racine,'backend/EMPREINTES.json'),'utf8'));
controle('reference backend/EMPREINTES.json',ref['backend/ref/Entreprise-R3-45B.wasm']===MODULE);
controle('manifeste du dossier : meme empreinte',fs.readFileSync(path.join(ici,'icp.yaml'),'utf8').includes('sha256: '+MODULE));
fs.rmSync(ext,{recursive:true,force:true});
console.log(echecs?('\n'+echecs+' ECHEC(S)'):'\nPaquet conforme : archive, inventaire, configuration et module identiques a la reference R3 45B conservee dans backend/ref.');
process.exitCode=echecs?1:0;
