// Formulaires du vendeur. Une seule écriture par validation, y compris pour les places.
// Une clé de création ne sert qu’au même contenu, au même appelant et au même vendeur.
const kindOf = v => Object.keys(v)[0];
const optional = (s,convert=BigInt) => s==='' ? [] : [convert(s)];
const iso = day => day==null?'':String(day).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');
const readDay = s => optional(s,v=>Number(v.replaceAll('-','')));
const value = (box,name) => box.querySelector('[name="'+name+'"]').value.trim();
const fail = message => {throw Object.assign(new Error(message),{code:'form'})};
const text = (box,name,limit,required=false) => {
  const s=value(box,name);
  if(required&&!s)fail('Renseignez les champs obligatoires.');
  if([...s].length>limit)fail('Texte trop long. La limite de ce champ est de '+limit+' caractères.');
  return s;
};
const amount = (name,label,val='',min=1,max=1000000000,required='') =>
  '<label>'+label+'<input type="number" inputmode="numeric" name="'+name+'" min="'+min+'" max="'+max+'" value="'+val+'" '+required+'></label>';

function newRecord(ui,method){
  const {seller,pending,call,back}=ui;
  const ref=method+'/'+kindOf(seller)+'/'+seller[kindOf(seller)];
  const existing=pending.get(ref);
  const submit=async(input,token)=>{
    // Conserver la clé aussi si le compte reste ouvert mais que la vue expire avant la réponse.
    pending.set(ref,{token,input});
    let id;
    try{
      id=await call(method,seller,token,input);
    }catch(err){
      if(ui.current()&&['invalid','conflict','limit'].includes(err.code))pending.delete(ref);
      throw err;
    }
    if(!ui.current())return;
    pending.delete(ref);
    await back(method==='createOffer'?id:undefined);
  };
  if(existing){
    const title=ui.esc(existing.input.title??existing.input.name);
    ui.show(ui.nav+ui.form('<h3>Confirmation non reçue</h3><p>Vérifiez « '+title+
      ' » dans votre liste. Ce renvoi reprend la même clé et les mêmes renseignements. Il peut créer la fiche si la demande précédente n’a pas abouti.</p>'+
      '<label><input type="checkbox" required> J’ai vérifié la liste et je veux confirmer cette création.</label>',
      'Reprendre la même demande',()=>submit(existing.input,existing.token)));
    return null;
  }
  const token=ui.key();
  return async input=>{
    if(pending.has(ref))fail('Confirmation incertaine. Relisez la liste, puis rouvrez le formulaire.');
    await submit(input,token);
  };
}

export function hotelEditor(ui,h) {
  const {esc:e,cities,select,show,nav,form,seller}=ui;
  const create=h?null:newRecord(ui,'createHotel');
  if(!h&&!create)return;
  const gps=h?.gps[0];
  const coordinate=(name,title,current,max)=>'<label>'+title+'<input name="'+name+'" type="number" step="0.000001" min="-'+max+
    '" max="'+max+'" value="'+(current==null?'':Number(current)/1e6)+'"></label>';
  show(nav+'<h3>'+(h?'Modifier l’hôtel':'Ajouter un hôtel')+'</h3>'+
    form('<label>Nom<input name="name" required value="'+e(h?.name??'')+'"></label>'+
      select('Ville','city',cities,h?kindOf(h.city):'makkah')+
      amount('distance','Distance déclarée (m)',!gps&&h?.distanceM.length?h.distanceM[0]:'',0,100000)+
      '<details '+(gps?'open':'')+'><summary>Coordonnées GPS de test</summary><p>La distance calculée par le service remplace la distance déclarée.</p>'+
      coordinate('lat','Latitude',gps?.latE6,90)+coordinate('lon','Longitude',gps?.lonE6,180)+'</details>'+
      '<label>Description<textarea name="about">'+e(h?.about??'')+'</textarea></label>','Enregistrer',async f=>{
        const lat=value(f,'lat'),lon=value(f,'lon');
        if(!!lat!==!!lon)fail('Indiquez les deux coordonnées ou laissez les deux champs vides.');
        const e6=s=>BigInt(Math.round(Number(s)*1e6));
        const input={name:text(f,'name',120,true),about:text(f,'about',1000),city:ui.variant(value(f,'city')),
          gps:lat?[{latE6:e6(lat),lonE6:e6(lon)}]:[],declaredDistanceM:lat?[]:optional(value(f,'distance'))};
        if(!h)return create(input);
        await ui.call('updateHotel',h.id,h.version,input);
        await ui.go('offre-hotels',{seller});
      },'id="hotelForm"'));
}

