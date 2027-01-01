import {Principal} from '@icp-sdk/core/principal';

// L’adresse de la passerelle ne provient jamais de l’URL ni du stockage du navigateur.
export function targets(port,registry,commerce,uiPort='4381'){
  const local=p=>{
    if(!/^[1-9]\d{3,4}$/.test(String(p)) || +p<1024 || +p>65535)
      throw Error('Port local attendu (1024 à 65535).');
    return 'http://127.0.0.1:'+p;
  };
  const gateway=local(port),origin=local(uiPort);
  for(const id of [registry,commerce]){
    const p=Principal.fromText(id);
    if(p.toText()!==id || p.toUint8Array().at(-1)!==1)
      throw Error('Identifiant de canister attendu.');
  }
  if(registry===commerce || origin===gateway)throw Error('Cibles distinctes requises.');
  return Object.freeze({origin,gateway,registry,commerce});
}
