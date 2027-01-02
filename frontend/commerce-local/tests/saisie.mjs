// Page de test hors ligne. Seuls la session et le démarrage du portail sont simulés.
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const path=f=>fileURLToPath(new URL('../'+f,import.meta.url));
const read=f=>readFileSync(path(f),'utf8').replace(/\r\n/g,'\n');
const session=String.raw`
const s={principal:'fictif',ii:true};
export const enabled=true,session=()=>s,acquire=async()=>s,localId=()=>s.principal;
export function onChange(cb){window.fermer=cb}
window.appels=[];
window.envois=[];
export async function read(method){
  appels.push(method);
  if(method==='myAccount')return {id:1n,keys:[{toText:()=>s.principal}]};
  if(method==='myAdmin')return false;
  if(method==='myMemberships')return [{name:'Agence test',agency:1n,role:{chief:null},
    active:!window.retrait,agencyState:{active:null},permissions:[{readOffers:null},{sell:null}]}];
  throw Error(method);
}
let fin=0;
export async function commerce(_,method,seller,token,input){
  appels.push(method);
  if(method==='hello'){
    // À 55 s le cache renvoie encore la même échéance. À 60 s la réponse tarde.
    const t=Math.floor(performance.now());
    window.debut??=t;
    const renouvellement=fin && t>=fin;
    if(t>=fin)fin=t+60000;
    if(renouvellement){
      await new Promise(resolve=>setTimeout(resolve,window.delai??3500));
      if(window.echec)throw Object.assign(Error(),{code:'network'});
    }
    return {account:[1n],admin:false,browseOpen:true,
      validUntil:BigInt(fin+1)*1000000n,certifiedAt:BigInt(t+1)*1000000n};
  }
  if(method==='sellerSheet'){
    if('provider' in seller)throw Object.assign(Error(),{code:'notFound'});
    return {profile:{seller,name:'Agence test',rubrics:[{ticket:null},{lodging:null}]}};
  }
  if(['publicOffers','sellerOffers','sellerHotels'].includes(method))return {items:[],total:0n,anchor:0n};
  if(method==='verifyReservation')return {status:{reserved:null},travelers:2,sellerName:[],offerTitle:[]};
  if(method==='settings')return [{key:'options.max',value:5n}];
  if(method==='createHotel'||method==='createOffer'){
    envois.push([method,input.name??input.title]);
    return {id:1n};
  }
  throw Error(method);
}`;
const result=await build({entryPoints:[path('entree.js')],bundle:true,format:'iife',target:'es2022',
  write:false,plugins:[{name:'simulation',setup(b){
    b.onLoad({filter:/[/\\]session\.js$/},()=>({contents:session}));
    b.onLoad({filter:/[/\\]src[/\\]app\.js$/},()=>({contents:''}));
  }}]});
const js=result.outputFiles[0].text;
const style=read('../dist/index.html').match(/<style>([\s\S]*?)<\/style>/)[1]+'\n'+
  ['commun.css','offres.css','reservations.css'].map(read).join('\n');
const sha=x=>createHash('sha256').update(x).digest('base64');
const csp="default-src 'none'; connect-src 'none'; script-src 'sha256-"+sha(js)+
  "'; style-src 'sha256-"+sha(style)+"'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";
process.stdout.write(read('portail.html').replace('CSP_LOCALE',()=>csp)
  .replace('STYLE_LOCAL',()=>style).replace('SCRIPT_LOCAL',()=>js));
