// Les identifiants de voyageurs sont leurs indices stables, à partir de zéro.
const nom = (r,id) => r.travelers[Number(id)].name;
const hotelNom = (r,i) => r.snapshot.hotelNames[i] || 'Hôtel '+(i+1);
const sexe = t => 'man' in t.gender ? 'Homme' : 'Femme';
const vendu = f => 'sold' in f.status;
function verifierDossier(f,r){
  if(f.reservation!==r.id || f.code!==r.code || !Object.hasOwn(r.status,Object.keys(f.status)[0]))
    throw Error('Dossier modifié. Actualisez la réservation.');
}

function choixCouples(ui,f,r){
  const places=new Set(f.beds.map(b=>b.traveler));
  const fixes=f.couples.filter(c=>places.has(c.a)||places.has(c.b));
  const libres=f.couples.filter(c=>!fixes.includes(c));
  for(const c of fixes){places.add(c.a);places.add(c.b)}
  const disponibles=genre=>r.travelers.flatMap((t,i)=>
    !places.has(BigInt(i)) && genre in t.gender ? [BigInt(i)] : []);
  const hommes=disponibles('man'), femmes=disponibles('woman');
  const nombre=Math.min(r.couples-fixes.length,hommes.length,femmes.length);
  const aide='<p class="muted">Pour modifier un couple, demandez d’abord à l’agence de libérer tous ses lits, même ceux qui ne sont pas encore publiés.</p>';
  if(!nombre)return aide;
  const select=(titre,champ,liste,actuel)=>
    '<label>'+titre+'<select name="'+champ+'"><option value="">Aucun choix</option>'+
    liste.map(id=>'<option value="'+id+'"'+(actuel===id?' selected':'')+'>'+
      ui.esc(nom(r,id))+' · nº '+(id+1n)+'</option>').join('')+'</select></label>';
  let champs='<p>Videz les deux choix pour retirer un couple.</p>';
  for(let i=0;i<nombre;i++){
    const c=libres[i];
    const ids=c?[c.a,c.b]:[];
    champs+='<fieldset><legend>Couple '+(i+1)+'</legend><div class="grid">'+
      select('Homme','homme'+i,hommes,ids.find(id=>hommes.includes(id)))+
      select('Femme','femme'+i,femmes,ids.find(id=>femmes.includes(id)))+'</div></fieldset>';
  }
  return aide+ui.form('Enregistrer les couples',champs,async fd=>{
    const paires=[...fixes], choisis=new Set();
    for(let i=0;i<nombre;i++){
      const a=fd.get('homme'+i),b=fd.get('femme'+i);
      if(a===''&&b==='')continue;
      const h=hommes.find(id=>String(id)===a),w=femmes.find(id=>String(id)===b);
      if(h===undefined || w===undefined)throw Error('Choisissez deux voyageurs par couple.');
      if(choisis.has(h)||choisis.has(w))throw Error('Un voyageur ne peut figurer que dans un seul couple.');
      paires.push({a:h,b:w});choisis.add(h);choisis.add(w);
    }
    // Seul le service connaît aussi les lits non publiés. Son refus reste définitif.
    await ui.write('setCouples',r.id,f.couplesVersion,paires);
  });
}

export function couples(ui,file,reservation,vendeur){
  const f=file,r=reservation,e=ui.esc;
  verifierDossier(f,r);
  let contenu='';
  if(r.couples){
    const paires=f.couples.map(({a,b})=>'<li>'+e(nom(r,a))+' et '+e(nom(r,b))+'</li>').join('');
    contenu='<section class="card stack"><h3>Couples mariés</h3>'+
      (paires?'<ul>'+paires+'</ul>':'<p>Aucun couple désigné.</p>');
    if(!vendeur){
      const motif=ui.block(f.allowed.setCouples);
      contenu+=motif?'<p class="muted">'+e(motif)+'</p>':vendu(f)?choixCouples(ui,f,r):'';
    }
    contenu+='</section>';
  }
  if(vendeur || !r.hotels.length)return contenu;
  const lignes=f.beds.map(lit=>{
    const i=r.hotels.indexOf(lit.hotel);
    if(i<0)throw Error('Hôtel indisponible. Actualisez la réservation.');
    return '<li><strong>'+e(nom(r,lit.traveler))+'</strong> · '+e(hotelNom(r,i))+
      ' · '+e(lit.roomName)+' · lit '+e(lit.bed)+'</li>';
  });
  return contenu+'<section class="card"><h3>Mes lits publiés</h3>'+
    (lignes.length?'<ul>'+lignes.join('')+'</ul>':'<p>Aucun lit publié.</p>')+'</section>';
}

function saisieChambre(ui,r,hotel,m){
  const champs='<label>Nom de la chambre<input name="name" required value="'+ui.esc(m?.name??'')+'"></label>'+
    '<label>Nombre de lits<input type="number" name="beds" required min="1" max="8" value="'+(m?.beds??2)+'"></label>';
  return ui.form(m?'Enregistrer la chambre':'Créer la chambre',champs,async fd=>{
    const name=String(fd.get('name')??'').trim(), beds=Number(fd.get('beds'));
    if(!name||[...name].length>60)throw Error('Indiquez un nom de 1 à 60 caractères.');
    if(!Number.isInteger(beds)||beds<1||beds>8)throw Error('Choisissez entre 1 et 8 lits.');
    if(!m)return ui.write('createRoom',r.offer,ui.key(),{name,beds,hotel});
    if(m.occupants.some(o=>o.bed>beds))throw Error('Libérez les lits à supprimer avant de modifier la chambre.');
    await ui.write('updateRoom',m.id,m.version,name,beds);
  });
}

