// Banc séparé de l’interface. Produit en mémoire un HTML d’essai avec transport simulé, jamais écrit sur disque.
'use strict';
const path=require('node:path');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {buildSync}=require('esbuild');
const pkg=path.resolve(__dirname,'..');
const html=readFileSync(path.join(pkg,'dist/index.html'),'utf8');
if(!html.includes("connect-src 'none'"))throw Error('Le banc demande une version verrouillée.');
const ref=path.join(pkg,'inscription');
const settings=[...readFileSync(path.join(ref,'Entreprise.mo'),'utf8').matchAll(/\("([\w.]+)", (\d+), (\d+), (\d+)\)/g)].map(([,key,min,max,value])=>({key,min,max,value}));
if(settings.length!==12)throw Error('Réglages de référence introuvables.');
const code=`import {Actor,HttpAgent} from '@icp-sdk/core/agent';
import {AuthClient} from '@icp-sdk/auth/client';
import {Principal} from '@icp-sdk/core/principal';
const prefs=${JSON.stringify(settings)}.map(x=>({key:x.key,value:BigInt(x.value),min:BigInt(x.min),max:BigInt(x.max)}));
const me=Principal.selfAuthenticating(new Uint8Array(32).fill(41));
const t=globalThis.test41={
  role:'chief',state:'active',owner:false,linked:true,proposal:false,
  offline:false,lose:false,hold:false,deny:false,
  calls:[],writes:[],principal:me.toText(),errors:[]
};
const auth={getPrincipal:()=>me};
AuthClient.prototype.signIn=async()=>auth;
AuthClient.prototype.getPrincipal=()=>me;
AuthClient.prototype.isAuthenticated=()=>true;
AuthClient.prototype.signOut=async()=>{};
HttpAgent.create=async opt=>({identity:opt.identity,invalidateIdentity(){}});
const meId=12n,otherId=34n,agencyId=71n;
const member=globalThis.member41={account:otherId,role:{sales:null},active:true,version:9n,since:12n};
const denied={err:{forbidden:null}};
function fail(reason){t.errors.push(reason);throw Error(reason)}
function reply(value){if(t.lose)throw Error('Accusé perdu');return {ok:value}}
function rights(){return t.deny?[]:[{readProfile:null},...(t.state==='active'?[{manageTeam:null}]:[])]}
function membership(){return {name:'Agence de contrôle',agency:agencyId,active:true,role:{[t.role]:null},
   agencySeq:member.version,agencyState:{[t.state]:null},permissions:rights()}}
Actor.createActor=(idl,{agent})=>{
const user=agent.identity?.getPrincipal();
return new Proxy({}, {get:(_,method)=>async(...args)=>{
  t.calls.push(method);
  if(!['info','settings','publicAgencies'].includes(method)&&user?.toText()!==t.principal)fail('Accès privé sans connexion');
  switch(method){
   case 'info':return {service:'entreprise',schema:1n,contract:3n};
   case 'settings':return prefs;
   case 'publicAgencies':return {items:[],total:0n,changeSeq:member.version};
   case 'myAccount':return t.linked?{ok:{keys:[me],recovery:[],version:1n,id:meId,recoveryReady:true,createdAt:10n}}:{err:{notFound:null}};
   case 'myAdmin':if(t.offline)throw Error('Indisponible');return t.owner;
   case 'myMemberships':return t.linked?[membership()]:[];
   case 'myAccess':return {independent:null};
   case 'myPhone':case 'myNominations':return [];
   case 'members':{
     if(t.offline)throw Error('Indisponible');
     if(!t.linked||t.role!=='chief'||t.deny||args[0]!==agencyId)return denied;
     const q=args[1];
     const items=[{account:meId,role:{chief:null},active:true,version:1n,since:8n},{...member}].filter(x=>x.active||!q.activeOnly);
     return {ok:{items:items.slice(Number(q.offset),Number(q.offset+q.limit)),total:BigInt(items.length),changeSeq:member.version}};
   }
   case 'revokeMember':case 'restrictMember':case 'restoreMember':{
     const [a,id,expected]=args;
     t.writes.push(method);
     if(!t.linked||t.role!=='chief'||t.deny||a!==agencyId||id!==otherId||args.length!==3)fail('Portée de retrait incorrecte');
     if(expected!==member.version)return {err:{stale:null}};
     if(t.state!=='active'&&method!=='restrictMember')fail('Acte interdit sur agence non active');
     if((method==='restoreMember')===member.active)return {err:{conflict:null}};
     if(t.hold)await new Promise(resolve=>{t.release=resolve});
     member.active=method==='restoreMember';member.version++;
     if(t.lose)t.offline=true;
     return reply(member.version);
   }
   case 'acceptAdmin':
     t.writes.push(method);
     if(t.linked||t.owner||args.length)fail('Tentative de transfert hors cadre');
     if(!t.proposal)return {err:{notFound:null}};
     t.owner=true;t.proposal=false;
     return reply(true);
   default:fail('Méthode inattendue '+method);
  }
}});
};
require('./src/app.js');`;
const bundle=buildSync({stdin:{contents:code,resolveDir:pkg},define:{__DESTINATION__:JSON.stringify({origin:'https://droits.invalid',registry:'registre-de-test'})},bundle:true,write:false,target:'es2022',platform:'browser'}).outputFiles[0].text;
const hash=createHash('sha256').update(bundle).digest('base64');
process.stdout.write(html.slice(0,html.indexOf('<script>')).replace(/script-src [^;]+;/,"script-src 'sha256-"+hash+"';")+'<script>'+bundle+'</script></body></html>');
