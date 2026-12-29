// L'absence de préférence laisse la charte courante s'appliquer.
const sizes = {small:'Petit · 90 %', normal:'Standard · 100 %', large:'Grand · 115 %', xl:'Très grand · 130 %'};
const fonts = {original:'Labbayk', system:'Système du téléphone', serif:'Classique (sérif)'};
function valid(value){
  return value && Object.hasOwn(sizes,value.size) && Object.hasOwn(fonts,value.font)
    && typeof value.size==='string' && typeof value.font==='string';
}
export async function displayKey(person){
  if(!person?.principal)return null;
  try{
    const scope=person.account?.id!=null?'account:'+person.account.id:'identity:'+person.principal;
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('labbayk:display:'+scope));
    return 'labbayk.display.v1.'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
  }catch{return null}
}
export function readDisplay(key){
  try{
    const v=key && JSON.parse(localStorage.getItem(key));
    if(valid(v))return {size:v.size,font:v.font};
  }catch{/* Stockage désactivé ou entrée illisible. */}
  return {size:'normal',font:'original'};
}
export function saveDisplay(key,v){
  if(!key||!valid(v))return false;
  try{
    if(v.size==='normal'&&v.font==='original')localStorage.removeItem(key);
    else localStorage.setItem(key,JSON.stringify({size:v.size,font:v.font}));
    return true;
  }catch{return false}
}
export function paintDisplay(node,v){
  if(!valid(v))return;
  node.dataset.textSize=v.size;
  node.dataset.textFont=v.font;
}
export function openDisplay(dialog,value){
  const options=(items,current)=>Object.entries(items).map(([id,label])=>
    '<option value="'+id+'"'+(id===current?' selected':'')+'>'+label+'</option>').join('');
  dialog('Préférences d’affichage',
    '<div class="aa-sample" id="aa-sample"><strong>Mon espace</strong><br>Je prépare mon voyage.</div>'+
    '<label>Taille du texte<select name="size">'+options(sizes,value.size)+'</select></label>'+
    '<label>Police d’écriture<select name="font">'+options(fonts,value.font)+'</select></label>'+
    '<small>Ce choix reste dans ce navigateur pour votre compte.</small>'+
    '<button type="button" class="link" id="aa-reset">Revenir au style de Labbayk</button>',
    'displayForm','Enregistrer');
  const form=document.getElementById('displayForm');
  const preview=()=>paintDisplay(form.querySelector('#aa-sample'),Object.fromEntries(new FormData(form)));
  form.addEventListener('change',preview);
  form.querySelector('#aa-reset').onclick=()=>{
    form.elements.namedItem('size').value='normal';
    form.elements.namedItem('font').value='original';
    preview();
  };
  preview();
}
