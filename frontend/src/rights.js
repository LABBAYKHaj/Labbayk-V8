// Accès du personnel. La décision appartient au registre. Aucune décision
// du témoin ne peut être déduite de l'état présenté dans cet écran.
import {error} from './policy.js';
const label={sales:'Commercial',logistics:'Logistique',files:'Dossiers',accounting:'Comptabilité',readOnly:'Lecture seule'};
const states={active:'Active',suspended:'Suspendue',expired:'Expirée',pending:'En attente'};
const guard=(ok,msg='Les accès ont changé. Rouvrez la liste avant de continuer.')=>{
  if(!ok)throw error('rights',msg);
};
const bound=async(promise,ms)=>{
  let timer;
  try{
    return await Promise.race([promise,new Promise((_,fail)=>{
      timer=setTimeout(()=>fail(error('timeout','Délai de lecture dépassé.')),ms);
    })]);
  }finally{clearTimeout(timer)}
};
const ttl=55_000; // Borne d’attente de l’écran. La mesure A1 commence côté serveur.
export function rightsUI({read,write,dialog,row,note,kind,esc,link,mainBtn,isCurrent}){
  let serial=0,flow=null;
  function clear(){flow=null}
  const may=p=>p?.ii===true&&!!p.principal&&!!p.account&&!p.admin;
  const leads=m=>m?.active===true&&kind(m.role)==='chief'&&Object.hasOwn(states,kind(m.agencyState))&&
    m.permissions.some(x=>kind(x)==='readProfile')&&
    (kind(m.agencyState)!=='active'||m.permissions.some(x=>kind(x)==='manageTeam'));
  const mine=(f,p)=>!!f&&f===flow&&f.owner===p&&may(p)&&isCurrent(p);
  const valid=(f,p)=>guard(mine(f,p),'Cette session est terminée. Reconnectez-vous.');
  const operation=(agency,member)=>kind(agency.agencyState)==='active'?
    (member.active?'revokeMember':'restoreMember'):(member.active?'restrictMember':null);
  const heading=m=>'<div class="rights-agency"><b>'+esc(m.name)+'</b><small>Agence nº '+esc(m.agency)+' · '+states[kind(m.agencyState)]+'</small></div>';
  const description=x=>'Compte nº '+x.account+' · '+label[kind(x.role)];
  const summary=f=>heading(f.agency)+'<strong>'+esc(description(f.member))+'</strong>';
  const shown=(p,id)=>p.memberships.find(m=>String(m.agency)===id&&leads(m));
  function menu(p){
    return may(p)?p.memberships.filter(leads).map(m=>row('rights-open','shield','Droits du personnel',
      m.name+' · Agence nº '+m.agency+(kind(m.agencyState)==='active'?'':' · Retrait uniquement'),m.agency)).join(''):'';
  }
  // À chaque opération, relire l'agence et toutes les pages. Écarter deux
  // pages de versions différentes et toute équipe incomplète.
  async function snapshot(f,p){
    valid(f,p);
    const [account,all]=await Promise.all([read('myAccount'),read('myMemberships')]);
    valid(f,p);
    guard(account.id===p.account.id&&account.keys.some(x=>x.toText()===p.principal));
    const agency=all.find(x=>x.agency===f.id);
    guard(leads(agency));
    const people=new Map();
    let total,seq;
    do{
      valid(f,p);
      const page=await read('members',f.id,{offset:BigInt(people.size),limit:100n,role:[],activeOnly:false});
      valid(f,p);
      total??=page.total;seq??=page.changeSeq;
      guard(total===page.total&&total>=1n&&total<=200n&&seq===page.changeSeq&&typeof seq==='bigint'&&
        page.items.length>0&&page.items.length<=100);
      for(const m of page.items){
        guard(!people.has(m.account)&&typeof m.account==='bigint'&&m.account>0n&&m.version>0n&&
          typeof m.active==='boolean'&&(kind(m.role)==='chief'||Object.hasOwn(label,kind(m.role))));
        people.set(m.account,m);
      }
    }while(BigInt(people.size)<total);
    const chief=people.get(account.id);
    guard(BigInt(people.size)===total&&chief?.active&&kind(chief.role)==='chief');
    people.delete(account.id);
    guard(![...people.values()].some(x=>kind(x.role)==='chief'));
    return {agency,people};
  }
  function list(f){
    const active=kind(f.agency.agencyState)==='active';
    const entries=[...f.people.values()].map(m=>{
      const op=operation(f.agency,m);
      if(!op)return '<div class="rights-disabled"><b>'+esc(description(m))+'</b><small>Accès retiré · Rétablissement indisponible</small></div>';
      return row('rights-pick',m.active?'lock':'undo',description(m),m.active?'Accès actif · Retirer les droits':'Accès retiré · Rétablir les droits',m.account);
    });
    dialog('Droits du personnel',heading(f.agency)+
      (active?'':note('Seul le retrait est possible tant que cette agence est inactive.','warn'))+
      (entries.length?'<div class="rights-list">'+entries.join('')+'</div>':note('Cette agence ne compte aucun autre membre.')));
  }
  function unavailable(f,why){
    f.step='uncertain';
    dialog('Vérification indisponible',summary(f)+note(why,'warn')+
      '<p>Relisez l’état du compte avant toute nouvelle décision. La vérification ne relance aucune modification.</p>'+
      mainBtn('rights-check','Vérifier dans le registre','rotate')+link('close','Fermer'));
  }
  async function verify(f,p,ms){
    valid(f,p);f.step='checking';
    let result;
    try{result=await bound(snapshot(f,p),ms)}
    catch(e){
      if(!mine(f,p))return;
      if(e?.code==='locked'||e?.code==='unauthenticated')throw e;
      return unavailable(f,'Le registre ne permet pas de confirmer le résultat pour ce compte.');
    }
    valid(f,p);
    const now=result.people.get(f.member.account);
    const expected=f.member.version+1n;
    // Après confirmation perdue, on ne prouve que l'état observé. Ne pas
    // attribuer une écriture concurrente au clic de cette personne.
    if(!now||now.version!==expected||now.active!==f.restore||now.since!==f.member.since||
      kind(now.role)!==kind(f.member.role)){
      return unavailable(f,'L’état relu ne correspond pas à la version attendue. Actualisez la liste du personnel.');
    }
    f.step='done';
    const text=f.restore?'Le registre indique que ce compte est de nouveau actif.':'Le registre indique que ce compte est inactif dans cette agence.';
    dialog(f.restore?'Rétablissement confirmé':'Retrait confirmé',summary(f)+
      '<p class="rights-result" role="status">'+esc(text)+'</p>'+
      (f.ack?'':'<small>État relu après une réponse manquante. L’auteur du changement ne peut pas être établi ici.</small>')+
      '<small>Version du membre · '+esc(now.version)+'</small>'+
      note('Cette confirmation concerne le registre. La vérification des autres services se fait séparément.')+
      mainBtn('rights-open','Actualiser la liste','rotate',f.id)+link('close','Terminer'));
  }
  async function action(k,v,p){
    guard(may(p)&&isCurrent(p));
    if(k==='rights-open'){
      const selected=shown(p,v);
      guard(selected);
      const f=flow={owner:p,id:selected.agency,step:'loading'};
      try{
        const data=await bound(snapshot(f,p),12_000);
        valid(f,p);Object.assign(f,data,{step:'list'});list(f);
      }catch(e){
        if(!mine(f,p))return;
        if(['forbidden','unauthenticated','locked'].includes(e?.code))throw e;
        clear();dialog('Vérification indisponible',note('Impossible de relire la direction et la liste complète du personnel. Aucune modification envoyée.','warn')+mainBtn('close','Fermer'));
      }
      return;
    }
    const f=flow;valid(f,p);
    if(k==='rights-check'&&f.step==='uncertain')return verify(f,p,12_000);
    guard(k==='rights-pick'&&f.step==='list'&&/^[1-9]\d{0,26}$/.test(v));
    const m=f.people.get(BigInt(v));
    guard(m&&m.account!==p.account.id&&kind(m.role)!=='chief');
    const method=operation(f.agency,m);
    guard(method);
    Object.assign(f,{member:m,restore:!m.active,method,step:'review',token:String(++serial)});
    const warning=f.restore?'Ce compte retrouvera les droits de son rôle dans cette agence.':
      'Ce compte perdra ses droits dans cette agence, y compris sur ses appareils déjà connectés. Son compte personnel sera conservé.';
    dialog(f.restore?'Rétablir les droits ?':'Retirer les droits ?',
      '<input type="hidden" name="request" value="'+f.token+'">'+summary(f)+
      note(warning,f.restore?'':'warn')+link('close','Annuler'),
      'rights-confirm',f.restore?'Confirmer le rétablissement':'Confirmer le retrait');
  }
  async function submit(id,fd,p){
    const f=flow;valid(f,p);
    guard(id==='rights-confirm'&&f.step==='review'&&fd.get('request')===f.token);
    f.step='preflight';
    let data;
    try{data=await bound(snapshot(f,p),12_000)}
    catch(e){
      if(!mine(f,p))return;
      if(['forbidden','unauthenticated','locked'].includes(e?.code))throw e;
      clear();return dialog('Vérification indisponible',note('La vérification préalable a échoué. Aucune modification envoyée.','warn')+mainBtn('close','Fermer'));
    }
    valid(f,p);
    const m=data.people.get(f.member.account);
    if(!m||m.version!==f.member.version||m.since!==f.member.since||kind(m.role)!==kind(f.member.role)||
      m.active!==f.member.active||data.agency.name!==f.agency.name||operation(data.agency,m)!==f.method){
      clear();return dialog('La situation a changé',note('Aucune modification envoyée. Relisez les droits avant de confirmer.','warn')+mainBtn('close','Fermer'));
    }
    f.step='sent';
    dialog(f.restore?'Rétablissement demandé':'Retrait demandé',summary(f)+
      '<p class="rights-pending" role="status">Envoi au registre et vérification en cours…</p>');
    const start=performance.now();
    try{
      const version=await bound(write(f.method,f.id,m.account,m.version),ttl);
      valid(f,p);
      if(version!==m.version+1n)return unavailable(f,'La réponse du registre indique une version inattendue.');
      f.ack=true;
    }catch(e){
      if(!mine(f,p))return;
      if(['locked','unauthenticated'].includes(e?.code))throw e;
      if(['stale','conflict','notFound','notOperational','suspended','forbidden','invalid','limit','recoveryRequired'].includes(e?.code)){
        clear();return dialog('Demande refusée',note('Le registre a refusé la modification. Actualisez la liste et vérifiez les droits de direction.','warn')+mainBtn('close','Fermer'));
      }
      return unavailable(f,'Confirmation non reçue. La demande a pu être enregistrée.');
    }
    const left=ttl-(performance.now()-start);
    if(left<=0)return unavailable(f,'La relecture n’a pas abouti dans le délai d’attente.');
    return verify(f,p,left);
  }
  return {menu,action,submit,clear};
}
