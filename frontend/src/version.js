// Seul le paquet connecté D4 inclut l’identifiant et son image publique.
// La comparaison sert à prévenir le visiteur, jamais à lui accorder un droit.
export function readVersion(pixels){
  if(pixels.length!==16*8*4)return null;
  let id='';
  for(let y=0;y<8;y++){
    let row=0;
    for(let x=0;x<16;x++){
      const i=(y*16+x)*4, v=pixels[i];
      if((v!==0&&v!==255)||pixels[i+1]!==v||pixels[i+2]!==v||pixels[i+3]!==255)return null;
      row=2*row+(v===255?1:0);
    }
    if((row>>8)+(row&255)!==255)return null;
    id+=(row>>8).toString(16).padStart(2,'0');
  }
  return id;
}

function loadVersion(){
  return new Promise(resolve=>{
    const image=new Image();
    const timer=setTimeout(()=>finish(null),8000);
    function finish(id){
      clearTimeout(timer);
      image.onload=image.onerror=null;
      resolve(id);
    }
    image.onerror=()=>finish(null);
    image.onload=()=>{
      if(image.naturalWidth!==16||image.naturalHeight!==8)return finish(null);
      try{
        const canvas=document.createElement('canvas');
        canvas.width=16;
        canvas.height=8;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(image,0,0);
        finish(readVersion(ctx.getImageData(0,0,16,8).data));
      }catch{finish(null)}
    };
    image.referrerPolicy='no-referrer';
    image.src='/version.png?t='+Date.now();
  });
}

export function versionUI(enabled){
  const id=document.querySelector('meta[name="labbayk-version"]')?.content;
  if(!enabled||!/^[0-9a-f]{16}$/.test(id))return null;
  let state='checking', running=false;
  const labels={
    checking:'Vérification en cours…',same:'À jour',
    unknown:'Vérification indisponible',different:'Mise à jour disponible'
  };
  // Ne remplacer ni le contenu de la page ni un formulaire pendant une saisie.
  function paint(){
    const status=document.getElementById('version-status');
    if(!status)return;
    status.textContent='Version '+id.slice(0,8)+' · '+labels[state];
    document.getElementById('version-alert').hidden=state!=='different';
    document.getElementById('version-reload').hidden=state==='different';
  }
  async function check(){
    if(running||document.hidden||document.getElementById('confidentialite'))return;
    running=true;
    state='checking';
    paint();
    try{
      const current=await loadVersion();
      state=!current?'unknown':current===id?'same':'different';
    }catch{state='unknown'}
    finally{running=false;paint()}
  }
  function start(){
    check();
    document.addEventListener('visibilitychange',check);
    window.addEventListener('pageshow',event=>{if(event.persisted)check()});
    window.addEventListener('online',check);
  }
  return {start,paint};
}
