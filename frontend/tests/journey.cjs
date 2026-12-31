const {buildSync}=require('esbuild');
const {readFileSync}=require('node:fs');
const html=readFileSync(__dirname+'/../dist/index.html','utf8');
const settings=[...readFileSync(__dirname+'/../inscription/Entreprise.mo','utf8').matchAll(/\("([\w.]+)", (\d+), (\d+), (\d+)\)/g)].map(([,key,min,max,value])=>({key,min,max,value}));
if(settings.length!==13)throw Error('settings');
const code=`import {Actor,HttpAgent} from '@icp-sdk/core/agent';
import {AuthClient} from '@icp-sdk/auth/client';
import {Principal} from '@icp-sdk/core/principal';
const prefs=${JSON.stringify(settings)}.map(x=>({key:x.key,value:BigInt(x.value),min:BigInt(x.min),max:BigInt(x.max)}));
// Scénario historique sur doubles, indépendant de l'ordre de l'essai réel.
if(prefs.find(x=>x.key==='signup.free').value!==0n)throw Error('Le registre devrait démarrer fermé');
if(${process.argv.includes('--ancien-parcours')})prefs.find(x=>x.key==='signup.free').value=1n;
globalThis.events=[];
const principal=Principal.selfAuthenticating(new Uint8Array(32).fill(4));
const auth={getPrincipal:()=>principal};
AuthClient.prototype.signIn=async function(){events.push('II');return auth};
AuthClient.prototype.getPrincipal=()=>principal;
AuthClient.prototype.signOut=async()=>{};
AuthClient.prototype.isAuthenticated=()=>true;
HttpAgent.create=async opt=>({identity:opt.identity,invalidateIdentity(){}});
Actor.createActor=(idl,{agent})=>{
const user=agent.identity?.getPrincipal();
const admin=user?.toText()===principal.toText();
const key=user?.toText(),from=()=>localStorage.getItem(key);
return new Proxy({}, {get:(_,m)=>async(...args)=>{
  events.push(m);
  switch(m){
  case 'info':return {schema:1n,contract:3n,service:'entreprise'};
  case 'settings':return prefs;
  case 'publicAgencies':return {items:[],total:0n};
  case 'myAccount':return from()?{ok:{keys:[user],recovery:[],version:1n,id:12n,recoveryReady:false}}:{err:{notFound:null}};
  case 'myAdmin':return admin;
  case 'myAccess':return {open:null};
  case 'myPhone':return from()?[{level:{declared:null},phone:from()}]:[];
  case 'myMemberships':
  case 'myNominations':return [];
  case 'declarePhone':localStorage.setItem(key,args[0]);return {ok:12n};
  case 'setSetting':if(!admin)throw Error();prefs.find(x=>x.key===args[0]).value=args[1];return {ok:args[1]};
  case 'issueDeviceCode':return {ok:{code:'ABCDEFGH',expiresAt:BigInt(Date.now()+7200000)*1000000n}};
  case 'redeem':return {err:{notFound:null}};
  default: throw Error('method '+m);
  }
}});
};
require('./src/app.js');`;
const bundle=buildSync({stdin:{contents:code,resolveDir:require('node:path').resolve(__dirname,'..')},define:{__DESTINATION__:JSON.stringify({origin:'https://essai.invalid',registry:'exemple'})},bundle:true,write:false,target:'es2022',platform:'browser'}).outputFiles[0].text;
const h=html.slice(0,html.indexOf('<script>')).replace(/script-src [^;]+;/,"script-src 'sha256-"+require('node:crypto').createHash('sha256').update(bundle).digest('base64')+"';")+'<script>'+bundle+'</script></body></html>';
process.stdout.write(h);
