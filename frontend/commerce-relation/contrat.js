// L’acteur injecté utilise les arguments positionnels et options [] / [valeur] du contrat 3b.
const lectures = {
  public: ['publicReviews','offerRating','sellerRating','hajjApproval'],
  pilgrim: ['settings','myReview','claimRight','myClosedClaims','caseNotices','myReservation'],
  commercial: ['sellerClosedClaims'],
  seller: ['settings','sellerReviews','sellerClosedClaims','mySellerCases'],
  admin: ['careStatus','reviewReports','claims','claimReservation','claimLedger',
          'closedClaims','sellerCases','sellerHajjApproval']
};
const ecritures = {
  public: [],
  commercial: [],
  pilgrim: ['postReview','reportReview','openClaim'],
  seller: ['replyReview','reportReview','openSellerCase'],
  admin: ['reportReview','setReviewHidden','closeClaim','closeSellerCase',
          'setHajjApproval','setHajjApproved']
};
const erreurs = {
  browseClosed:'La visite libre est fermée. Ouvrez votre espace.',
  closed:'Ce dossier est clos.', conflict:'Cette action a déjà été enregistrée ou le dossier a changé.',
  forbidden:'Action non autorisée.', hajjNotApproved:'Agrément Hajj requis.',
  invalid:'Vérifiez les informations saisies.', limit:'La limite est atteinte.',
  noClaim:'Aucune réclamation ouverte.', notFound:'Élément introuvable.',
  notOperational:'Agence indisponible.', notSold:'La vente reste à confirmer.',
  registry:'Les droits ne peuvent pas être vérifiés.', stale:'La fiche a changé. Relisez-la.',
  suspended:'Cet accès est suspendu.', tooLate:'Le délai est écoulé.',
  unauthenticated:'Ouvrez votre espace.', unavailable:'Le service est indisponible.'
};
const champs = {
  displayName:'le prénom', comment:'le commentaire', rating:'la note', text:'le texte',
  reason:'le motif', conclusion:'la conclusion', country:'le pays', authority:'l’autorité',
  number:'le numéro', season:'la saison hégirienne', validUntil:'l’échéance'
};
export function borne(value,max,label) {
  if ([...value].length > max)
    throw Error('Vérifiez ' + label + ' (' + (max === 1000 ? '1 000' : max) + ' signes maximum).');
  return value;
}
export function transport(actor,role,current) {
  const ensure=()=>{if(!current())throw Error('Session terminée.')};
  return async (write,method,...args)=>{
    ensure();
    const allow=write?ecritures[role]:[...lectures.public,...lectures[role]];
    if(!allow.includes(method)||typeof actor[method]!=='function'||
       (method==='setHajjApproved'&&args[2]!==false))throw Error('Opération non autorisée.');
    let result;
    try{
      result=await actor[method](...args);
      // settings est une requête Candid (vec Setting), sans enveloppe ok/err.
      if(method==='settings'){
        if(!Array.isArray(result))throw Error();
      }else if(!result || Object.hasOwn(result,'ok')===Object.hasOwn(result,'err'))throw Error();
    }catch{
      throw Object.assign(Error(write?'Réponse incertaine. Relisez le dossier avant toute nouvelle saisie.':
        'Résultat indisponible. Relisez votre espace.'),{reset:true,uncertain:write});
    }
    ensure();
    if(method==='settings')return result;
    if(Object.hasOwn(result,'ok'))return result.ok;
    const code=Object.keys(result.err??{})[0];
    const field=result.err?.invalid;
    const message=code==='invalid' && typeof field==='string' && Object.hasOwn(champs,field)
      ? 'Vérifiez '+champs[field]+'.' : Object.hasOwn(erreurs,code)?erreurs[code]:'Action indisponible.';
    throw Object.assign(Error(message),{code,reset:['unauthenticated','suspended','registry','stale','noClaim','forbidden','closed'].includes(code)});
  };
}
export const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
export const date=ns=>new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Bangui',dateStyle:'medium',timeStyle:'short'}).format(new Date(Number(ns/1000000n)));
export const money=n=>new Intl.NumberFormat('fr-FR').format(n)+' FCFA';

export async function page(ui,method,...args){
  const {params,action,go}=ui;
  const {offset=0n,anchor,total}=params,limit=8n;
  const p=await ui.call(method,...args,offset,limit);
  const end=offset+BigInt(p.items.length);
  if(typeof p.anchor!=='bigint'||typeof p.total!=='bigint'||end>p.total||
    end-offset>limit||(!p.items.length&&end!==p.total)||
    (offset!==0n&&(anchor!==p.anchor||total!==p.total)))
    throw Object.assign(Error('La liste a changé. Revenez à la première page.'),{reset:true});
  const move=(label,next)=>action(label,()=>go({...params,offset:next,anchor:p.anchor,total:p.total}));
  const pager=offset||end<p.total?'<div class="row pager">'+
    (offset?move('Précédent',offset>limit?offset-limit:0n):'')+
    '<span>'+(offset+1n)+' – '+end+' sur '+p.total+'</span>'+
    (end<p.total?move('Suivant',end):'')+'</div>':'';
  return {...p,pager};
}

// Une réponse tardive ne doit jamais repeupler le profil suivant.
export function caseSession(profile, win) {
  let keys = new Map();
  const reset = () => { keys.clear(); keys = new Map(); };
  profile.addEventListener('change', reset);
  win.addEventListener('pagehide', reset);
  return () => keys;
}
