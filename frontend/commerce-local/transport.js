import {HttpAgent,Actor} from '@icp-sdk/core/agent';
import {idlFactory as r4} from '../src/registry.cjs';
import {idlFactory as commerce} from '../../backend/Commerce/build/Commerce.idl.cjs';

export async function actors(config,identity){
  const {gateway,origin}=config;
  if(!/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(gateway) || location.origin!==origin)
    throw Error('Passerelle locale requise.');
  // Cette clé racine appartient uniquement à la passerelle de test locale.
  const agent=await HttpAgent.create({
    identity,host:gateway,shouldFetchRootKey:true,verifyQuerySignatures:true,retryTimes:0,
    fetch:(input,init)=>{
      const dest=new URL(input instanceof Request?input.url:input);
      if(dest.origin!==gateway || !dest.pathname.startsWith('/api/'))throw Error('Destination refusée.');
      return fetch(input,{...init,redirect:'error',credentials:'omit',cache:'no-store'});
    }
  });
  return {
    registry:Actor.createActor(r4,{agent,canisterId:config.registry}),
    commerce:Actor.createActor(commerce,{agent,canisterId:config.commerce}),
    close:()=>agent.invalidateIdentity()
  };
}