// Les photos sont redessinées pour écarter les métadonnées du fichier d’origine.
export async function hotelImage(file,limit){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))fail('Choisissez une photo JPEG, PNG ou WebP.');
  const image=await createImageBitmap(file).catch(()=>fail('Impossible de lire cette photo.'));
  try{
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    for(let size=1400;size>=90;size=Math.floor(size*.7)){
      const scale=Math.min(1,size/Math.max(image.width,image.height));
      canvas.width=Math.max(1,Math.round(image.width*scale));
      canvas.height=Math.max(1,Math.round(image.height*scale));
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.82));
      if(blob&&blob.size<=limit)return new Uint8Array(await blob.arrayBuffer());
    }
    fail('Cette photo reste trop lourde pour la limite fixée.');
  }finally{image.close()}
}

const components=['ticket','lodging','visa','transport'];
function readPrice(ui,box){
  const priceXaf=BigInt(value(box,'priceXaf'));
  const beds=optional(value(box,'beds'),Number);
  const breakdown=components.flatMap(key=>optional(value(box,key),v=>({rubric:ui.variant(key),amountXaf:BigInt(v)})));
  if(breakdown.length && breakdown.reduce((s,line)=>s+line.amountXaf,0n)!==priceXaf)
    fail('La somme des rubriques doit correspondre au prix par personne.');
  return {beds,priceXaf,breakdown};
}

function readOffer(ui,form,ids) {
  const kind=value(form,'kind'), rubric=value(form,'rubric');
  const options=[...form.querySelectorAll('.offer-option')].map(box=>{
    const prices=[...box.querySelectorAll('.offer-rate')].map(el=>readPrice(ui,el));
    if(prices.length>1&&prices.some(line=>!line.beds.length))fail('Choisissez un nombre de lits pour chaque tarif.');
    if(new Set(prices.map(line=>line.beds[0])).size!==prices.length)fail('Une chambre ne peut avoir qu’un seul tarif par option.');
    const hotels=['makkah','madinah'].flatMap(city=>optional(value(box,city)));
    return {id:optional(ids.get(box)??''),hotels,optionLabel:text(box,'optionLabel',120),bedsMax:optional(value(box,'bedsMax'),Number),prices};
  });
  const departure=readDay(value(form,'departure')),arrival=readDay(value(form,'return'));
  if(departure.length&&arrival.length&&departure[0]>=arrival[0])fail('Le retour doit suivre le départ.');
  return {title:text(form,'title',120,true),kind:ui.variant(kind),rubric:ui.variant(rubric),
    tier:kind==='hajj'?[ui.variant(value(form,'tier'))]:[],about:text(form,'about',4000),departure,return:arrival,
    depositXaf:optional(value(form,'depositXaf')),options};
}

