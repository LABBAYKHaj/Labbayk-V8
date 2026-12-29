import {Principal} from '@icp-sdk/core/principal';
// Exclus à la compilation uniquement. Aucune de ces adresses ne fait partie des cibles.
const exclus = new Set([
  'rcwwx-fqaaa-aaaao-qqqyq-cai',
  'vmg3i-biaaa-aaaac-qhtva-cai',
  '5st7y-syaaa-aaaac-bgoca-cai',
  'pvcun-faaaa-aaaai-ra6kq-cai',
  'ollho-siaaa-aaaah-qvhpa-cai',
  'p4b7r-tiaaa-aaaai-ra6la-cai',
  '2n3wm-byaaa-aaaag-azmpa-cai',
  '4tqdc-wiaaa-aaaae-ahjuq-cai',
  'ieu7j-naaaa-aaaaj-qstdq-cai',
  'hzvcz-kiaaa-aaaab-qhtqq-cai',
  'nbhqu-iaaaa-aaaaa-qh46a-cai',
  '5huov-tqaaa-aaaac-bgobq-cai',
]);
const noms=['REGISTRE','TEMOIN','INTERFACE'].map(s=>'LBK8-ESSAI-'+s);
export function checkConfig(config){
  const ids=noms.map(n=>config[n]);
  if(typeof config.autorisation1C!=='boolean'||Object.keys(config).length!==4) throw Error('Configuration inattendue.');
  if(ids.every(x=>x==='') && !config.autorisation1C) return null;
  if(new Set(ids).size!==3) throw Error('Trois identifiants distincts sont nécessaires.');
  for(const id of ids){
    if(typeof id!=='string'||!id||exclus.has(id)) throw Error('Cible exclue ou manquante.');
    const principal=Principal.fromText(id), bytes=principal.toUint8Array();
    if(principal.toText()!==id||bytes.length!==10||bytes[8]!==1||bytes[9]!==1||bytes.slice(0,6).every(x=>!x))
      throw Error('Identifiant de canister d’essai attendu.');
  }
  if(!config.autorisation1C) return null;
  return {registry:ids[0],origin:'https://'+ids[2]+'.icp.net'};
}
