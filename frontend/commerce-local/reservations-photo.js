// Uniquement des images décodées et réduites dans le navigateur. Aucune écriture à la sélection.
const types=['image/jpeg','image/png','image/webp'];
function image(out,url,alt){
  const img=new Image();
  img.alt=alt;
  img.width=360;
  img.src=url;
  out.replaceChildren(img);
}
export function preparePhoto(ui,form,max){
  const input=form.elements.photo,preview=form.querySelector('[data-preview]');
  const save=form.querySelector('[type=submit]');
  let bytes=null,attempt=0;
  const current=n=>n===attempt&&form.isConnected&&ui.current();
  input.onchange=async()=>{
    const n=++attempt,file=input.files[0];
    bytes=null;
    save.disabled=true;
    preview.textContent=file?'Préparation de l’image…':'';
    if(!file)return;
    let bitmap;
    try{
      if(!types.includes(file.type))throw Error();
      bitmap=await createImageBitmap(file);
      if(!current(n))return;
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      for(let limit=1440;limit>=300;limit=Math.floor(limit*.8)){
        const scale=Math.min(1,limit/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));
        canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
        const url=canvas.toDataURL('image/jpeg',.83);
        if(!url.startsWith('data:image/jpeg;base64,'))throw Error();
        const raw=atob(url.split(',')[1]);
        if(raw.length<=max){
          bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
          image(preview,url,'Aperçu de la preuve à envoyer');
          save.disabled=false;
          return;
        }
      }
      throw Error();
    }catch{
      if(current(n)){
        input.value='';
        preview.textContent='Photo inutilisable. Choisissez une image JPEG, PNG ou WebP lisible et plus légère.';
      }
    }finally{bitmap?.close()}
  };
  save.disabled=true;
  return ()=>{
    if(!bytes||!input.files.length)throw Error('Choisissez une photo et vérifiez son aperçu.');
    return bytes;
  };
}
export async function showProof(ui,id){
  const out=ui.root.querySelector('#photoProof');
  out.replaceChildren();
  const {mime,data}=await ui.call('proof',id);
  if(!ui.current()||!out.isConnected)return;
  if(!types.includes(mime)||!data.length||data.length>1000000)throw Error('Preuve illisible.');
  let binary='';
  for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.slice(i,i+8192));
  image(out,'data:'+mime+';base64,'+btoa(binary),'Preuve jointe au dossier');
}
