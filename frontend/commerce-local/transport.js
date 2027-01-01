import {HttpAgent,Actor,lookupResultToBuffer} from '@icp-sdk/core/agent';
import {lebDecode,PipeArrayBuffer} from '@icp-sdk/core/candid';
import {idlFactory as r4} from '../src/registry.cjs';
import {idlFactory as commerce} from '../../backend/Commerce/build/Commerce.idl.cjs';

// Seul hello a besoin du certificat déjà vérifié par le SDK pour cet appel.
// Garder l'heure en nanosecondes. Aucun appel d'heure ni changement de Candid.
export function commerceActor(agent,canisterId){
  const options={agent,canisterId};
  const api=Actor.createActor(commerce,options);
  const timed=Actor.createActorWithExtendedDetails(commerce,options,{certificate:true});
  api.hello=async()=>{
    const {result,certificate}=await timed.hello();
    if(!result?.ok)return result;
    const time=lookupResultToBuffer(certificate.lookup_path(['time']));
    if(!time?.length)throw Error('Heure certifiée indisponible.');
    return {ok:{...result.ok,certifiedAt:lebDecode(new PipeArrayBuffer(time))}};
  };
  return api;
}

export async function actors(config,identity){
  const {gateway,origin}=config;
  if(!/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(gateway) || location.origin!==origin)
    throw Error('Passerelle locale requise.');
  // Cette clé racine appartient uniquement à la passerelle de test locale.
  const agent=await HttpAgent.create({
    identity,host:gateway,shouldFetchRootKey:true,verifyQuerySignatures:true,retryTimes:0,
    // Marge pour l’horloge du téléphone et l’arrondi du SDK à la minute.
    // Cette échéance de transport ne modifie pas les droits issus de hello.
    ingressExpiryInMinutes:3,
    fetch:(input,init)=>{
      const dest=new URL(input instanceof Request?input.url:input);
      if(dest.origin!==gateway || !dest.pathname.startsWith('/api/'))throw Error('Destination refusée.');
      return fetch(input,{...init,redirect:'error',credentials:'omit',cache:'no-store'});
    }
  });
  return {
    registry:Actor.createActor(r4,{agent,canisterId:config.registry}),
    commerce:commerceActor(agent,config.commerce),
    close:()=>agent.invalidateIdentity()
  };
}
