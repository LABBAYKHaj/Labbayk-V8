import {render,routes} from './dossier.js';

const root=document.querySelector('#result'),nav=document.querySelector('nav');
const role=document.querySelector('#role'), message=document.querySelector('#message');
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const money=value=>new Intl.NumberFormat('fr-FR').format(value)+' FCFA';
const date=ns=>new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Bangui',dateStyle:'medium',timeStyle:'short'}).format(new Date(Number(ns/1000000n)));
const labels={
  hajjNotApproved:'L’agence doit être agréée pour le Hajj.',
  browseClosed:'La visite libre est fermée. Ouvrez votre espace.',
  role:'Droits insuffisants pour cette action.',cancelled:'La vente a été annulée.',notSold:'La vente reste à confirmer.',
  nothingDue:'Le montant est réglé.',suspended:'Cet accès est suspendu.',limit:'La limite est atteinte.',
  bedAssigned:'L’agence doit d’abord libérer tous les lits du couple.',bedTaken:'Ce lit est déjà occupé.',
  mixedRoom:'Chambre mixte réservée à un couple seul dans une chambre double.',
  roomType:'La chambre dépasse la capacité vendue.',forbidden:'Accès refusé.',notOperational:'Agence indisponible.',
  stale:'La fiche a changé. Actualisez avant de poursuivre.',conflict:'Cette demande est en conflit avec une autre.',
  notFound:'Élément introuvable.',invalid:'Vérifiez les valeurs saisies.',registry:'Les droits ne peuvent pas être vérifiés.',
  unauthenticated:'Rouvrez votre espace.',unavailable:'Service indisponible. Relisez le dossier.'
};
const block=value=>Array.isArray(value)&&!value.length?'':labels[Object.keys(value?.[0]??{})[0]]||'Action indisponible.';
const encode=(_,value)=>typeof value==='bigint'?{$nat:String(value)}:value;
const decode=(_,v)=>v&&typeof v.$nat==='string'&&Object.keys(v).length===1?BigInt(v.$nat):v;
const writes=new Set(['addPayment','reversePayment','setDocState','setStep','setCouples','setOfferPlan','setPlanModel',
  'assignBed','unassignBed','publishRooms','createRoom','updateRoom','removeRoom']);
let profiles,revision=0,actions=[],busy=false;
function alertUser(text='',error=false){
  message.textContent=text;message.hidden=!text;message.className=error?'error':'';
  if(text)message.scrollIntoView({block:'nearest'});
}
async function rpc(who,method,args){
  let data;
  try{
    const res=await fetch('/local',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({role:who,method,args},encode),redirect:'error',cache:'no-store',credentials:'omit'});
    if(!res.ok)throw Error();
    data=JSON.parse(await res.text(),decode);
  }catch{
    throw Object.assign(Error(writes.has(method)?'Réponse incertaine. Relisez la liste avant toute nouvelle saisie.':
      'Le banc local est indisponible.'),{reset:true});
  }
  if(['profiles','planModel','settings'].includes(method))return data;
  if(Object.hasOwn(data,'ok'))return data.ok;
  const reason=Object.keys(data.err??{})[0];
  const msg=reason==='overpaid'?'Le versement dépasse le reste dû de '+money(data.err.overpaid)+'.':labels[reason];
  throw Object.assign(Error(msg||'Cette opération est indisponible.'),{
    reset:['registry','forbidden','unauthenticated','suspended','notOperational','notFound','stale'].includes(reason)
  });
}
function setBusy(value){
  root.inert=nav.inert=busy=value;
  root.setAttribute('aria-busy',String(value));
}
function clear(){
  revision++;actions=[];root.replaceChildren();nav.replaceChildren();alertUser();setBusy(false);
}
function fail(e){
  if(e.reset){
    clear();
    const retry=document.createElement('button');retry.type='button';retry.textContent='Relire mon espace';
    retry.onclick=()=>showFirst();root.append(retry);
  }
  alertUser(e instanceof Error?e.message:'Le chargement a été interrompu.',true);
}
function bind(fn){return actions.push(fn)-1}
function action(label,fn,style=''){
  return '<button type="button" data-action="'+bind(fn)+'" class="'+esc(style)+'">'+esc(label)+'</button>';
}
function form(label,fields,fn,style='primary'){
  return '<form class="stack" data-form="'+bind(fn)+'">'+fields+'<button type="submit" class="'+esc(style)+'">'+esc(label)+'</button></form>';
}
async function execute(index,args){
  const active=revision;
  if(busy||!actions[index])return;
  setBusy(true);alertUser();
  try{await actions[index](args)}catch(e){if(revision===active)fail(e)}
  finally{if(revision===active)setBusy(false)}
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-action]');
  if(btn)execute(btn.dataset.action);
});
root.addEventListener('submit',e=>{
  e.preventDefault();
  execute(e.target.dataset.form,new FormData(e.target));
});
async function show(route,success=''){
  clear();
  const active=revision, who=role.value,profile=profiles[who], current=()=>revision===active&&role.value===who&&!document.hidden;
  const ensure=()=>{if(!current())throw Error('Session terminée.')};
  const tabs=routes(who,profile);
  const go=next=>{ensure();return show(next)};
  const target=route.view==='file'?'list':route.view;
  if(!tabs.some(([key])=>key===target))return fail(Error('Vue indisponible.'));
  nav.innerHTML=tabs.map(([key,label])=>action(label,()=>go({view:key}),target===key?'primary':'')).join('');
  const invoke=async(method,args)=>{
    ensure();
    const val=await rpc(who,method,args);ensure();return val;
  };
  const ui={root,current,esc,money,date,block,form,action,go,admin:profile.admin,seller:profile.seller,
    can:name=>profile.permissions.includes(name),key:()=>crypto.randomUUID(),
    call:(method,...args)=>{if(writes.has(method))throw Error('Écriture refusée.');return invoke(method,args)},
    write:async(method,...args)=>{
      if(!writes.has(method))throw Error('Opération refusée.');
      await invoke(method,args);
      await show(route,'Modification enregistrée.');
    }
  };
  setBusy(true);
  try{
    const html=await render(ui,route);
    ensure();
    root.innerHTML=html;
    if(success)alertUser(success);
    root.focus({preventScroll:true});window.scrollTo(0,0);
  }catch(e){if(current())fail(e)}
  finally{if(active===revision)setBusy(false)}
}
function showFirst(){return show({view:routes(role.value,profiles[role.value])[0][0]})}
role.onchange=showFirst;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)clear();
  else if(profiles)showFirst();
});
try{
  ({profiles}=await rpc(null,'profiles',[]));
  for(const [id,p] of Object.entries(profiles))role.add(new Option(p.label,id));
  role.value='client';role.disabled=false;
  await showFirst();
}catch{root.textContent='Le banc local n’est pas disponible.'}
