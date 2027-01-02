import {localId,onChange,session,acquire,commerce,read,enabled} from './session.js';
import {allowed,adminCalls,publicCalls,lifetime,failure,rightsSignature} from './droits.js';
import {vault} from '../src/vault.js';
import {saisieEnAttente,repriseAutorisee,restituer} from './reprise.js';
import {offres} from './offres.js';
import {reservations} from './reservations.js';

const $=id=>document.getElementById(id);
const portal=$('portal19'),panel=$('commerce'),nav=$('nav19'),root=$('content19'),note=$('notice19');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pending=new Map();
let capture, reprise;
let generation=0,wake,deadline;
const key=()=>crypto.randomUUID();
function reset(){
  capture=null;
  generation++;
  clearTimeout(wake);clearTimeout(deadline);
  nav.hidden=root.hidden=false;
  nav.replaceChildren();root.replaceChildren();note.replaceChildren();
  $('who19').textContent='';note.hidden=true;root.inert=false;nav.inert=false;
  panel.removeAttribute('aria-busy');panel.removeAttribute('data-draft-check');
}
function back(){
  reset();portal.hidden=false;panel.hidden=true;
  $('open19').focus({preventScroll:true});
}
onChange(()=>{reprise=null;pending.clear();if(!panel.hidden)back()});
$('back19').onclick=back;
$('lock19').onclick=()=>{
  back();
  portal.querySelector('header [data-act="lock"]')?.click();
};
function notice(message){
  note.textContent=message;note.hidden=!message;
  if(message)note.scrollIntoView({block:'nearest'});
}
function stop(message){
  reset();notice(message);
  const retry=document.createElement('button');
  retry.textContent='Actualiser mon accès';
  retry.onclick=()=>go('catalogue');nav.append(retry);
}
function busy(yes){
  root.inert=yes;nav.inert=yes;
  if(yes)panel.setAttribute('aria-busy','true');
  else panel.removeAttribute('aria-busy');
}
// Seules ces créations et la recherche de numéro partent de champs vides.
// Les modifications préremplies, listes et dossiers restent masqués à échéance.
function pauseView(page,args){
  const draft=(page==='offre-hotel'&&!args.hotel&&root.querySelector('#hotelForm'))||
    (page==='offre-saisie'&&!args.offer&&root.querySelector('#offerForm'))||
    (page==='verifier'&&root.querySelector('#checkForm'));
  if(!draft){
    nav.hidden=root.hidden=true;
    $('who19').textContent='Vérification en cours…';
    return ()=>{nav.hidden=root.hidden=false};
  }
  // Pas de nouveau rendu ni de mise en inertie du champ actif (clavier mobile).
  // Ne réactiver que les commandes disponibles avant la pause.
  const controls=panel.querySelectorAll('#nav19 button:enabled,#content19 button:enabled,#content19 select:enabled');
  for(const control of controls)control.disabled=true;
  panel.setAttribute('data-draft-check','');
  const status=document.createElement('span');
  status.setAttribute('role','status');nav.append(status);
  status.textContent='Vérification… Vous pouvez écrire.';
  return ()=>{
    status.remove();panel.removeAttribute('data-draft-check');
    for(const control of controls)control.disabled=false;
  };
}
// Le portail intercepte les soumissions de ses propres boîtes de dialogue.
panel.addEventListener('submit',event=>{event.preventDefault();event.stopPropagation()});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&!panel.hidden){
    try{reprise=capture?.()}finally{back()}
  }
});
window.addEventListener('pagehide',()=>{reprise=null;if(!panel.hidden)back()});
const sellerId=s=>'agency' in s?'a'+s.agency:'p'+s.provider;
async function rights(s,live){
  const check=()=>{if(!live())throw failure('locked')};
  const start=performance.now();
  const info=await commerce(s,'hello');check();
  let account=null,admin=false,members=[],provider=null;
  if(s.principal){
    const [a,owner]=await Promise.all([read('myAccount').catch(e=>{
      if(e.code==='notFound')return null;
      throw e;
    }),read('myAdmin')]);check();
    account=a?.id??null;
    if((owner&&!s.ii)||(a&&!a.keys.some(k=>k.toText()===s.principal)))throw failure('locked');
    if(!s.ii){
      const local=vault.status();
      const known=vault.profile()?.account;
      if(!local.unlocked||local.provisional||vault.identity()!==s.identity ||
         !a||!known||known!==String(a.id))throw failure('locked');
    }
    admin=owner;
    if(a){
      members=await read('myMemberships');check();
      if(!s.ii&&members.some(m=>'chief' in m.role))throw failure('locked');
      try{
        const sheet=await commerce(s,'sellerSheet',{provider:account});
        if(sheet.profile.seller.provider!==account)throw failure('locked');
        provider={account,active:sheet.profile.active,name:sheet.profile.name};
      }catch(e){
        if(e.code==='suspended')provider={account,active:false,name:'Prestataire'};
        else if(e.code!=='forbidden'&&e.code!=='notFound')throw e;
      }
    }
  }
  check();
  const until=lifetime(info,account,admin,start,performance.now(),s.lastHello);
  s.lastHello={validUntil:info.validUntil,until};
  const signature=rightsSignature(account,admin,info.browseOpen,members,provider);
  return {account,admin,members,provider,until,signature,validUntil:info.validUntil};
}
// À l'ouverture ou pendant la pause, une lecture peut tomber sur la fin du cache.
// Relire uniquement les droits, jamais une opération métier ni un refus du service.
async function freshRights(s,present){
  let delay=0;
  for(let attempt=0;attempt<3;attempt++){
    if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
    if(!present())throw failure('locked');
    try{
      const next=await rights(s,present);
      const left=next.until-performance.now();
      // Ne pas démarrer le chargement d'un dossier en fin de cache.
      // Laisser expirer l'observation sans montrer le dossier pendant l'attente.
      if(left>=3000)return next;
      delay=Math.max(0,left)+250;
    }catch(e){
      if(e.code!=='expired')throw e;
      delay=attempt===0?250:750;
    }
  }
  throw failure('expired');
}
function menu(ui,page,args,rights){
  const {account,admin,members,provider}=rights;
  $('who19').textContent=admin?'Propriétaire':account!=null?'Compte nº '+account:'Visiteur';
  $('lock19').hidden=!session();
  function add(label,target,seller){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.view=target;
    if(target===page && (!seller||sellerId(seller)===sellerId(args.seller)))b.setAttribute('aria-current','page');
    b.onclick=()=>ui.go(target,seller?{seller}:{});
    nav.append(b);
  }
  add('Catalogue','catalogue');add('Vérifier un numéro','verifier');
  if(account!=null)add('Mes réservations','dossiers');
  function branch(name,seller){
    if(ui.can(seller,'readOffers')||ui.can(seller,'safetyRead'))add('Offres · '+name,'gestion',seller);
    if(ui.can(seller,'readRequests'))add('Ventes · '+name,'ventes',seller);
  }
  for(const m of members)branch(m.name,{agency:m.agency});
  if(provider)branch(provider.name,{provider:account});
  if(admin){add('Administration','admin');add('Réclamations','reclamations')}
}
async function go(page,args={},draft=null){
  reset();portal.hidden=true;panel.hidden=false;
  $('lock19').hidden=!session();
  const turn=generation;
  let expires=Infinity,running=false;
  const present=()=>turn===generation&&!document.hidden&&!panel.hidden;
  const current=()=>present()&&performance.now()<expires;
  const ensure=()=>{if(!current())throw failure('locked')};
  const report=e=>{
    if(!present())return;
    if(['locked','expired','registry','forbidden','unauthenticated','suspended','notOperational','network'].includes(e.code))
      return stop(e.message);
    notice(e.constructor===Error?e.message:'La lecture a été interrompue. Actualisez la page.');
  };
  async function run(fn){
    if(running||!current())return;
    running=true;busy(true);notice('');
    try{await fn()}catch(e){report(e)}finally{
      running=false;if(present())busy(false);
    }
  }
  await run(async()=>{
    const s=await acquire();ensure();
    const snapshot=await freshRights(s,present);ensure();
    const {account,admin,members,provider}=snapshot;
    if(draft&&(!repriseAutorisee(draft,page,args.seller,s.principal,snapshot)||
       !allowed(args.seller,'sell',members,provider)||!allowed(args.seller,'readOffers',members,provider))){
      draft=null;
      throw failure('locked');
    }
    // Contrôler l’échéance du serveur et celle du client, même si la réponse tarde.
    const schedule=({until,validUntil})=>{
      expires=until;clearTimeout(wake);clearTimeout(deadline);
      const left=until-performance.now();
      deadline=setTimeout(async()=>{
        if(!present()||expires!==until)return;
        if(running){stop('Accès à vérifier. Consultez la liste avant toute nouvelle tentative.');return}
        // current() bloque les appels métier et la navigation, même si la minuterie
        // arrive un peu en avance. Le délai de saisie ne prolonge pas les droits.
        expires=-Infinity;
        const limit=until+10000;
        const live=()=>present()&&performance.now()<limit;
        if(!live())return stop('Accès indisponible.');
        const resume=pauseView(page,args);
        const timeout=setTimeout(()=>{if(present())stop('Accès indisponible.')},limit-performance.now());
        try{
          const next=await freshRights(s,live);
          if(!present())return;
          if(!live()||next.validUntil<=validUntil||next.signature!==snapshot.signature)throw failure('locked');
          schedule(next);
          resume();
          $('who19').textContent=admin?'Propriétaire':account!=null?'Compte nº '+account:'Visiteur';
        }catch{if(present())stop('Vos droits ont changé ou ne peuvent plus être vérifiés.')}
        finally{clearTimeout(timeout)}
      },Math.max(0,left));
      if(left<=5000)return;
      wake=setTimeout(async()=>{
        if(!current()||expires!==until)return;
        try{
          const next=await rights(s,()=>current()&&expires===until);if(!current()||expires!==until)return;
          if(next.signature!==snapshot.signature)throw failure('locked');
          // hello peut rendre la même échéance du cache. Ne pas la prolonger artificiellement.
          if(next.validUntil>validUntil||next.until<expires)schedule(next);
        }catch(e){
          // Une observation déjà échue ne vaut jamais renouvellement.
          if(e.code!=='expired'&&current()&&expires===until)stop('Vos droits doivent être vérifiés de nouveau.');
        }
      },left-5000);
    };
    schedule(snapshot);
    const ui={
      current,root,account,admin,esc,key,run,pending,
      can:(seller,p)=>allowed(seller,p,members,provider),
      show:html=>{ensure();root.innerHTML=html;window.scrollTo(0,0)},
      notice:text=>{if(current())notice(text)},
      go:(target,params)=>{if(current())return go(target,params)},
      call:async(method,...params)=>{
        ensure();
        if(adminCalls.has(method)&&!admin)throw failure('forbidden');
        if(!publicCalls.has(method)&&account===null&&!admin)throw failure('unauthenticated');
        const value=await commerce(s,method,...params);
        ensure();
        return value;
      }
    };
    menu(ui,page,args,snapshot);
    if(['catalogue','gestion','admin'].includes(page)||page.startsWith('offre-'))await offres(ui,page,args);
    else await reservations(ui,page,args);
    ensure();
    if(draft){
      const saved=draft;
      draft=null;
      if(!pending.has(saved.ref)&&(!saved.data||!restituer(root,saved.data)))
        return stop('La fiche a changé. Rouvrez le formulaire.');
    }
    if(account!==null&&args.seller&&!args.offer&&!args.hotel&&
       (page==='offre-saisie'||page==='offre-hotel')){
      capture=()=>{
        if(running||!ui.can(args.seller,'sell'))return;
        const saved=saisieEnAttente(root,page,args,pending);
        if(saved)return {...saved,page,seller:args.seller,account,principal:s.principal,signature:snapshot.signature};
      };
    }
  });
}
if(enabled){
  $('public19').textContent=localId();
  $('startPortal').onclick=()=>{
    $('start19').remove();portal.hidden=false;
    require('../src/app.js');
  };
  $('open19').onclick=()=>{
    if(document.body.hasAttribute('aria-busy') || $('panel').open)return;
    const saved=reprise;
    reprise=null;
    if(saved)return go(saved.page,{seller:saved.seller},saved);
    go('catalogue');
  };
}else $('start19').textContent='Banc de test local uniquement.';