function affectation(ui,f,r,hotel,rooms){
  const e=ui.esc;
  const placements=f.placements.filter(p=>p.hotel===hotel);
  const actuels=placements.map(p=>{
    const lit=p.spot[0];
    if(!lit)return '';
    return '<li>'+e(nom(r,p.traveler))+' · '+e(lit.roomName)+' · lit '+e(lit.bed)+
      ui.action('Libérer le lit de '+nom(r,p.traveler),()=>ui.write('unassignBed',r.id,p.traveler,hotel,p.version),'danger')+'</li>';
  }).join('');
  const lits=new Map();
  for(const m of rooms){
    if(r.beds.length && m.beds>r.beds[0])continue;
    for(let bed=1;bed<=m.beds;bed++){
      if(!m.occupants.some(o=>o.bed===bed))lits.set(m.id+':'+bed,{m,bed});
    }
  }
  let contenu=actuels?'<ul class="stack">'+actuels+'</ul>':'';
  if(!lits.size)return contenu+'<p>Aucun lit libre du type réservé.</p>';
  const champs='<label>Voyageur<select name="traveler" required><option value="">Choisir</option>'+
    placements.map(p=>'<option value="'+p.traveler+'">'+e(nom(r,p.traveler))+' · nº '+(p.traveler+1n)+
      (p.spot.length?' · déjà logé':'')+'</option>').join('')+'</select></label>'+
    '<label>Lit disponible<select name="place" required><option value="">Choisir</option>'+
    [...lits].map(([id,{m,bed}])=>'<option value="'+id+'">'+e(m.name)+' · nº '+m.id+' · lit '+bed+'</option>').join('')+'</select></label>'+
    '<p class="muted">Une nouvelle attribution libère le lit précédent dans cet hôtel. Seul un couple marié désigné peut partager une chambre mixte de deux lits.</p>';
  return contenu+ui.form('Attribuer le lit',champs,async fd=>{
    const p=placements.find(x=>String(x.traveler)===fd.get('traveler'));
    const cible=lits.get(fd.get('place'));
    if(!p||!cible)throw Error('Choisissez un voyageur et un lit libre.');
    const {m,bed}=cible;
    const autres=m.occupants.filter(o=>o.reservation!==r.id||o.traveler!==p.traveler);
    if(autres.some(o=>sexe(o)!==sexe(r.travelers[Number(p.traveler)]))){
      const o=autres[0];
      if(m.beds!==2 || autres.length!==1 || o.reservation!==r.id ||
          !f.couples.some(c=>(c.a===p.traveler&&c.b===o.traveler)||(c.b===p.traveler&&c.a===o.traveler)))
        throw Error('Cette chambre mixte est réservée à un couple marié désigné.');
    }
    await ui.write('assignBed',m.id,m.version,r.id,p.traveler,p.version,bed);
  });
}

export function chambres(ui,file,reservation,pages){
  const r=reservation,f=file,e=ui.esc;
  verifierDossier(f,r);
  if(!r.hotels.length)return '';
  const motif=ui.block(f.allowed.assignBed);
  const modifier=vendu(f)&&!motif&&ui.can('manageTasks');
  return r.hotels.map((hotel,i)=>{
    const page=pages[i];
    if(!page || typeof page.setVersion!=='bigint' || BigInt(page.items.length)!==page.total ||
      page.items.some(m=>m.hotel!==hotel||m.offer!==r.offer) || new Set(page.items.map(m=>m.id)).size!==page.items.length)
      throw Error('Liste des chambres incomplète. Actualisez la réservation.');
    const rooms=page.items;
    let corps='<h3>'+e(hotelNom(r,i))+'</h3><p>'+rooms.length+' chambre(s) · '+
      rooms.filter(m=>m.published).length+' publiée(s)</p>';
    if(modifier)corps+='<details><summary>Ajouter une chambre</summary>'+saisieChambre(ui,r,hotel)+'</details>';
    else corps+='<p class="muted">'+e(motif||'Lecture seule')+'</p>';
    for(const m of rooms){
      const occupants=m.occupants.map(o=>'<li>Lit '+o.bed+' · '+e(o.name)+' · '+sexe(o)+' · '+e(o.code)+'</li>').join('');
      corps+='<details><summary>'+e(m.name)+' · nº '+m.id+' · '+m.occupants.length+'/'+m.beds+' lits · '+
        (m.published?'Publiée':'Non publiée')+'</summary>'+(occupants?'<ul>'+occupants+'</ul>':'<p>Chambre vide</p>');
      if(modifier){
        corps+=saisieChambre(ui,r,hotel,m);
        if(!occupants)corps+=ui.form('Supprimer la chambre',
          '<label><input type="checkbox" required name="confirmation"> Confirmer la suppression</label>',async fd=>{
            if(fd.has('confirmation'))await ui.write('removeRoom',m.id,m.version);
          },'danger');
      }
      corps+='</details>';
    }
    if(modifier && rooms.length){
      corps+=affectation(ui,f,r,hotel,rooms)+
        '<p class="muted">Après modification ou attribution, publiez de nouveau les chambres pour que les voyageurs voient leurs lits.</p><div class="row">';
      if(rooms.some(m=>!m.published))corps+=ui.action('Publier les chambres',()=>ui.write('publishRooms',r.offer,hotel,page.setVersion,true));
      if(rooms.some(m=>m.published))corps+=ui.action('Masquer les chambres',()=>ui.write('publishRooms',r.offer,hotel,page.setVersion,false));
      corps+='</div>';
    }
    return '<section class="card stack">'+corps+'</section>';
  }).join('');
}
