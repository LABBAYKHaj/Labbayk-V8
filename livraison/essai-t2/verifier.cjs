'use strict';
// Controle independant des deux paquets de l'essai en ligne de la tranche 2 (ticket n° 19). N'ouvre aucune connexion, n'installe rien.
// Usage, depuis la racine, apres `npm run build` : node livraison/essai-t2/verifier.cjs
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),cp=require('node:child_process');
const ici=__dirname,racine=path.resolve(ici,'../..');const sha=d=>crypto.createHash('sha256').update(d).digest('hex');
const ref=JSON.parse(fs.readFileSync(path.join(racine,'backend/EMPREINTES.json'),'utf8'));
const PAQUETS=[
 {dossier:'registre-r4',archive:'LBK8-registre-R4.tar.gz',gz:'712d54a77cd617bf53f0c1b755914f334250205a4f71f8f19b987a4ce5aa8cf3',nom:'registre',wasm:'wasm/Entreprise-45B-R4.wasm',
  module:'0f924a146cd24167e4e08fb7162df06ac04a49d6645d52988aa8232027773ee3',cle:'backend/essai-1c/Entreprise/build/Entreprise.wasm',arg:'(principal "rrkah-fqaaa-aaaaa-aaaaq-cai")'},
 {dossier:'commerce',archive:'LBK8-commerce-lots-1-2.tar.gz',gz:'9e6b4463770b0fedf60f0e2ce40adcef24cc1f50e9422f8291eab3de69d44c9c',nom:'commerce',wasm:'wasm/Commerce-lots-1-2.wasm',
  module:'d3dde551978fcf6b6f34caadc4d5a361e70cee3ce80d48766b4d236371ab40d1',cle:'backend/ref/Commerce-lot2.wasm',arg:'(principal "ewgf4-nqaaa-aaaau-ahnba-cai")'}];
let echecs=0;const controle=(nom,ok,detail='')=>{console.log((ok?'OK    ':'ECHEC ')+nom+(ok?'':'  '+detail));if(!ok)echecs++};
const fichiers=d=>fs.readdirSync(d,{recursive:true}).map(String).filter(f=>fs.statSync(path.join(d,f)).isFile()).map(f=>f.split('\\').join('/')).sort();
for(const p of PAQUETS){const d=path.join(ici,p.dossier),t='['+p.dossier+'] ';
 const gz=fs.readFileSync(path.join(d,p.archive));controle(t+'archive = empreinte annoncee',sha(gz)===p.gz,sha(gz));
 const ext=fs.mkdtempSync(path.join(os.tmpdir(),'essai-t2-'));cp.execFileSync('tar',['-xzf',path.join(d,p.archive),'-C',ext]);
 const attendus=['canisters/'+p.module+'.wasm','icp.yaml'];controle(t+'inventaire exact : deux fichiers, rien d autre',JSON.stringify(fichiers(ext))===JSON.stringify(attendus),fichiers(ext).join(', '));
 const yaml=fs.readFileSync(path.join(ext,'icp.yaml'),'utf8');
 controle(t+'un seul canister, nomme '+p.nom,(yaml.match(/^- name:/gm)||[]).length===1&&new RegExp('^- name: '+p.nom+'$','m').test(yaml));
 controle(t+'une seule etape, module preconstruit, meme empreinte',(yaml.match(/- type:/g)||[]).length===1&&yaml.includes('type: pre-built')&&yaml.includes('sha256: '+p.module));
 controle(t+'aucun controleur, reseau, environnement ni dependance embarques',/^\s+controllers: null$/m.test(yaml)&&(yaml.match(/controllers/g)||[]).length===1&&/^dependencies: \[\]$/m.test(yaml)&&/^networks: \[\]$/m.test(yaml)&&/^environments: \[\]$/m.test(yaml));
 controle(t+'argument embarque = argument du manifeste du dossier',yaml.includes('value: '+p.arg)&&fs.readFileSync(path.join(d,'icp.yaml'),'utf8').includes("init_args: '"+p.arg+"'"));
 const embarque=fs.readFileSync(path.join(ext,'canisters',p.module+'.wasm')),dossier=fs.readFileSync(path.join(d,p.wasm));
 controle(t+'module embarque : empreinte',sha(embarque)===p.module,sha(embarque));
 controle(t+'module embarque = module du dossier, octet pour octet',embarque.equals(dossier));
 controle(t+'reference backend/EMPREINTES.json',ref[p.cle]===p.module,String(ref[p.cle]));
 const reconstruit=path.join(racine,p.cle);
 if(fs.existsSync(reconstruit))controle(t+'module embarque = '+p.cle+' (reconstruit par npm run build, ou module de reference garde dans le depot), octet pour octet',embarque.equals(fs.readFileSync(reconstruit)));
 else controle(t+'module reconstruit present',false,p.cle+' manquant : lancer npm run build');
 fs.rmSync(ext,{recursive:true,force:true})}
// Le service installe doit parler le contrat gele du lot 2. Depuis le lot 3a, la source du depot produit un autre module : le paquet des lots 1 et 2
// est compare au module de reference garde dans backend/ref/ (d3dde551…), celui que la compilation produisait a la fusion du lot 2.
controle('contrat gele du lot 2 inchange',ref['contrat/Commerce-lot2.did']==='53bc0ef0bee1f9f571b0b0535ce8925d41184d11bf34f80f66210f101bc4f8e4'&&sha(fs.readFileSync(path.join(racine,'contrat/Commerce-lot2.did')))===ref['contrat/Commerce-lot2.did']);
console.log(echecs?('\n'+echecs+' ECHEC(S)'):'\nLes deux paquets sont conformes aux modules de reference du depot.');process.exitCode=echecs?1:0;
