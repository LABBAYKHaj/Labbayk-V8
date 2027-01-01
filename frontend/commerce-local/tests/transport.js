// Double du seul transport pour Chromium hors ligne. Les deux modules sont exécutés par banc.cjs.
import {IDL} from '@icp-sdk/core/candid';
import {Principal} from '@icp-sdk/core/principal';
import {idlFactory as registry} from '../../src/registry.cjs';
import {idlFactory as commerce} from '../../../backend/Commerce/build/Commerce.idl.cjs';
function encode(k,v){
  const x=this[k];
  if(typeof x==='bigint')return {$n:String(x)};
  if(x instanceof Uint8Array){
    let binary='';
    for(let i=0;i<x.length;i+=8192)binary+=String.fromCharCode(...x.subarray(i,i+8192));
    return {$bytes:btoa(binary)};
  }
  if(Principal.isPrincipal(x))return {$p:x.toText()};
  return v;
}
function decode(k,x){
  if(typeof x?.$n==='string')return BigInt(x.$n);
  if(typeof x?.$p==='string')return Principal.fromText(x.$p);
  if(typeof x?.$bytes==='string')return Uint8Array.from(atob(x.$bytes),c=>c.charCodeAt(0));
  return x;
}
export async function actors(config,identity){
  const principal=(identity?.getPrincipal()??Principal.anonymous()).toText();
  let valid=true;
  function bind(service,factory){
    return Object.fromEntries(factory({IDL})._fields.map(([method,fn])=>[method,async(...args)=>{
      if(!valid)throw Error('Session fermée');
      const request={service,method,principal,args:IDL.decode(fn.argTypes,IDL.encode(fn.argTypes,args))};
      const answer=JSON.parse(await window.localCall19(JSON.stringify(request,encode)),decode);
      if(answer.error)throw Error(answer.error);
      const result=IDL.decode(fn.retTypes,IDL.encode(fn.retTypes,[answer.ok]))[0];
      // Le banc V8 simule l'heure du service hors du contrat Candid.
      if(service==='commerce' && method==='hello' && result?.ok)
        return {ok:{...result.ok,certifiedAt:answer.serviceTime}};
      return result;
    }]));
  }
  return {registry:bind('registry',registry),commerce:bind('commerce',commerce),close(){valid=false}};
}
