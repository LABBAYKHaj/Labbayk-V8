// Saisie du vendeur uniquement. Ni DOM ni objet de session dans la copie.
// L'ordre des valeurs est contrôlé après reconstruction du formulaire courant.
const noms=new Set(('name city distance lat lon about title kind rubric tier departure return '+
  'depositXaf optionLabel makkah madinah bedsMax beds priceXaf ticket lodging visa transport').split(' '));
const champs=form=>[...form.querySelectorAll('input[name],textarea[name],select[name]')];
const options=form=>[...form.querySelectorAll('.offer-option')];
const tarifs=box=>box.querySelectorAll('.offer-rate').length;
const details=form=>[...form.querySelectorAll('details')];

// Même référence que newRecord, contrôlée avec le compte et la session.
export function cleCreation(page,seller){
  const method=page==='offre-saisie'?'createOffer':page==='offre-hotel'?'createHotel':null;
  const kind=seller&&Object.keys(seller)[0];
  if(!method||!['agency','provider'].includes(kind)||typeof seller[kind]!=='bigint')return null;
  return method+'/'+kind+'/'+seller[kind];
}

export function repriseAutorisee(draft,page,seller,principal,snapshot){
  return !!draft.ref && draft.principal===principal && draft.account===snapshot.account &&
    draft.signature===snapshot.signature && draft.ref===cleCreation(page,seller);
}

// La confirmation d'une opération incertaine reste prioritaire, sans copie de ses champs.
export function saisieEnAttente(root,page,args,pending){
  const ref=cleCreation(page,args.seller);
  if(!ref||args.hotel||args.offer)return;
  if(pending.has(ref))return {ref,data:null};
  const data=retenir(root,page,args);
  if(data)return {ref,data};
}

function retenir(root,page,args){
  if(!args.seller||args.hotel||args.offer)return;
  const id=page==='offre-hotel'?'hotelForm':page==='offre-saisie'?'offerForm':null;
  const form=id&&root.querySelector('#'+id);
  if(!form)return;
  const fields=champs(form);
  if(fields.some(x=>!noms.has(x.name)||x.type==='file'||x.type==='password'))return;
  return {id,values:fields.map(x=>[x.name,x.value]),rates:options(form).map(tarifs),
    open:details(form).map(d=>d.open),scroll:window.scrollY};
}

export function restituer(root,draft){
  const form=root.querySelector('#'+draft.id);
  if(!form)return false;
  // Seuls les boutons locaux de structure sont utilisés. Aucune soumission.
  for(let i=1;i<draft.rates.length;i++)form.querySelector('button#addOption[type=button]')?.click();
  const boxes=options(form);
  if(boxes.length!==draft.rates.length)return false;
  for(const [i,box] of boxes.entries()){
    for(let j=1;j<draft.rates[i];j++)box.querySelector('button.addRate[type=button]')?.click();
    if(tarifs(box)!==draft.rates[i])return false;
  }
  const fields=champs(form);
  if(fields.length!==draft.values.length||details(form).length!==draft.open.length)return false;
  for(const [i,field] of fields.entries()){
    const [name,value]=draft.values[i];
    if(field.name!==name||field.type==='file'||field.type==='password')return false;
    field.value=value;
    // Un hôtel ou une rubrique peut avoir disparu. Ne jamais lui en substituer un autre.
    if(field.value!==value)return false;
  }
  form.querySelector('select[name=kind]')?.dispatchEvent(new Event('change'));
  if(fields.some((field,i)=>field.value!==draft.values[i][1]))return false;
  details(form).forEach((d,i)=>{d.open=draft.open[i]});
  window.scrollTo(0,draft.scroll);
  return true;
}
