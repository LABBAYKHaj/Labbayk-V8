// Ce module remplace connection.js uniquement dans le paquet local.
// Un agent commun, deux acteurs, un seul cycle de vie de session.
import {Ed25519KeyIdentity} from '@icp-sdk/core/identity';
import {checkRequest,checkContract,unpack} from '../src/policy.js';
import {actors} from './transport.js';
import {failure,mutations,methods,publicCalls,unpackCommerce} from './droits.js';
const config=__BANC_LOCAL__;
export const enabled=self===top && isSecureContext && location.origin===config.origin;
export const waiting='Ouvrez le banc depuis la boucle locale.';
let current, generation=0, ephemeral, opening;
const listeners=new Set();
export function onChange(f){listeners.add(f)}
export function localId(){
  if(!enabled)throw failure('locked');
  ephemeral??=Ed25519KeyIdentity.generate();
  return ephemeral.getPrincipal().toText();
}
export function logout(){
  generation++;
  const old=current;
  current=opening=ephemeral=null;
  old?.close();
  for(const notify of listeners)notify();
}
function guard(s){
  if(!enabled || !s || s!==current || (s.identity && s.identity.getPrincipal().toText()!==s.principal))
    throw failure('locked');
}
async function connect(identity,ii=false){
  if(!enabled||identity?.getPrincipal().isAnonymous())throw failure('locked');
  const g=generation;
  let a;
  try{
    a=await actors(config,identity);
    if(generation!==g)throw failure('locked');
    checkContract(await a.registry.info());
    if(generation!==g)throw failure('locked');
    current={...a,identity,principal:identity?.getPrincipal().toText()||'',ii};
    return current;
  }catch(e){
    a?.close();
    if(e?.code==='contract'||e?.code==='locked')throw e;
    throw failure('network');
  }
}
// Le portail de test désigne ainsi la voie d’inscription sans coffre.
// Le signataire est éphémère. Il n’y a aucun appel à Internet Identity.
export async function signInII(identifyOnly=false){
  const id=localId();
  if(identifyOnly)return id;
  const identity=ephemeral;
  logout();
  await enter(identity,true);
}
export async function connectDevice(identity){
  logout();
  if(!identity)throw failure('locked');
  await enter(identity);
}
export function session(){
  if(!current?.principal)return null;
  guard(current);
  return {principal:current.principal,ii:current.ii};
}
async function enter(identity,ii=false){
  const promise=opening=connect(identity,ii);
  try{
    const s=await promise;
    guard(s);
    return s;
  }finally{if(opening===promise)opening=null}
}
export async function acquire(){
  const s=current??await (opening??enter());
  guard(s);
  return s;
}
async function invoke(s,service,method,args,write){
  guard(s);
  let raw;
  try{raw=await s[service][method](...args)}
  catch{guard(s);throw failure(write?'unknown':'network')}
  guard(s);
  return service==='registry'?unpack(raw):unpackCommerce(method,raw);
}
async function registry(write,method,args){
  const s=await acquire();
  checkRequest(method,args,write,s.principal,s.ii);
  return invoke(s,'registry',method,args,write);
}
export const read=(method,...args)=>registry(false,method,args);
export const write=(method,...args)=>registry(true,method,args);
export function commerce(s,method,...args){
  guard(s);
  if(!methods.has(method))throw failure('forbidden');
  if(!s.principal && !publicCalls.has(method))throw failure('unauthenticated');
  return invoke(s,'commerce',method,args,mutations.has(method));
}
