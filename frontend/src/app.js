import {displayKey,readDisplay,saveDisplay,resetDisplay,paintDisplay,openDisplay} from './affichage.js';
import {versionUI} from './version.js';
import {I,seal} from './icons.js';
import {installPrivacy,privacyLink} from './confidentialite.js';
import {vault} from './vault.js';
import {deviceCodes, browserHint, codeField, codeHint, warning} from './rattachement.js';
import {adminUI} from './admin.js';
import {rightsUI} from './rights.js';
import {team} from './team.js';
import {settingsUI,parseSettings} from './settings.js';
import {catalogueClosed} from './visite.js';
import {read,write,enabled,waiting,connectDevice,signInII,session,logout} from './connection.js';
import {error,testNumber} from './policy.js';
const $=s=>document.querySelector(s),app=$('#page'),modal=$('#panel'),toast=$('#toast');
const esc=x=>String(x??'').replace(/[&<>"']/g,q=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[q]));
const btn=(a,t,c='',v='',aria='')=>`<button type="button" data-act="${a}" data-v="${esc(v)}" class="${c}" ${aria?'aria-label="'+esc(aria)+'" title="'+esc(aria)+'"':''}>${t}</button>`;
const mainBtn=(a,t,i='',v='',c='')=>btn(a,(i?I(i,18):'')+esc(t),'btn '+c,v);
const link=(a,t,v='')=>btn(a,esc(t)+I('next',16),'link',v);
const icon=(a,i,t,v='')=>btn(a,I(i,20),'icon',v,t);
const symbol=(i,c='')=>`<span class="symbol ${c}">${I(i,21)}</span>`;
const note=(t,c='')=>`<div class="note ${c}">${I(c==='warn'?'warning':'info',17)}<span>${esc(t)}</span></div>`;
const row=(a,i,t,sub='',v='')=>btn(a,symbol(i)+`<span class="grow"><b>${esc(t)}</b>${sub?'<small>'+esc(sub)+'</small>':''}</span>`+I('next',17),'row',v);
const heading=(t,sub='')=>`<div class="title"><h1>${esc(t)}</h1>${sub?'<p>'+esc(sub)+'</p>':''}</div>`;
const tag=t=>'<span class="pill">'+esc(t)+'</span>';
const group=(t,x='')=>'<div class="bar"><h2>'+esc(t)+'</h2>'+x+'</div>';
const kind=o=>Object.keys(o||{})[0]||'';
const roles={sales:'Commercial',logistics:'Logistique',files:'Dossiers',accounting:'Comptabilité',readOnly:'Lecture seule',chief:'Direction'};
const dict=(o,s)=>Object.entries(o).map(([k,v])=>`<option value="${esc(k)}" ${k===s?'selected':''}>${esc(v)}</option>`).join('');
const brand=()=>btn('home',seal+'<b>Labbayk</b><span lang="ar" dir="rtl">لبّيك</span>','brand','','Accueil Labbayk');
function say(t){clearTimeout(noticeTimer);toast.hidden=false;toast.textContent=t;noticeTimer=setTimeout(()=>toast.hidden=true,4500)}
function dialog(t,body,id='',button='Continuer',back=''){
 delete modal.dataset.agency;
 modal.innerHTML=`<div class="dhead">${back?icon(back,'back','Retour'):''}<h2 id="panelTitle">${esc(t)}</h2>${icon('close','close','Fermer')}</div>
 <form class="flow" id="${esc(id||'simple')}" autocomplete="off">${body}<div id="error" class="error" role="alert" hidden></div>${id?'<button type="submit" class="btn full" id="submit">'+esc(button)+I('arrow',19)+'</button>':''}</form>`;
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;$('#panelTitle').tabIndex=-1;$('#panelTitle').focus({preventScroll:true})
}
function isCurrent(p){
  if(!p||p!==person||document.hidden)return false;
  const s=session();
  return !!s&&s.ii===p.ii&&s.principal===p.principal&&
    (!p.ii||(Date.now()<deadline&&Date.now()<idleDeadline));
}
const ui={isCurrent,read,write,dialog,close,say,refresh,esc,btn,mainBtn,link,row,group,note,kind,dict,heading,tag,icon};
const teamUI=team(ui),owner=settingsUI(ui),admin=adminUI(ui),rights=rightsUI(ui);
const version=versionUI(enabled);
const codes=deviceCodes({...ui,vault,connectDevice,logout,roles});
let displayId=null;
async function setPerson(snapshot,t){
  const key=await displayKey(snapshot);
  checkEpoch(t);
  person=snapshot;
  displayId=key;
  paintDisplay(document.documentElement,readDisplay(key));
}
let person=null,view='home',prefs=null,ready=false,epoch=0,noticeTimer,delay,deadline=0,idleDeadline=0,busy=false;
let plan=null,search='',offset=0n,feed=null,conversation=[],openedAt=0,refreshWhenClosed=false;
const assistanceLabel='Assistance IA';
const signupOpen=()=>!!(prefs?.['signup.phone']&&prefs?.['signup.free']);
const helpOpen=()=>!enabled||!!person?.account||!!person?.admin||!!prefs?.['assistant.visitor'];
const check=(cond,msg)=>{if(!cond)throw error('invalid',msg)};
const checkEpoch=t=>{if(t!==epoch)throw error('locked','Votre session a été fermée.')};
const visitor=()=>!person?.account&&!person?.admin;
const browseClosed=()=>catalogueClosed(prefs,person);
const closedMessage='Votre compte est verrouillé. Reconnectez-vous pour continuer.';
const offline=()=>enabled?'Connexion indisponible. Actualisez l’accès au registre.':waiting;
function close(){
  refreshWhenClosed=false;delete modal.dataset.agency;
  codes.end();
  plan=null;admin.clear();rights.clear();
  if(modal.open)modal.close();
  modal.replaceChildren();
}
modal.addEventListener('cancel',event=>{event.preventDefault();if(!busy)run(()=>action('close',''))});
function finish(reason=''){
  ++epoch;clearTimeout(delay);deadline=idleDeadline=0;openedAt=0;
  const wasOpen=!!person;
  displayId=null;paintDisplay(document.documentElement,readDisplay(null));
  person=null;logout();if(vault.status().unlocked||wasOpen)vault.lock();
  close();conversation=[];search='';offset=0n;feed=null;
  toast.hidden=true;
  show('home',home());
  if(reason)say(reason);
}
vault.onLock(reason=>{
  if(person&&!person.ii)finish(closedMessage);
  else if(!person && !['release','discard'].includes(reason) && modal.open)finish(closedMessage);
});
function touch(){
  if(!person?.ii)return;
  if(Date.now()>=deadline||idleDeadline&&Date.now()>=idleDeadline){finish(closedMessage);return}
  clearTimeout(delay);
  idleDeadline=Math.min(Date.now()+prefs['lock.idleSeconds']*1000,deadline);
  delay=setTimeout(()=>finish(closedMessage),Math.max(0,idleDeadline-Date.now()));
}
for(const key of ['keydown','pointerdown','input','wheel'])addEventListener(key,e=>{if(e.isTrusted)touch()},{capture:true,passive:true});
addEventListener('pagehide',()=>finish());
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(person||vault.status().provisional||modal.dataset.agency)close();return}
  if(person?.ii)touch();
  if(enabled&&ready&&!busy){
    // Un formulaire en cours ne doit pas disparaître lors du contrôle de version.
    // Les fiches d'agence, elles, ne sont pas des formulaires de saisie.
    if(modal.open&&!modal.dataset.agency){refreshWhenClosed=true;return}
    run(refresh);
  }
});
function navItems(){
  return [['home','home','Découvrir'],['agencies','agency','Agences'],...(helpOpen()?[['assistant','stars',assistanceLabel]]:[]),['account','user',person?'Mon espace':'Connexion']];
}
function show(page,content){
  const previousScroll=page==='assistant'&&view==='assistant'?$('.page-scroll')?.scrollTop||0:0;
  view=page;
  document.documentElement.classList.toggle('accueil',page==='home');
  const items=navItems();
  const current=a=>a===view||a==='account'&&view==='settings'?'here':'';
  const label=person?'Mon espace':'Se connecter';
  const reload=link('reload','Recharger l’application');
  const banner=version?'<div id="version-alert" class="version-alert" hidden><span role="status">Une mise à jour est disponible.</span>'+reload+'</div>':'';
  const info=version?'<div class="version-info"><span id="version-status" role="status"></span><span id="version-reload">'+reload+'</span></div>':'';
  app.innerHTML=`<div class="page-scroll"><header><div class="wrap head">${brand()}<nav class="wide" aria-label="Navigation principale">${items.slice(0,-1).map(([a,i,t])=>btn(a,esc(t),current(a))).join('')}</nav>
   <div class="tools">${btn('account',I('user',17)+'<span>'+label+'</span>','btn access','',label)}${person?icon('lock','lock','Verrouiller'):''}</div></div></header>
   <main class="wrap${page==='home'?' home-view':''}">${banner}${content}<footer class="foot"><span>Espace d’essai · Données fictives uniquement</span>${privacyLink}${info}</footer></main></div>
   <nav class="bottom" aria-label="Navigation mobile">${items.map(([a,i,t])=>btn(a,I(i,19)+'<span>'+t+'</span>',current(a))).join('')}</nav>`;
  version?.paint();
  $('.page-scroll').scrollTop=previousScroll;
  if(page!=='assistant')window.scrollTo(0,0);
}
function connectionNote(){
  return '<div class="paper status-line">'+symbol('lock')+'<div><b>'+(enabled?'Registre indisponible':'Connexion en attente')+'</b><p>'+esc(offline())+'</p></div>'+(enabled?icon('refresh','rotate','Actualiser'):'')+'</div>';
}
function agencyRow(a){
  return btn('agency','<span class="mono">'+esc(Array.from(a.name)[0]||'•')+'</span><span class="grow"><b>'+esc(a.name)+'</b><small>'+esc(a.city)+' · '+esc(a.country)+'</small></span>'+I('next',16),'row',String(a.id));
}
function closedCatalogue(){
  const canRegister=!!prefs?.['signup.free'];
  return '<div class="paper dash"><h2>Accès réservé aux comptes Labbayk</h2>'+
    note(canRegister?'Inscrivez-vous pour consulter les agences. Si vous avez déjà un compte, connectez-vous.':'Les inscriptions sont actuellement fermées. Connectez-vous si vous avez déjà un compte, ou utilisez un code d’invitation.')+
    mainBtn('account',person?'Mon espace':canRegister?'Inscrivez-vous ou connectez-vous':'Se connecter','user','','primary')+
    (!person?link('code','J’ai un code'):'')+'</div>';
}
function list(){
  if(browseClosed())return closedCatalogue();
  return feed?'<div class="paper directory">'+(feed.items.map(agencyRow).join('')||note(search?'Aucune fiche ne correspond à votre recherche.':'Aucune agence active à afficher.'))+'</div>':connectionNote();
}
function home(){
  const primary=person?mainBtn('account','Mon espace','user','','primary'):
    browseClosed()?mainBtn('account',prefs['signup.free']?'Inscrivez-vous ou connectez-vous':'Se connecter','user','','primary'):
    enabled&&signupOpen()?mainBtn('signup','Créer mon compte','add','','primary'):mainBtn('agencies','Voir les agences','agency','','primary');
  const secondary=person?mainBtn('agencies','Les agences','agency','','secondary'):mainBtn('code','J’ai un code','key','','secondary');
  return `<section class="hero" aria-labelledby="titre-accueil"><span class="visuel" aria-hidden="true"></span>
    <div class="hero-copy"><div class="eyebrow">HAJJ & OMRA</div>
    <h1 id="titre-accueil">Préparez votre<br>pèlerinage</h1>
    <p>${browseClosed()?'Ouvrez votre espace pour découvrir les agences et préparer votre départ.':'Découvrez les agences et préparez votre départ.'}</p>
    <div class="launch">${primary}${secondary}</div></div></section>
    <div class="shortcuts">${helpOpen()?row('assistant','stars',assistanceLabel,'Posez votre première question'):''}${row('agencies','agency','Trouver une agence',browseClosed()?'Accès réservé aux comptes':'Consultez les fiches des agences')}${row('countries','globe','Guide par pays','Les points à vérifier')}</div>
     ${feed&&!browseClosed()?group('Agences à découvrir',link('agencies','Tout voir')):''}${list()}`;
}
function directory(){
  return '<div class="narrow">'+heading('Trouver une agence',browseClosed()?'Connectez-vous pour consulter les agences.':'Consultez les fiches des agences actives.')+
    (ready&&!browseClosed()?`<form id="find" class="search" autocomplete="off">${I('search',19)}<input name="q" type="search" value="${esc(search)}" maxlength="70" aria-label="Agence ou ville" placeholder="Agence ou ville"><button type="submit" class="link">Rechercher</button></form>`:'')+list()+
    '<div class="center-actions">'+(!browseClosed()&&offset>0n?link('prev','Précédent'):link('home','Accueil'))+(!browseClosed()&&feed&&offset+BigInt(feed.items.length)<feed.total?link('next','Suivant'):'')+'</div></div>';
}
async function listings(page){
  feed=null;
  if(!ready||browseClosed())return;
  feed=await read('publicAgencies',{text:page==='agencies'&&search?[search]:[],country:[],offset:page==='agencies'?offset:0n,limit:page==='agencies'?12n:2n});
  // R4 renvoie une séquence nulle si la visite a été fermée entre les deux lectures.
  if(visitor()&&prefs?.['public.browse']===1&&feed.changeSeq===0n&&feed.items.length===0){
    await configure();
    if(browseClosed())feed=null;
  }
}
async function details(id){
  await configure();
  if(browseClosed())return refresh('agencies');
  const [a]=await read('publicAgency',BigInt(id));
  if(!a){await refresh();if(!browseClosed())say('Cette fiche n’est plus publique.');return}
  dialog(a.name,tag('Fiche publique')+'<h3>'+esc(a.city)+' · '+esc(a.country)+'</h3><p>'+esc(a.about)+'</p>'+
    (a.reference?'<small>Référence · '+esc(a.reference)+'</small>':'')+
    (prefs['public.agencyContact']&&a.contact[0]?'<p><b>Contact de l’agence</b><br>'+esc(a.contact[0])+'</p>':'')+mainBtn('close','Fermer'));
  modal.dataset.agency='1';
}
function countries(){
  dialog('Guide par pays','<p>Préparez vos questions pour l’agence. Vérifiez les formalités auprès des autorités compétentes.</p>'+
  row('guide','globe','Centrafrique','Départ de Bangui','CF')+row('guide','globe','Cameroun','Départ de Douala ou Yaoundé','CM'));
}
function guide(v){
  dialog(v==='CF'?'Centrafrique':'Cameroun','<h3>Avant de choisir une agence</h3><ul class="guide-list"><li>Quels trajets et transferts sont inclus depuis '+(v==='CF'?'Bangui':'Douala ou Yaoundé')+' ?</li><li>Quels justificatifs faut-il fournir et à quelle date ?</li><li>Comment vérifier l’agrément de l’agence ?</li><li>Quels frais sont remboursables en cas d’annulation ?</li></ul>'+mainBtn('agencies','Voir les agences','agency'),'','','countries');
}
async function configure(){
  const s=parseSettings(await read('settings'));
  prefs=s;ready=true;vault.setIdle(s['lock.idleSeconds']);
}
async function inspect(){
  check(!vault.status().provisional,'Terminez la vérification de l’accès.');
  const s=session();
  if(!s)return null;
  const [admin,account]=await Promise.all([read('myAdmin'),read('myAccount').catch(e=>{if(e.code==='notFound')return null;throw e})]);
  if(admin&&!s.ii)throw error('locked','Accès de direction réservé à Internet Identity.');
  const p={...s,admin,account,settings:prefs,memberships:[],nominations:[],phone:null,access:{}};
  if(!account){
    if(!s.ii&&vault.profile()?.account)throw error('locked','Cette clé ne permet plus d’accéder au compte.');
    return p;
  }
  if(!account.keys.some(k=>k.toText()===s.principal))throw error('locked',closedMessage);
  const [memberships,[phone],access,nominations]=await Promise.all([read('myMemberships'),read('myPhone'),read('myAccess'),s.ii?read('myNominations'):[]]);
  if(!s.ii){
    if(memberships.some(m=>kind(m.role)==='chief'))throw error('locked','La direction utilise Internet Identity.');
    const known=vault.profile()?.account;
    if(known&&known!==String(account.id))throw error('locked','Le compte associé à cette clé a changé.');
    if(!known)await vault.update({account:String(account.id)});
  }
  return {...p,memberships,phone,access,nominations};
}
async function refresh(page=view,options={}){
  const t=epoch;
  if(enabled){
    await configure();
    const snapshot=await inspect();
    await setPerson(snapshot,t);
    if(person?.ii&&!deadline){
      openedAt=Date.now();deadline=openedAt+30*60*1000;touch();
    }
  }
  if((page==='account'||page==='settings')&&!person)page='home';
  if(page==='assistant'&&!helpOpen()){conversation=[];page='home'}
  if(page==='home'||page==='agencies')await listings(page);
  let body;
  if(page==='settings')body=await owner.page(person);
  else if(page==='account')body=dashboard();
  else if(page==='assistant')body=help();
  else if(page==='agencies')body=directory();
  else body=home();
  checkEpoch(t);if(!options.keepDialog)close();
  show(page,body);
  if(page==='assistant')$('#askForm input')?.focus({preventScroll:true});
}
function access(){
  if(!enabled||!ready)return dialog('Se connecter',note(offline())+
    '<p>Le chef d’agence et le propriétaire passent par Internet Identity. Le personnel utilise son invitation. Les voyageurs peuvent ouvrir leur espace avec leur numéro d’essai.</p>'+
    privacyLink+(enabled?mainBtn('refresh','Réessayer','rotate')+row('identify','shield','Lire mon identifiant d’essai','Internet Identity uniquement, sans inscription'):mainBtn('close','Compris','check')));
  const v=vault.status();
  dialog('Se connecter',
    (v.pending?codes.resumeButton():'')+
    (v.exists?row('unlock','lock','Ouvrir mon espace','Code secret de ce navigateur'):v.pending?'':
      (signupOpen()?row('signup','mobile','Créer mon compte','Avec un numéro d’essai'):'')+
       row('code','key','J’ai un code','Invitation, nouvel appareil ou rattachement'))+
    row('ii','shield','Internet Identity','Direction ou propriétaire')+
    note('Les droits dépendent du registre Labbayk. Utilisez uniquement des données d’essai.')+privacyLink);
}
function unlock(){
  close();
  dialog('Ouvrir mon espace',note(browserHint)+
  '<label>Code secret de ce navigateur<input name="pin" type="password" class="digits" inputmode="numeric" pattern="[0-9]{6,12}" maxlength="12" autocomplete="off" placeholder="••••••" required></label>'+
  (vault.status().pending?codes.resumeButton():link('forgot','J’ai oublié mon code secret')),'unlock','Déverrouiller');
}
function deviceStart(){
  if(!ready||!enabled){access();return false}
  if(person){check(!person.ii,'Cette action est réservée aux comptes sur appareil.');return true}
  const v=vault.status();
  if(v.pending){codes.resume();return false}
  if(v.exists){unlock();return false}
  check(v.available,'Stockage sécurisé indisponible. Utilisez un navigateur compatible.');
  return true;
}
function signup(){
  if(!deviceStart())return;
  check(prefs['signup.phone']&&(person?.account||signupOpen()),'Les inscriptions par numéro sont fermées.');
  dialog(person?.account?'Mon numéro d’essai':'Créer mon compte',
    (!person?note(browserHint):'')+
    note('Pour cet essai, choisissez un préfixe fictif et inventez les trois derniers chiffres. Aucun message ne sera envoyé.')+
    '<label>Préfixe d’essai<select name="prefix"><option value="+23600000">Centrafrique · +236 00000</option><option value="+237000000">Cameroun · +237 000000</option></select></label>'+
    '<label>Trois derniers chiffres<input name="end" class="digits" type="text" autocomplete="off" inputmode="numeric" pattern="[0-9]{3}" maxlength="3" required placeholder="000"></label>'+privacyLink,'phone','Continuer');
}
function enterCode(){
  if(!deviceStart())return;
  dialog('Utiliser un code',(!person?note(browserHint):'')+
    '<p>Invitation, ajout d’appareil ou rattachement. Saisissez les huit caractères du code valable 24 heures.</p>'+
    codeField+privacyLink,'entry','Vérifier ma saisie');
}
function confirmDevice(request){
  const code=request.method==='redeem',create=!person;
  const n=prefs['pin.minDigits'];
  const input=(name,title)=>`<label>${esc(title)}<input type="password" name="${name}" class="digits" inputmode="numeric" required pattern="[0-9]{${n}}" minlength="${n}" maxlength="${n}" autocomplete="off" placeholder="${'•'.repeat(n)}"></label>`;
  plan={...request,create,n};
  dialog(request.expected?'Choisir un nouveau code secret':create?'Protéger cet appareil':code?'Valider ce code':'Confirmer le numéro',
    (request.expected?note('Compte nº '+request.expected+' · '+warning,'warn'):code?note('Acceptez uniquement un code attendu. Une invitation peut rattacher le compte à l’agence. Un rattachement pour appareil perdu retire tous les anciens accès.','warn'):
    '<p>Numéro d’essai <b>'+esc(request.value)+'</b>. Le numéro sera non confirmé.'+(person?.phone?' Ce changement remplace votre ancien numéro.':'')+'</p>')+
    (create?'<p>Votre code secret protège la clé de ce navigateur. Effacer les données du site supprime cette clé.</p>'+
      input('pin','Choisissez un code secret à '+n+' chiffres')+input('again','Confirmez ce code secret'):''),
      'accept',code?'Accepter et utiliser le code':'Confirmer mon numéro');
}
async function commitDevice(fd){
  const req=plan;
  check(req&&req.create===!person,'Veuillez reprendre depuis votre espace.');
  if(req.create){
    check(fd.get('pin')===fd.get('again'),'Les deux codes secrets ne correspondent pas.');
    await configure();
    check(req.n===prefs['pin.minDigits'],'La longueur du code a changé. Recommencez.');
    if(req.method==='redeem'){
      close();
      return codes.start(fd.get('pin'),req);
    }
    await vault.create(fd.get('pin'),{account:''},req.n);
    close();
    await connectDevice(vault.identity());
  }else close();
  let id;
  try { id=await write(req.method,req.value); }
  catch(e) {
    if(req.method==='redeem'&&e.code==='notFound')return say('Code introuvable, expiré ou déjà utilisé. Demandez un nouveau code.');
    if(req.method==='redeem'&&e.code==='alreadyLinked')return say('Ce navigateur ouvre déjà un compte. Pour un rattachement, verrouillez l’espace puis choisissez « J’ai oublié mon code secret ».');
    throw e;
  }
  await refresh('account');
  check(person?.account?.id===id,'Veuillez actualiser votre espace pour vérifier le résultat.');
  say(req.method==='redeem'?'Accès enregistré.':'Numéro d’essai enregistré.');
}
function dashboard(){
  const p=person;
  const id=p.account?.id;
  const badge=p.admin?'Propriétaire':p.account?'Compte nº '+id:'Identité connectée';
  const access={independent:'Secours personnel',sponsored:'Compte rattaché',open:'Compte libre'}[kind(p.access)];
  const level={declared:'Non confirmé',confirmed:'Confirmé par une agence',verified:'Vérifié'}[kind(p.phone?.level)];
  const main=`<section class="paper dash"><div class="profile">${symbol('user','large')}<div class="grow"><small>${p.ii?'Internet Identity':'Clé de ce navigateur'}</small><h2>${esc(badge)}</h2></div>${access?tag(access):''}</div>`+
    (!p.ii?note(browserHint):'')+
    btn('display','<span class="symbol aa-mark" aria-hidden="true">Aa</span><span class="grow"><b>Préférences d’affichage</b><small>Taille et police du texte</small></span>'+I('next',16),'row')+
    (p.admin?row('settings','grid','Réglages du propriétaire','Inscriptions, accès et assistance'):'')+
    (p.ii&&!p.account&&!p.admin?
      note('Pour administrer le registre avec cette identité, gardez-la libre. Ne créez pas de compte de direction et ne l’utilisez pas comme secours.')+
      admin.menu(p)+
      (prefs['signup.free']?row('register','agency','Créer mon compte de direction','La nomination par la plateforme reste nécessaire.'):note('Les nouvelles inscriptions sont fermées.')):'')+
    p.memberships.map(m=>'<div class="member">'+I('agency',20)+'<div><b>'+esc(m.name)+'</b><small>'+esc(roles[kind(m.role)])+' · '+(m.active&&m.permissions.length?'Accès en vigueur':'Accès restreint')+'</small></div></div>').join('')+
    p.nominations.map(n=>row('nomination','agency','Proposition de direction','Agence nº '+n.agency,n.id)).join('')+
    (p.phone?row('number','mobile',p.phone.phone,level):'')+
    (!p.ii?((!p.phone&&prefs['signup.phone']&&(p.account||signupOpen())?row('signup','mobile','Associer un numéro d’essai'):'')+row('code','key','Utiliser un code',p.account?'Rejoindre une agence':'Invitation ou rattachement')):'')+
    (kind(p.access)==='sponsored'?note('Votre agence d’origine peut rattacher ce compte tant qu’il n’a pas de moyen de secours personnel.'):'')+
    (p.account&&!p.account.recoveryReady&&kind(p.access)!=='sponsored'?note('Pensez à ajouter un moyen de secours indépendant pour ne pas perdre votre accès.','warn'):'')+'</section>';
  const side='<section class="paper dash"><h2>Accès et sécurité</h2>'+teamUI.menu(p)+rights.menu(p)+
    row('principal','shield','Mon identifiant public','Valable pour cette interface d’essai')+
    row('lock','exit','Se déconnecter','Fermer cet espace sur cet appareil')+'</section>';
  return heading('Mon espace')+'<div class="two">'+main+side+'</div><div class="center-actions">'+link('refresh','Actualiser mes accès')+'</div>';
}
function nomination(id){
  const n=person?.nominations.find(n=>String(n.id)===id);
  check(n&&person.ii,'Proposition indisponible.');
  plan={nomination:n.id};
  dialog('Proposition de direction','<p>Le registre propose la direction de l’agence nº '+esc(n.agency)+' à votre compte nº '+esc(n.candidate)+'. Vérifiez ces deux numéros avant toute décision.</p>'+
    (person.account.recoveryReady?'':note('Un moyen de secours indépendant est obligatoire pour accepter.','warn'))+
    '<label>Votre décision<select name="decision" required><option value="">Choisir</option>'+(person.account.recoveryReady?'<option value="acceptChief">Accepter la direction</option>':'')+'<option value="declineChief">Refuser la proposition</option></select></label>','nomination','Confirmer ma décision');
}
function quota(){
  const id='lbk8-aide-'+new Date().toISOString().slice(0,10);
  try{return {id,used:Number(localStorage.getItem(id)||'0')}}catch{return {id,used:Infinity}}
}
function help(){
  const prompts=[...(!person&&(!enabled||signupOpen())?['Comment m’inscrire ?']:[]),'Trouver une agence',person?'Mon accès':'J’ai un code','Préparer le départ'];
  const full=enabled&&visitor()&&quota().used>=prefs['assistant.visitorDaily'];
  return '<div class="narrow">'+heading(assistanceLabel,'Aide guidée sur Labbayk')+
    '<section class="paper chat"><div class="bubbles" aria-live="polite"><div class="answer">'+symbol('stars')+
    '<div>Bonjour ! Je peux vous aider à '+(visitor()?'découvrir les agences ou à ouvrir votre espace.':'comprendre votre accès et à préparer votre voyage.')+'</div></div>'+
    conversation.map(([q,t,a,l])=>'<div class="mine">'+esc(q)+'</div><div class="answer">'+symbol('stars')+'<div>'+esc(t)+(a?'<div>'+link(a,l)+'</div>':'')+'</div></div>').join('')+'</div>'+
    (full?note('L’aide aux visiteurs est indisponible sur ce navigateur pour aujourd’hui.')+link('agencies','Voir les agences'):
    '<div class="chips">'+prompts.map(t=>btn('ask',esc(t),'chip',t)).join('')+'</div><form id="askForm" class="askbox" autocomplete="off"><input maxlength="160" name="question" placeholder="Votre question sur Labbayk" aria-label="Votre question" required><button class="btn" type="submit" aria-label="Envoyer">'+I('send',20)+'</button></form>')+
    '<small>Réponses par règles locales. Aucun modèle externe connecté. Ne saisissez aucun code ni renseignement personnel. Vous confirmez chaque action.</small></section></div>';
}
async function ask(q){
  q=q.trim();check(q&&q.length<=160,'Écrivez une courte question sur Labbayk.');
  check(!/\d|@|\b[A-HJ-NP-Z]{8}\b/.test(q),'Gardez vos codes et vos données personnelles confidentiels.');
  if(enabled){
    const t=epoch;await configure();await setPerson(await inspect(),t);
    if(!helpOpen()){conversation=[];await refresh('home');return say('L’aide est fermée aux visiteurs.')}
    if(visitor()){
      const {used,id}=quota();
      if(used>=prefs['assistant.visitorDaily'])return show('assistant',help());
      try{localStorage.setItem(id,String(used+1))}catch{throw error('storage','Compteur de questions indisponible.')}
    }
  }
  const text=q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  let a;
  if(/inscri|compte|connexion/.test(text))a=person?['Consultez votre espace pour gérer vos accès.','account','Mon espace']:
    !enabled?[waiting,'account','Modes de connexion']:
    signupOpen()?['Choisissez un numéro d’essai, puis un code secret de '+prefs['pin.minDigits']+' chiffres pour protéger la clé de ce navigateur.','signup','Créer mon compte']:
    ['Les inscriptions par numéro sont fermées. Vous pouvez vous connecter si vous avez déjà un accès.','account','Se connecter'];
  else if(/acces|equipe|secours|perdu|appareil|telephone/.test(text))a=person?
    [person.admin?'Le registre vous donne accès aux réglages du propriétaire.':person.account?.recoveryReady?'Votre compte dispose d’un moyen de secours indépendant.':'Consultez la rubrique Accès et sécurité. Pour un appareil perdu, contactez votre agence d’origine si elle peut encore vous rattacher.','account','Mon espace']:
    ['Un code d’invitation, de rattachement ou d’ajout d’appareil se saisit depuis l’accueil.','code','J’ai un code'];
  else if(/code|invitation/.test(text))a=person?.ii?['Les actions disponibles dépendent de vos droits dans chaque agence.','account','Mes accès']:
    ['Un code d’accès comporte huit caractères et sert une seule fois. Gardez votre code secret pour vous.','code','Utiliser un code'];
  else if(/agence|trouv|prix/.test(text))a=browseClosed()?
    [prefs['signup.free']?'La visite libre est fermée. Inscrivez-vous ou connectez-vous.':'La visite libre et les inscriptions sont fermées. Connectez-vous si vous avez déjà un compte, ou utilisez un code.','account','Accéder à mon espace']:
    ['Vous pouvez rechercher une agence par son nom ou sa ville et consulter sa fiche.','agencies','Voir les agences'];
  else if(/pays|depart|voyage|hajj|omra|visa/.test(text))a=['Notre guide vous aide à préparer les questions à poser à une agence avant le départ.','countries','Guide par pays'];
  else a=['Je peux vous guider sur les agences, l’inscription et les accès à Labbayk. Choisissez l’un des sujets proposés.'];
  conversation=[...conversation.slice(-3),[q,...a]];
  show('assistant',help());$('.bubbles').scrollTop=$('.bubbles').scrollHeight;
}
async function action(k,v){
  if(k==='close'){const pending=refreshWhenClosed;close();if(pending&&enabled&&ready)return refresh();return}
  if(k==='lock')return finish('Espace fermé.');
  if(k==='reload'&&version&&!modal.open){
    if(vault.status().pending)return say('Terminez la vérification en attente avant de recharger.');
    return dialog('Recharger l’application ?',
      '<p>Votre session se fermera et les saisies non enregistrées seront perdues. Vos accès enregistrés dans ce navigateur seront conservés.</p>'+
      mainBtn('close','Annuler','','','light'),'reload','Recharger');
  }
  if(k==='refresh')return refresh();
  if(k==='home'){conversation=[];search='';return refresh('home')}
  if(k==='account')return person?refresh('account'):access();
  if(k==='display'&&isCurrent(person))return openDisplay(dialog,displayId);
  if(k==='countries')return countries();
  if(k==='guide')return guide(v);
  if(k==='agencies'){search='';offset=0n;return refresh('agencies')}
  if(k==='agency')return details(v);
  if(k==='next'||k==='prev'){offset+=k==='next'?12n:-12n;if(offset<0n)offset=0n;return refresh('agencies')}
  if(k==='assistant')return refresh('assistant');
  if(k==='ask')return ask(v);
  if(k==='signup')return signup();
  if(k==='code')return enterCode();
  if(k==='identify'&&enabled&&!person&&!ready){
    close();
    const principal=await signInII(true);
    return dialog('Mon identifiant d’essai','<code class="key-id" dir="ltr">'+esc(principal)+'</code>'+
      note('Cet identifiant public est propre à cette application. Aucun compte ni droit de gestion n’a été créé.')+mainBtn('close','Fermer'));
  }
  check(ready&&enabled,offline());
  if(k==='unlock')return unlock();
  if(k==='forgot'&&!person&&vault.status().exists)return codes.forgot();
  if(k==='resume'&&!person&&vault.status().pending)return codes.resume();
  if(k==='forgot-pending'&&!person&&modal.querySelector('#resume'))return codes.abandonPrompt();
  if(k==='discard'&&!person&&vault.status().provisional)return codes.discardPrompt();
  if(k==='ii'&&!person){
    close();conversation=[];await signInII();return refresh('account');
  }
  check(person&&session()?.principal===person.principal,closedMessage);
  if(k==='principal')return dialog('Mon identifiant public','<p>Identifiant de connexion propre à cette interface d’essai.</p><code class="key-id" dir="ltr">'+esc(person.principal)+'</code>'+
    note('Seul le registre accorde les droits. Ne communiquez jamais votre phrase de récupération ni votre code secret.')+mainBtn('close','Fermer'));
  if(k==='number'&&person.phone)return dialog('Mon numéro d’essai','<h3>'+esc(person.phone.phone)+'</h3>'+
    note(kind(person.phone.level)==='declared'?'Numéro non confirmé. Vous pouvez utiliser votre compte. Si votre agence le permet, indiquez-lui en privé votre numéro fictif et votre compte nº '+person.account.id+'.':'Statut enregistré par le registre.')+
    (!person.ii&&prefs['signup.phone']?mainBtn('signup','Changer de numéro','edit'):''));
  if(k==='register'&&person.ii&&!person.account&&!person.admin)return dialog('Créer mon compte de direction',note('Cette identité ne pourra plus accepter l’administration du registre ni servir de secours. La direction doit être attribuée séparément par la plateforme.','warn'),'register','Créer le compte');
  if(k==='nomination')return nomination(v);
  if(k==='settings'&&person.admin)return refresh('settings');
  if(k.startsWith('rights-'))return rights.action(k,v,person);
  if(k.startsWith('adm-'))return admin.action(k,v,person);
  if(k.startsWith('team-'))return teamUI.action(k,v,person);
  if(k.startsWith('cfg-'))return owner.action(k,v,person);
}
async function submit(id,fd){
  if(id==='reload'&&version){
    check(!vault.status().pending,'Terminez la vérification en attente avant de recharger.');
    location.reload();
    return;
  }
  if(id==='displayForm'){
    check(isCurrent(person),closedMessage);
    const choice={size:fd.get('size'),font:fd.get('font')};
    const saved=fd.get('defaults')==='yes'?resetDisplay(displayId):saveDisplay(displayId,choice);
    check(saved,'Enregistrement impossible. Vérifiez le stockage de ce navigateur.');
    paintDisplay(document.documentElement,readDisplay(displayId));
    close();say('Préférences enregistrées sur cet appareil.');return;
  }
  if(id==='find'){search=String(fd.get('q')||'').trim().slice(0,70);offset=0n;return refresh('agencies')}
  if(id==='askForm')return ask(String(fd.get('question')||''));
  check(ready&&enabled,offline());
  if(id==='unlock'){
    await vault.unlock(fd.get('pin'));close();conversation=[];
    await connectDevice(vault.identity());return refresh('account');
  }
  if(id==='phone'){
    const value=String(fd.get('prefix'))+String(fd.get('end'));
    check(testNumber(value),'Utilisez un numéro d’essai.');
    return confirmDevice({method:'declarePhone',value});
  }
  if(id==='resume'&&!person)return codes.continueWith(fd.get('pin'));
  if(id==='replace'&&!person)return codes.replace();
  if(id==='abandon'&&!person&&modal.querySelector('#abandon'))return codes.abandon(fd);
  if(id==='discard'&&!person)return codes.discard();
  if(id==='entry'||id==='relink'||id==='retry'){
    const value=String(fd.get('code')).replace(/[\s-]/g,'').toUpperCase();
    check(/^[A-HJ-NP-Z2-9]{8}$/.test(value),'Entrez huit caractères. '+codeHint);
    if(id==='retry'&&!person)return codes.resend(value);
    const expected=id==='relink'?String(fd.get('expected')):'';
    if(id==='relink')check(!person&&vault.status().exists&&/^[1-9][0-9]{0,4}$/.test(expected)&&Number(expected)<=20000,'Vérifiez le numéro de compte indiqué par votre chef.');
    return confirmDevice({method:'redeem',value,expected});
  }
  if(id==='accept'){conversation=[];return commitDevice(fd)}
  check(person&&session()?.principal===person.principal,closedMessage);
  if(id==='register'&&person.ii&&!person.account&&!person.admin){
    close();
    const principal=person.principal;
    await configure();
    check(session()?.principal===principal && person?.ii && !person.account && !person.admin,closedMessage);
    if(!prefs['signup.free']){await refresh('account');return say('Inscription fermée. Aucun compte créé.')}
    await write('register');return refresh('account');
  }
  if(id==='nomination'&&person.ii){
    const decision=fd.get('decision'),n=plan?.nomination;
    check(n&&['acceptChief','declineChief'].includes(decision),'Choisissez votre décision.');
    close();await write(decision,n);return refresh('account');
  }
  if(id.startsWith('rights-'))return rights.submit(id,fd,person);
  if(id.startsWith('adm-'))return admin.submit(id,fd,person);
  if(id.startsWith('cfg-'))return owner.submit(id,fd,person);
  if(id.startsWith('team-'))return teamUI.submit(id,fd,person);
}
async function run(fn){
  if(busy)return;
  const t=epoch;busy=true;document.body.setAttribute('aria-busy','true');
  try{await fn()}
  catch(e){
    if(t!==epoch)return;
    const safe=e?.constructor===Error&&typeof e.code==='string';
    const msg=safe?e.message:'Connexion interrompue. Actualisez la page et vérifiez le résultat de toute opération en cours.';
    if(!safe||['expired','locked','unauthenticated','changed','contract','network','unknown','ii','unavailable','forbidden','stale'].includes(e.code)||
        (!person&&vault.status().unlocked)){
      ready=false;prefs=null;
      finish(msg);
    }else if(modal.open&&$('#error')){
      const box=$('#error');box.textContent=msg;box.hidden=false;
      box.scrollIntoView({block:'nearest'});
    }else say(msg);
  }finally{busy=false;document.body.removeAttribute('aria-busy')}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');if(!b||b.disabled)return;
  if(b.dataset.act==='lock')return finish('Espace fermé.');
  run(()=>action(b.dataset.act,b.dataset.v));
});
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target;run(()=>submit(f.id,new FormData(f)))});
if(self===top){
  paintDisplay(document.documentElement,readDisplay(null));
  show('home',home());
  installPrivacy(enabled,()=>{version?.start();if(enabled)run(async()=>{await vault.init();await refresh('home')})});
}else app.textContent='Ouvrez Labbayk directement dans son propre onglet.';
