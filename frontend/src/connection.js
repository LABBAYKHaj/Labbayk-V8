import {HttpAgent,Actor} from '@icp-sdk/core/agent';
import {AuthClient,MemoryCredentialStorage,MemoryStateStorage} from '@icp-sdk/auth/client';
import {idlFactory} from './registry.cjs';
import {checkRequest,checkContract,unpack,error,paired} from './policy.js';

const dest = __DESTINATION__;
const options={host:'https://icp-api.io',shouldFetchRootKey:false,verifyQuerySignatures:true,retryTimes:0};
export const enabled = paired(dest,location) && window.self===window.top && window.isSecureContext;
export const waiting = dest ? 'Utilisez uniquement l’adresse sécurisée de cette interface d’essai.' : 'La connexion reste verrouillée. Les conditions opérateur et l’autorisation de l’étape 1C sont en attente.';
let current=null, version=0, client=null;
const assertTarget=()=>{if(!enabled) throw error('disabled',waiting)};
const stale=()=>error('locked','Session fermée. Reconnectez-vous.');
function checkSession(s){
  if(s!==current||!s) throw stale();
  if(s.ii && (!client?.isAuthenticated()||client.getPrincipal()?.toText()!==s.principal)) throw stale();
  if(s.identity&&s.identity.getPrincipal().toText()!==s.principal)throw stale();
}
export function logout(){
  version++;
  const auth=client;client=null;
  current?.agent.invalidateIdentity();
  current=null;
  if(auth)void auth.signOut().catch(()=>{});
}
async function connect(identity,ii=false){
  assertTarget();
  const id=version;
  if(identity?.getPrincipal().isAnonymous())throw stale();
  const agent=await HttpAgent.create({...options,identity});
  const actor=Actor.createActor(idlFactory,{agent,canisterId:dest.registry});
  checkContract(await actor.info());
  if(id!==version)throw stale();
  current={agent,actor,ii,identity,principal:identity?.getPrincipal().toText()||''};
  checkSession(current);
}
export async function signInII(identifyOnly=false){
  assertTarget(); logout(); const id=version;
  const auth=client=new AuthClient({
    namespace:'labbayk-essai',credentialStorage:new MemoryCredentialStorage(),stateStorage:new MemoryStateStorage(),
    transport:'window',prompt:'login',resumable:false,agentOptions:options,derivationOrigin:dest.origin
  });
  try{
    const identity=await auth.signIn({maxTimeToLive:30n*60n*1_000_000_000n});
    if(id!==version||!identity||identity.getPrincipal().isAnonymous())throw stale();
    if(identifyOnly){
      const principal=identity.getPrincipal().toText();
      logout();
      return principal;
    }
    await connect(identity,true);
  }catch(e){if(id===version)logout();throw error('ii','Connexion Internet Identity interrompue. Vérifiez la fenêtre de connexion puis réessayez.')}
}
export async function connectDevice(identity){assertTarget();logout();if(!identity)throw stale();await connect(identity)}
export const session=()=>{if(!current?.principal)return null;checkSession(current);return {principal:current.principal,ii:current.ii}};
async function call(write,method,...args){
  assertTarget();
  if(!current){
    checkRequest(method,args,write,'',false);
    await connect();
  }
  const s=current;checkSession(s);
  checkRequest(method,args,write,s.principal,s.ii);
  let result;
  try{result=await s.actor[method](...args)}
  catch{
    checkSession(s);
    throw error(write?'unknown':'network',write?'Confirmation non reçue. Actualisez votre espace pour vérifier le résultat avant de renouveler l’opération.':'Le registre ne répond pas. Vérifiez votre connexion.');
  }
  checkSession(s);
  return unpack(result);
}
export const read=(method,...args)=>call(false,method,...args);
export const write=(method,...args)=>call(true,method,...args);
