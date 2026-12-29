import {build} from 'esbuild';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {checkConfig} from './configuration.mjs';
import {reads,writes} from './src/policy.js';
import {IDL} from '@icp-sdk/core/candid';
import {idlFactory} from './reference/Entreprise.idl.cjs';
const read=path=>readFileSync(path,'utf-8').replace(/\r\n/g,'\n');
const sha=(v,format='hex')=>createHash('sha256').update(v).digest(format);
const data=(file,type)=>'data:'+type+';base64,'+readFileSync('assets/'+file).toString('base64');
// Livraison 45B de contrôle. Aucune préparation réseau depuis ce générateur.
const locked=JSON.parse(read('cibles.json'));
if(locked.autorisation1C!==false || Object.entries(locked).some(([k,v])=>k!=='autorisation1C' && v!==''))throw Error('Cette livraison ne génère que la version verrouillée.');
const dest=checkConfig(locked);
if(dest!==null)throw Error('Verrou requis.');
const src=read('reference/Entreprise.idl.cjs');
if(sha(src)!=='5dfa70e198e5dde9bbc66bfccdb0353fd030365ef52bfcb77cd4fa9725e4a2ac')throw Error('Signature Candid différente de T1-R2.');
// Ne conserver que les méthodes autorisées parmi celles de l’interface de référence.
const all=src.slice(src.indexOf('IDL.Service({')+13,src.lastIndexOf('})')).split(/,(?="[^"]+":IDL\.Func\()/);
const fragments=new Map(all.map(x=>[x.split('"')[1],x]));
const types=new Map(idlFactory({IDL})._fields);
for(const name of [...reads,...writes]){
  if(!fragments.has(name)||types.get(name).annotations.includes('query')!==reads.includes(name))throw Error('Incompatibilité '+name);
}
writeFileSync('src/registry.cjs','// Extrait automatiquement de T1-R2.\nexports.idlFactory=({IDL})=>IDL.Service({\n'+[...reads,...writes].map(n=>fragments.get(n)).join(',\n')+'\n});\n');
const result=await build({entryPoints:['src/app.js'],format:'iife',target:'es2022',platform:'browser',
  bundle:true,charset:'utf8',legalComments:'inline',minify:true,write:false,define:{__DESTINATION__:JSON.stringify(dest)}});
const js=result.outputFiles[0].text;
if(/<\/script/i.test(js))throw Error('Séquence HTML interdite.');
let css=[400,700].map(n=>'@font-face{font-family:DM;src:url('+data('DM'+n+'.woff','font/woff')+');font-display:swap;font-weight:'+n+'}').join('\n')+
  read('src/portail.css')+read('src/accueil.css').replace('VISUEL_ARCHES',data('illustrations.png','image/png'))+read('src/essai.css');
const connect="'none'";
const csp=`default-src 'none'; script-src 'sha256-${sha(js,'base64')}'; style-src 'sha256-${sha(css,'base64')}'; connect-src ${connect}; font-src data:; img-src data:; object-src 'none'; form-action 'none'; base-uri 'none'`;
const html=`<!DOCTYPE html>
<html lang="fr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#065548">
<title>Labbayk · Hajj et Omra</title><link rel="icon" href="data:,">
<style>${css}</style></head><body>
<div id="page"></div><dialog aria-labelledby="panelTitle" id="panel"></dialog>
<div id="toast" role="status" aria-live="polite" hidden></div>
<noscript>Activez JavaScript pour utiliser Labbayk.</noscript>
<script>${js}</script></body></html>\n`;
mkdirSync('dist',{recursive:true});
writeFileSync('dist/index.html',html);
console.log('Version verrouillée. Aucun accès au réseau.',sha(html));
