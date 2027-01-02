// Préparation hors ligne du ticket 19. Aucune cible fournie par l'appelant.
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {hash, packageD4} from '../d4/build.mjs';
import readLot2 from '../commerce-local/lot2.cjs';

const file = name => fileURLToPath(new URL(name,import.meta.url));
const read = name => readFileSync(file(name),'utf8').replaceAll('\r\n','\n');
const commerce = 'hbujo-4iaaa-aaaau-ahnjq-cai';
const registry = 'ewgf4-nqaaa-aaaau-ahnba-cai';
const origin = 'https://4prlh-naaaa-aaaag-azmzq-cai.icp.net';
const headers = '/.well-known/ic-architecture\n  Content-Type: application/json\n/\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n/version.png\n  Cache-Control: no-cache\n';

export function architecture(original) {
  if(hash(original)!=='f052bb3f98890f6cd09757c916dd27298e8339ebed2090ecfef8541005aec0b8')
    throw Error('Architecture initiale inattendue');
  const doc=JSON.parse(original);
  doc.canisters.push({id:commerce,name:'commerce',role:'Commerce d’essai LABBAYK V8, offres et réservations des lots 1 et 2'});
  return Buffer.from(JSON.stringify(doc,null,2)+'\n');
}

function once(source,before,after){
  if(source.split(before).length!==2)throw Error('Gabarit inattendu '+before.slice(0,25));
  return source.replace(before,()=>after);
}

// Adaptation en mémoire. Le portail verrouillé et le banc local restent inchangés.
export function sources(){
  const session=file('../src/connection.js');
  let connection=read('../src/connection.js');
  connection=once(connection,'  current=null;\n  if(auth)', '  current=null;\n  for(const fn of changes)fn();\n  if(auth)');
  connection=once(connection,'retryTimes:0','retryTimes:0,ingressExpiryInMinutes:3');
  connection=once(connection,'if(id!==version)throw stale();\n  current=',
    'if(id!==version||current){agent.invalidateIdentity();throw stale()}\n  current=');
  connection=once(connection,'async function connect(identity,ii=false){','async function openAgent(identity,ii){');
  connection+='\n'+read('liaison.txt');
  let entry=once(read('../commerce-local/entree.js'),'localId,onChange','onChange');
  entry=once(entry,"  $('public19').textContent=localId();\n",'');
  entry=once(entry,'Banc de test local uniquement.','Utilisez l’adresse sécurisée de l’interface d’essai.');
  const rights=once(read('../commerce-local/droits.js'),'La passerelle locale ne répond pas.',
    'Le service Commerce ne répond pas.');
  const shell=once(once(read('../commerce-local/portail.html'),'Commerce local','Commerce en essai'),
    '<p>En simulation locale, la marge prévue est de 120 secondes d’avance. Elle ne prolonge pas vos droits d’accès.</p>',
    '<p>Les réglages de l’heure ne prolongent pas vos droits d’accès.</p>')
    .replaceAll('Essai local','Essai').replace('Banc local','Essai')
    .replace(/Une identité de test est créée[\s\S]*?<\/details>/,
      'Utilisez seulement votre compte d’essai. Aucun paiement réel.</p>');
  if(shell.includes('public19')||entry.includes('localId'))throw Error('Entrée locale encore présente');
  return {session,connection,entry,shell,rights};
}

export async function site(){
  const {build}=await import('esbuild');
  readLot2();
  const portal=read('../dist/index.html');
  if(hash(portal)!=='3b31ef089a5ce37802e4e244fdeafca8a622bb216e58dead95768349b38540f8' ||
     hash(read('../reference/Entreprise.idl.cjs'))!=='543b06beac22e05a39e0e9fca8ee2886f4d8d50215c68f8fa50f6393db8899fb')
    throw Error('Référence R4 différente');
  const {session,connection,entry,shell,rights}=sources();
  const local=file('../commerce-local/entree.js');
  const plugin={name:'essai19',setup(b){
    b.onResolve({filter:/^\.\/session\.js$/},args=>{
      if(args.importer!==local)throw Error('Session inattendue');
      return {path:session};
    });
    b.onLoad({filter:/[\\/]connection\.js$/},args=>args.path===session?{contents:connection,loader:'js'}:undefined);
    b.onLoad({filter:/[\\/]droits\.js$/},args=>args.path===file('../commerce-local/droits.js')?{contents:rights,loader:'js'}:undefined);
    b.onLoad({filter:/[\\/]entree\.js$/},args=>args.path===local?{contents:entry,loader:'js'}:undefined);
  }};
  const built=await build({entryPoints:[local],format:'iife',target:'es2022',platform:'browser',
    bundle:true,write:false,charset:'utf8',legalComments:'inline',minify:true,plugins:[plugin],
    define:{__DESTINATION__:JSON.stringify({origin,registry,commerce})}});
  const js=built.outputFiles[0].text;
  const style=portal.match(/<style>([\s\S]*?)<\/style>/)[1]+'\n'+
    ['commun.css','offres.css','reservations.css'].map(n=>read('../commerce-local/'+n)).join('\n');
  if(/<\/script|__BANC_LOCAL__|Passerelle locale requise|Identité locale éphémère/i.test(js) ||
    /<\/style/i.test(style)||![origin,registry,commerce].every(id=>js.includes(id)))throw Error('Assemblage refusé');
  const digest=s=>Buffer.from(hash(s),'hex').toString('base64');
  const csp="default-src 'none'; connect-src https://icp-api.io; script-src 'sha256-"+digest(js)+
    "'; style-src 'sha256-"+digest(style)+"'; img-src data:; font-src data:; object-src 'none'; form-action 'none'; base-uri 'none'";
  const html=once(once(once(shell,'CSP_LOCALE',csp),'STYLE_LOCAL',style),'SCRIPT_LOCAL',js);
  const files=packageD4(html).map(({name,data})=>[name,data]);
  const arch=architecture(read('../hebergement/site/.well-known/ic-architecture'));
  return [...files,['.well-known/ic-architecture',arch],['_headers',Buffer.from(headers)]];
}
export const inventory=files=>files.map(([name,data])=>hash(data)+'  '+data.length+'  '+name+'\n').join('');
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==3)throw Error('Indiquer un dossier de sortie neuf');
  const files=await site(), out=resolve(process.argv[2]);
  mkdirSync(out);
  mkdirSync(resolve(out,'site/.well-known'),{recursive:true});
  for(const [name,data] of files)writeFileSync(resolve(out,'site',name),data,{flag:'wx'});
  writeFileSync(resolve(out,'EMPREINTES-SITE.txt'),inventory(files),{flag:'wx'});
  console.log(inventory(files),hash(inventory(files)));
}
