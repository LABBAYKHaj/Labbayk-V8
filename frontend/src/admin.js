import {error} from './policy.js';

// T1-R2 ne révèle pas la proposition en attente. Le registre identifie le
// destinataire lors de l’acceptation, exclusivement à partir du signataire.
export function adminUI({read,write,dialog,say,refresh,esc,link,row,mainBtn,note,isCurrent}){
  let draft=null, serial=0;
  const clear=()=>{draft=null};
  const eligible=p=>p?.ii===true && p.admin===false && p.account===null &&
    typeof p.principal==='string' && !!p.principal && p.principal!=='2vxsx-fae';
  const invalid=()=>error('admin','Revenez à votre espace et vérifiez votre identité.');
  function menu(p){
    return eligible(p)?row('adm-open','shield','Accepter l’administration',
      'Uniquement si le transfert vers cette identité a déjà été proposé'):'';
  }
  function action(k,v,p){
    if(k!=='adm-open'||!eligible(p)||!isCurrent(p)||draft?.used)throw invalid();
    draft={profile:p,principal:p.principal,id:String(++serial),used:false};
    dialog('Transfert de l’administration',
      '<input type="hidden" name="request" value="'+draft.id+'">'+
      '<p>Vérifiez que le transfert du registre d’essai a été proposé à cet identifiant Internet Identity.</p>'+
      '<code dir="ltr" class="key-id">'+esc(p.principal)+'</code>'+
      note('Si le registre accepte, vous devenez son administrateur et l’administrateur actuel perd ce rôle. Les contrôleurs des canisters restent inchangés.','warn')+
      '<p>Les opérations de préparation doivent être terminées avant le transfert. Le registre vérifiera la proposition à la confirmation.</p>'+
      link('close','Annuler'),'adm-accept','Accepter l’administration');
  }
  async function submit(id,fd,p){
    const request=draft;
    const current=()=>request===draft && eligible(p) && request.profile===p &&
      request.principal===p.principal && isCurrent(p);
    if(id!=='adm-accept'||!request||request.used||!current()||fd.get('request')!==request.id)throw invalid();
    request.used=true;
    const uncertain=()=>dialog('Vérification indisponible',
      note('Le transfert n’est pas confirmé. Actualisez vos accès pour vérifier votre rôle sans renvoyer la demande.','warn')+
      mainBtn('account','Actualiser mes accès','rotate'));
    const refused=()=>dialog('Transfert refusé',
      note('Aucune proposition ne peut être acceptée avec cette identité. Vérifiez l’identifiant transmis à l’administrateur.')+
      mainBtn('account','Mon espace','user'));
    try{
      const admin=await read('myAdmin');
      if(!current())return;
      if(admin===true)return await refresh('account');
      if(admin!==false)throw invalid();
      try{
        await read('myAccount');
        if(current())refused();
        return;
      }catch(e){
        if(e?.code!=='notFound')throw e;
      }
      if(!current())return;
      // Une seule écriture par confirmation. Toute reprise vérifie le rôle en lecture.
      try{
        if(await write('acceptAdmin')!==true)throw error('unknown','Réponse inattendue.');
      }catch(e){
        if(!current())return;
        if(e?.code==='notFound'||e?.code==='forbidden')return refused();
        if(e?.code!=='unknown')throw e;
      }
      if(!current())return;
      const verified=await read('myAdmin');
      if(!current())return;
      if(verified!==true)return uncertain();
      await refresh('account');
      say('Votre rôle d’administrateur du registre est confirmé.');
    }catch(e){
      if(['locked','unauthenticated','expired'].includes(e?.code))throw e;
      if(current())uncertain();
      else if(request===draft)throw e;
    }finally{
      if(request===draft)clear();
    }
  }
  return {menu,action,submit,clear};
}
