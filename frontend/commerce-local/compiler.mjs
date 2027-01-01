import {build} from 'esbuild';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {targets} from './cibles.mjs';
const here=fileURLToPath(new URL('.',import.meta.url));
const path=p=>resolve(here,p);
const sha=(b,encoding='hex')=>createHash('sha256').update(b).digest(encoding);
const read=p=>readFileSync(path(p),'utf8').replace(/\r\n/g,'\n');
export function verify(){
  for(const [file,hash] of [
    ['../dist/index.html','3b31ef089a5ce37802e4e244fdeafca8a622bb216e58dead95768349b38540f8'],
    ['../../contrat/Commerce-lot2.did','53bc0ef0bee1f9f571b0b0535ce8925d41184d11bf34f80f66210f101bc4f8e4'],
    ['../../backend/Commerce/build/Commerce.did','53bc0ef0bee1f9f571b0b0535ce8925d41184d11bf34f80f66210f101bc4f8e4'],
    ['../../backend/Commerce/build/Commerce.idl.cjs','0a21dfac1c2f9656dc49ecb41033f6e0721ce61864d51ef82e4b2f3a309a70ba'],
    ['../../backend/essai-1c/Entreprise/build/Entreprise.idl.cjs','543b06beac22e05a39e0e9fca8ee2886f4d8d50215c68f8fa50f6393db8899fb'],
    ['../../backend/Commerce/build/Commerce.wasm','d3dde551978fcf6b6f34caadc4d5a361e70cee3ce80d48766b4d236371ab40d1'],
    ['../../backend/essai-1c/Entreprise/build/Entreprise.wasm','0f924a146cd24167e4e08fb7162df06ac04a49d6645d52988aa8232027773ee3']
  ])if(sha(readFileSync(path(file)))!==hash)throw Error('Référence différente pour '+file);
}
export async function compile(config,{offline=false}={}){
  verify();
  const checked=targets(new URL(config.gateway).port,config.registry,config.commerce,new URL(config.origin).port);
  if(checked.gateway!==config.gateway||checked.origin!==config.origin)throw Error('Cibles hors banc.');
  const plugins=[{name:'portail-local',setup(b){
    b.onResolve({filter:/^\.\/connection\.js$/},()=>({path:path('session.js')}));
    b.onLoad({filter:/[/\\]src[/\\].*\.js$/},({path:file})=>({
      contents:read(file).replaceAll('Internet Identity','Identité locale éphémère').replaceAll('Sur le réseau d’essai','Sur le banc local'),
      loader:'js'
    }));
    if(offline)b.onResolve({filter:/^\.\/transport\.js$/},()=>({path:path('tests/transport.js')}));
  }}];
  const result=await build({entryPoints:[path('entree.js')],bundle:true,format:'iife',target:'es2022',
    platform:'browser',minify:true,charset:'utf8',write:false,plugins,legalComments:'inline',
    define:{__BANC_LOCAL__:JSON.stringify(checked)}});
  const js=result.outputFiles[0].text;
  const portal=read('../dist/index.html');
  const style=portal.match(/<style>([\s\S]*?)<\/style>/)[1]+'\n'+
    ['commun.css','offres.css','reservations.css'].filter(p=>existsSync(path(p))).map(read).join('\n');
  if(/<\/script/i.test(js)||/<\/style/i.test(style))throw Error('Séquence non autorisée.');
  const csp="default-src 'none'; connect-src "+(offline?"'none'":checked.gateway)+
    "; script-src 'sha256-"+sha(js,'base64')+"'; style-src 'sha256-"+sha(style,'base64')+
    "'; img-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'; object-src 'none'";
  const shell=read('portail.html');
  return shell.replace('CSP_LOCALE',()=>csp).replace('STYLE_LOCAL',()=>style).replace('SCRIPT_LOCAL',()=>js);
}
