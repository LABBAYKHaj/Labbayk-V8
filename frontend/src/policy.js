export const publicMethods = Object.freeze(['info','settings','publicAgencies','publicAgency']);
export const reads = Object.freeze([...publicMethods, 'myAccount','myMemberships','myPhone','myAdmin','myAccess','members','sponsored','myNominations']);
export const writes = Object.freeze(['register','declarePhone','redeem','inviteMember','issueRelink','issueDeviceCode','setRecovery','confirmPhone','setSetting','acceptChief','declineChief','revokeMember','restrictMember','restoreMember','acceptAdmin']);
export const error = (code,message)=>Object.assign(new Error(message),{code});
export const testNumber = n=>/^(?:\+2360{5}\d{3}|\+2370{6}\d{3})$/.test(n);
export const paired = (config,loc)=>!!config && loc.origin===config.origin && loc.protocol==='https:';
export function checkContract(info){
  if(info?.service!=='entreprise'||info.contract!==3n||info.schema!==1n)
    throw error('contract','Le registre ne correspond pas à T1-R2. Accès interrompu.');
}
const messages={
  invalid:'Vérifiez les renseignements saisis.', forbidden:'Votre accès ne permet pas cette opération.',
  alreadyLinked:'Cette identité est déjà rattachée à un compte.', conflict:'Ce choix est déjà utilisé ou incompatible avec le compte.',
  notFound:'Accès introuvable, expiré ou déjà utilisé.', expired:'Ce délai est dépassé.',
  limit:'Limite atteinte. Réessayez plus tard.', notOperational:'Cette agence est indisponible.',
  policyRequired:'L’agence doit d’abord accepter les conditions en vigueur.',
  recoveryRequired:'Activez d’abord un moyen de récupération indépendant.',
  suspended:'Cet accès est suspendu.', stale:'Les droits ou les données ont changé. Actualisez la page.',
  unauthenticated:'Votre session a expiré. Reconnectez-vous.', unavailable:'Service temporairement indisponible.'
};
export function unpack(value){
  if(value&&typeof value==='object'){
    if(Object.hasOwn(value,'err')){
      const key=Object.keys(value.err)[0]; throw error(key,messages[key]||'Action refusée par le registre.');
    }
    if(Object.hasOwn(value,'ok'))return value.ok;
  }
  return value;
}
export function checkRequest(method,args,write,principal,ii) {
  if(!(write?writes:reads).includes(method))throw error('forbidden',messages.forbidden);
  if((!principal||principal==='2vxsx-fae')&&!publicMethods.includes(method))throw error('unauthenticated',messages.unauthenticated);
  if(ii!==true&&['register','inviteMember','issueRelink','confirmPhone','setSetting','acceptChief','declineChief','revokeMember','restrictMember','restoreMember','acceptAdmin','sponsored','members'].includes(method))throw error('forbidden',messages.forbidden);
  if(method==='declarePhone'&&!testNumber(args[0])||method==='confirmPhone'&&!testNumber(args[2]))
    throw error('invalid','Seuls les numéros fictifs d’essai sont admis.');
  if(method==='setSetting'&&args[0]==='phone.autoVerify')throw error('forbidden','Les envois sont désactivés pendant l’essai.');
}