export async function offerEditor(ui,hotels,o) {
  const {esc:e,form,select,nav,sheet,seller,rubrics}=ui;
  const create=o?null:newRecord(ui,'createOffer');
  if(!o&&!create)return;
  const settings=await ui.call('settings');
  const max=settings.find(s=>s.key==='options.max').value;
  const headings=Object.fromEntries(Object.entries(rubrics).filter(([key])=>sheet.profile.rubrics.some(r=>key in r)));
  if(o&&!(kindOf(o.rubric) in headings))fail('Votre agrément actuel ne couvre plus cette rubrique.');
  const kinds='agency' in seller ? {omra:'Omra',hajj:'Hajj'} : {omra:'Omra'};
  const date=(name,title,d)=>'<label>'+title+'<input type="date" name="'+name+
    '" min="2026-01-01" max="2100-12-31" value="'+iso(d?.[0])+'"></label>';
  const ids=new WeakMap();
  const root=ui.show(nav+'<h3>'+(o?'Modifier l’offre':'Créer une offre')+'</h3>'+
    (o?'':'<p class="offer-guide">Remplissez l’offre, puis choisissez <strong>Enregistrer le brouillon</strong>. Dans « Mes offres », vérifiez les places et appuyez sur <strong>Publier</strong> pour la rendre visible.</p>')+
    form('<label>Titre<input name="title" required value="'+e(o?.title??'')+'"></label>'+
      '<div class="grid">'+select('Voyage','kind',kinds,o?kindOf(o.kind):'omra')+
      select('Rubrique','rubric',headings,o?kindOf(o.rubric):'ticket')+
      select('Catégorie Hajj','tier',{ordinary:'Ordinaire',vip:'VIP'},o?.tier.length?kindOf(o.tier[0]):'ordinary')+
      date('departure','Départ',o?.departure)+date('return','Retour',o?.return)+'</div>'+
      '<label>Description<textarea name="about">'+e(o?.about??'')+'</textarea></label>'+
      amount('depositXaf','Acompte par personne (FCFA)',o?.depositXaf[0])+
      '<p id="conditions"></p><h4>Options de cette offre</h4>'+
      '<p id="optionHelp">Une option est une formule de la même offre. Elle peut avoir ses propres hôtels, chambres et tarifs. Une seule option suffit.</p>'+
      '<div id="options" class="stack"></div><button type="button" id="addOption" aria-describedby="optionHelp">Ajouter une option</button>',
      o?'Enregistrer les modifications':'Enregistrer le brouillon',async f=>{
        const input=readOffer(ui,f,ids);
        if(!o)return create(input);
        await ui.call('updateOffer',o.id,o.version,input);
        await ui.back();
      },'id="offerForm"'));
  if(!root)return;
  const editor=root.querySelector('#offerForm');
  const {kind,rubric,tier}=editor.elements;
  const conditions=()=>{
    const hajj=kind.value==='hajj';
    if(hajj)rubric.value='package';
    rubric.disabled=hajj;
    tier.parentElement.hidden=!hajj;
    const note=hajj?'Agrément Hajj, dates et un hôtel actif dans chaque ville pour chaque option.':
      rubric.value==='package'?'Dates et détail du prix par rubrique pour chaque tarif.':
      rubric.value==='lodging'?'Au moins un hôtel actif par option.':'Vérifiez le prix de chaque option.';
    editor.querySelector('#conditions').textContent='Pour publier, vérifiez les éléments suivants. '+note+
      ' Les places des nouveaux hôtels sont à renseigner dans « Mes offres ».';
  };
  kind.onchange=conditions;rubric.onchange=conditions;conditions();
  const options=editor.querySelector('#options');
  function numberOptions(){
    [...options.children].forEach((box,i)=>{
      box.querySelector('legend').textContent='Option '+(i+1);
      const remove=box.querySelector('.removeOption');
      remove.hidden=options.children.length===1;
      remove.setAttribute('aria-label','Retirer cette option (option '+(i+1)+')');
    });
  }
  function addRate(section,price){
    const list=section.querySelector('.rates');
    if(list.children.length>=7)return ui.notice('Sept tarifs au maximum par option.');
    const row=document.createElement('div');
    row.className='offer-rate stack';
    row.innerHTML='<div class="grid">'+select('Chambre','beds',{'':'Prix unique',...Object.fromEntries(Array.from({length:7},(_,i)=>[i+2,(i+2)+' lits']))},
      price?.beds[0]??'')+amount('priceXaf','Prix par personne (FCFA)',price?.priceXaf,1,1000000000,'required')+'</div>'+
      '<details '+(price?.breakdown.length?'open':'')+'><summary>Détail du prix par personne</summary><div class="grid">'+
      components.map(name=>amount(name,rubrics[name]+' (FCFA)',price?.breakdown.find(x=>name in x.rubric)?.amountXaf,0)).join('')+
      '</div></details><button type="button">Retirer ce tarif</button>';
    row.querySelector('button').onclick=()=>{
      if(list.children.length===1)return ui.notice('Conservez un tarif dans cette option.');
      row.remove();
    };
    list.append(row);
  }
  function addOption(option){
    if(!option&&options.children.length>=max)return ui.notice('Le nombre maximal d’options est atteint.');
    const pickHotel=city=>{
      const choices=hotels.filter(h=>city in h.city&&(h.active||option?.hotels.includes(h.id)));
      const selected=choices.find(h=>option?.hotels.includes(h.id));
      return select(ui.cities[city],city,{'':'Sans hôtel',...Object.fromEntries(choices.map(h=>[h.id,h.name+' · nº '+h.id+(h.active?'':' (inactif)')]))},selected?.id??'');
    };
    const box=document.createElement('fieldset');
    box.className='offer-option stack';
    if(option)ids.set(box,option.id);
    box.innerHTML='<legend></legend><button type="button" class="removeOption danger">Retirer cette option</button>'+
      '<label>Libellé<input name="optionLabel" value="'+e(option?.optionLabel??'')+'"></label>'+
      '<div class="grid">'+pickHotel('makkah')+pickHotel('madinah')+amount('bedsMax','Maximum de lits par chambre',option?.bedsMax[0],1,8)+'</div>'+
      '<div class="rates stack"></div><div class="row"><button type="button" class="addRate">Ajouter un tarif</button></div>';
    options.append(box);
    if(option?.prices.length)option.prices.forEach(p=>addRate(box,p));
    else addRate(box);
    box.querySelector('.addRate').onclick=()=>addRate(box);
    box.querySelector('.removeOption').onclick=()=>{
      if(options.children.length===1)return ui.notice('Conservez une option dans votre offre.');
      const sibling=box.nextElementSibling||box.previousElementSibling;
      box.remove();numberOptions();
      sibling.scrollIntoView({block:'start'});
    };
    numberOptions();
    return box;
  }
  editor.querySelector('#addOption').onclick=event=>{
    const box=addOption();
    if(event.isTrusted)box?.scrollIntoView({block:'start'});
  };
  if(o?.options.length)o.options.forEach(addOption);
  else addOption();
}
