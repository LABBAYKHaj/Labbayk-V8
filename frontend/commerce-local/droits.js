import {error} from '../src/policy.js';
export const publicCalls=new Set(['hello','settings','sellerProfile','publicOffers','publicOffer','publicHotel','hotelPhoto','verifyReservation']);
export const adminCalls=new Set(['adminOffers','blockOffer','unblockOffer','setProvider','providers','setHajjApproved','status','setSetting','claims','claimReservation']);
export const mutations=new Set(['addHotelPhoto','blockOffer','cancelReservation','createHotel','createOffer','declarePaid','markSold','openClaim','publishOffer','removeHotelPhoto','removeProof','reserve','resumeOffer','setHajjApproved','setHotelActive','setPaymentInfo','setPlaces','setProof','setProvider','setSetting','suspendOffer','unblockOffer','updateHotel','updateOffer']);
export const methods=new Set([...publicCalls,...adminCalls,...mutations,'myReservation','myReservations','proof','sellerHotelPhoto','sellerHotels','sellerOffers','sellerOffersBrief','sellerReservations','sellerSheet']);
export function allowed(seller,permission,memberships,provider){
  if(!seller)return false;
  if('provider' in seller)return provider?.account===seller.provider &&
    (provider.active || ['safety','safetyRead'].includes(permission));
  const m=memberships.find(v=>v.agency===seller.agency);
  return !!(m?.active && m.permissions.some(v=>Object.hasOwn(v,permission))
    && ('active' in m.agencyState || ('suspended' in m.agencyState && ['safety','safetyRead'].includes(permission))));
}
const messages={
  invalid:'Vérifiez les valeurs saisies.', conflict:'Cette demande entre en conflit avec une opération existante.',
  browseClosed:'La visite libre est fermée. Ouvrez votre espace.',
  forbidden:'Vos droits ne permettent pas cette opération.', full:'Places insuffisantes pour ces voyageurs.',
  hajjNotApproved:'L’agence doit être agréée pour le Hajj.', limit:'La limite autorisée est atteinte.',
  notFound:'Élément introuvable.', notOperational:'Cette agence est indisponible.',
  registry:'Droits invérifiables auprès du registre.', stale:'Les données ont changé. Relisez la fiche avant de continuer.',
  expired:'Vérification expirée. Actualisez votre accès.',
  suspended:'Cet accès est suspendu.', unauthenticated:'Ouvrez votre espace pour continuer.',
  unavailable:'Service momentanément indisponible. Actualisez les données.',
  unknown:'Confirmation non reçue. Vérifiez le résultat dans la liste avant de recommencer.',
  locked:'La session a changé. Rouvrez votre espace.', network:'La passerelle locale ne répond pas.'
};
export const failure=code=>error(code,messages[code]||'Opération refusée.');
export function unpackCommerce(method,value){
  if(method==='settings' && Array.isArray(value))return value;
  if(value && Object.hasOwn(value,'err')){
    // Le texte libre du service ne doit jamais être affiché tel quel.
    const keys=Object.keys(value.err);
    if((method==='publishOffer'||method==='resumeOffer')&&keys.length===1&&
       keys[0]==='invalid'&&value.err.invalid==='policyRequired')
      throw error('policyRequired','Le chef de l’agence doit accepter les conditions en vigueur avant la publication. Si aucune version n’est disponible, le propriétaire doit d’abord en publier une.');
    throw failure(keys[0]);
  }
  if(!value || !Object.hasOwn(value,'ok'))throw failure('unavailable');
  return value.ok;
}
export function lifetime(info,account,admin,start,now=performance.now(),previous){
  if(!Array.isArray(info?.account) || (info.account[0]??null)!==account || info.admin!==admin ||
    typeof info.validUntil!=='bigint')throw failure('locked');
  if(typeof info.certifiedAt!=='bigint'||info.certifiedAt<=0n||
     !Number.isFinite(start)||!Number.isFinite(now)||now<start)throw failure('registry');
  // Les deux dates viennent du service. Déduire aussi le trajet et les lectures
  // du registre en partant du début de hello sur l'horloge monotone locale.
  const left=Number((info.validUntil-info.certifiedAt)/1000000n);
  let expiry=start+Math.min(60000,left);
  if(previous){
    if(info.validUntil<previous.validUntil)throw failure('expired');
    if(info.validUntil===previous.validUntil)expiry=Math.min(expiry,previous.until);
  }
  if(expiry<=now)throw failure('expired');
  return expiry;
}
export function rightsSignature(account,admin,browseOpen,members,provider){
  // Comme recognized dans Commerce, seul le visiteur dépend de la visite libre.
  const visitor=account===null && !admin;
  return JSON.stringify([account,admin,visitor?browseOpen:null,members,provider],(_,x)=>typeof x==='bigint'?x.toString():x);
}
