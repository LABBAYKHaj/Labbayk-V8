// Contrat Commerce lot 2. Aucune décision d’accès venant d’un champ de formulaire.
// Les identifiants, vendeurs et versions sont ceux de la lecture qui a produit la vue.
import {offerEditor, hotelEditor, hotelImage} from './offres-edition.js';

const kinds = {omra:'Omra', hajj:'Hajj'};
const rubrics = {ticket:'Billet', package:'Forfait', lodging:'Hébergement', visa:'Visa', transport:'Transport'};
const cities = {makkah:'La Mecque', madinah:'Médine'};
const states = {draft:'Brouillon', published:'Publié', suspended:'Retiré', blocked:'Bloqué'};
const transitions = {
  draft:['publishOffer','Publier'], suspended:['resumeOffer','Reprendre'], published:['suspendOffer','Retirer']
};
const limits = {
  'photos.max':'Photos par hôtel', 'photo.maxBytes':'Octets par image', 'options.max':'Options par offre',
  'offers.perSeller':'Offres par vendeur', 'hotels.perSeller':'Hôtels par vendeur', 'places.max':'Places par hôtel et par offre',
  'payment.changesPerDay':'Changements de moyens de paiement par vendeur et par jour',
  'photoBytes.perSeller':'Octets de photos par vendeur', 'photoBytes.total':'Octets de photos au total',
  'travelers.max':'Voyageurs par réservation', 'reservations.openPerAccount':'Demandes ouvertes par compte',
  'reservations.perDay':'Demandes par compte et par jour', 'reservation.paymentEdits':'Corrections et dépôts par dossier',
  'proofBytes.perAccount':'Octets de preuves par compte', 'proofBytes.total':'Octets de preuves au total'
};
const key = variant => Object.keys(variant)[0];
const variant = name => ({[name]:null});
const opt = name => name ? [variant(name)] : [];
const sellerLabel = s => 'agency' in s ? 'Agence nº '+s.agency : 'Prestataire nº '+s.provider;
const sameSeller = (a,b) => key(a)===key(b) && a[key(a)]===b[key(b)];
const money = amount => new Intl.NumberFormat('fr-FR').format(amount)+' FCFA';
const day = n => String(n).replace(/^(\d{4})(\d{2})(\d{2})$/, '$3/$2/$1');
const label = o => kinds[key(o.kind)]+' · '+rubrics[key(o.rubric)]+
  (o.tier.length ? ' · '+('vip' in o.tier[0] ? 'VIP' : 'Ordinaire') : '');
const pageSize = 10n;
const invalid = message => { throw Object.assign(new Error(message),{code:'form'}) };
const checked = (value,n) => {
  const v=value.trim();
  if(!v || [...v].length>n)invalid('Saisissez entre 1 et '+n+' caractères.');
  return v;
};

export async function offres(ui,page,args={}) {
  const {esc:e,call,go,account,admin}=ui;
  const {seller,offset=0n}=args;
  // Des callbacks éphémères relient le DOM aux objets typés Candid, sans conversion en Number.
  const handlers=[];
  const action = (text,fn,cls='') => '<button type="button" class="'+cls+'" data-action-id="'+(handlers.push(fn)-1)+'">'+e(text)+'</button>';
  const link = (label,page,next,cls) => action(label,()=>go(page,next),cls);
  const form = (content,text,fn,attrs='') =>
    '<form autocomplete="off" class="stack" '+attrs+' data-submit-id="'+(handlers.push(fn)-1)+'">'+content+
    '<button type="submit" class="primary">'+e(text)+'</button></form>';
  const show = html => {
    if(!ui.current())return;
    ui.show('<div class="stack offers-view">'+html+'</div>');
    const root=ui.root.querySelector('.offers-view');
    for(const b of root.querySelectorAll('[data-action-id]')) {
      const fn=handlers[b.dataset.actionId];
      b.onclick=()=>{if(ui.current()&&b.isConnected)return ui.run(()=>fn(b))};
    }
    for(const f of root.querySelectorAll('form[data-submit-id]')) {
      const fn=handlers[f.dataset.submitId];
      f.onsubmit=ev=>{
        ev.preventDefault();
        if(ui.current()&&f.isConnected)return ui.run(()=>fn(f));
      };
    }
    return root;
  };
  const select = (label,name,choices,value='') => '<label>'+e(label)+'<select name="'+name+'">'+
    Object.entries(choices).map(([id,text])=>'<option value="'+e(id)+'"'+(String(value)===id?' selected':'')+'>'+e(text)+'</option>').join('')+
    '</select></label>';
  const pageNav = (result,target=page,next=args) => {
    const jumps=(label,n)=>link(label,target,{...next,offset:n,anchor:result.anchor});
    const changed=args.anchor!=null && args.anchor!==result.anchor;
    return (changed?'<p role="status">La liste a changé. '+jumps('Revenir au début',0n)+'</p>':'')+
      '<div class="row">'+(offset>0n?jumps('Précédent',offset-pageSize):'')+
      '<span>'+e(result.total)+' résultat(s)</span>'+(offset+pageSize<result.total?jumps('Suivant',offset+pageSize):'')+'</div>';
  };
  const rate = price => '<p><strong class="money">'+money(price.priceXaf)+'</strong> par personne'+
    (price.beds.length?' · Chambre de '+e(price.beds[0])+' lits':'')+'</p>'+
    (price.breakdown.length?'<details><summary>Détail tarifaire</summary>'+
      price.breakdown.map(line=>'<p>'+rubrics[key(line.rubric)]+' · '+money(line.amountXaf)+'</p>').join('')+'</details>':'');
  const description = (o,price=true,afterTitle='') =>
    '<p class="muted">'+label(o)+'</p><h3>'+e(o.title)+'</h3>'+afterTitle+
    (o.about?'<p>'+e(o.about)+'</p>':'')+
    (o.departure.length?'<p>Départ le '+e(day(o.departure[0]))+'</p>':'')+
    (o.return.length?'<p>Retour le '+e(day(o.return[0]))+'</p>':'')+
    (price && o.depositXaf.length?'<p>Acompte par personne de '+money(o.depositXaf[0])+'</p>':'');
  const photo = (h,i,privateView) => action('Photo '+(i+1),async b=>{
    const file=await call(privateView?'sellerHotelPhoto':'hotelPhoto',h.id,BigInt(i));
    if(!ui.current())return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.mime))invalid('Format de photo inconnu.');
    const img=document.createElement('img');
    img.alt=h.name+' · photo '+(i+1);
    const reader=new FileReader();
    reader.onload=()=>{if(ui.current()&&b.isConnected){img.src=reader.result;b.replaceWith(img)}};
    reader.readAsDataURL(new Blob([file.data],{type:file.mime}));
  });
  const hotel = (h,privateView=false,editable=false) => {
    const photos=Array.from({length:Number(h.photos)},(_,i)=>'<div class="stack">'+photo(h,i,privateView)+
      (editable?action('Supprimer la photo '+(i+1),async()=>{
        if(!confirm('Supprimer la photo '+(i+1)+' de cet hôtel ?'))return;
        await call('removeHotelPhoto',h.id,h.version,BigInt(i));await go(page,args);
      },'danger'):'')+'</div>').join('');
    return '<h3>'+e(h.name)+'</h3><p>'+(privateView?'Hôtel nº '+e(h.id)+' · ':'')+cities[key(h.city)]+
      (h.distanceM.length?' · '+e(h.distanceM[0])+' m '+(h.distanceComputed?'(calculée)':'(déclarée)'):'')+
      '</p><p>'+e(h.about)+'</p><div class="row">'+photos+'</div>';
  };

  if(page==='catalogue'){
    const {kind='',rubric='',city='',profile}=args;
    const result=await call('publicOffers',{kind:opt(kind),rubric:opt(rubric),city:opt(city),seller:profile?[profile]:[]},offset,pageSize);
    const search=form('<div class="grid">'+select('Voyage','kind',{'':'Tous',...kinds},kind)+
      select('Rubrique','rubric',{'':'Toutes',...rubrics},rubric)+select('Ville','city',{'':'Toutes',...cities},city)+'</div>',
      'Filtrer',f=>go('catalogue',{kind:f.elements.kind.value,rubric:f.elements.rubric.value,city:f.elements.city.value,profile}));
    const cards=result.items.map(o=>'<article class="card">'+
      '<b>'+e(o.sellerName)+'</b>'+description(o,o.pricesShown)+
      (o.full?'<p class="badge">Complet</p>':'')+
      (o.pricesShown?o.options.map(option=>'<p>'+e(option.optionLabel)+'</p>'+(option.prices[0]||[]).map(rate).join('')).join(''):'<p>Prix masqué</p>')+
      link('Voir l’offre','offre-detail',{id:o.id,back:args},'primary')+'</article>');
    const root=show('<h2>Hajj et Omra</h2>'+search+
      (profile?link('Tous les vendeurs','catalogue',{}):'')+
      '<label>Rechercher sur cette page<input type="search" name="search"></label>'+
      '<div class="grid">'+cards.join('')+'</div><p id="emptyHits" '+(cards.length?'hidden':'')+'>Aucune offre sur cette page.</p>'+pageNav(result));
    if(!root)return;
    root.querySelector('[name=search]').oninput=ev=>{
      const q=ev.target.value.trim().toLocaleLowerCase('fr');
      for(const card of root.querySelectorAll('article'))card.hidden=!card.textContent.toLocaleLowerCase('fr').includes(q);
      root.querySelector('#emptyHits').hidden=!!root.querySelector('article:not([hidden])');
    };
    return;
  }
  if(page==='offre-detail'){
    const o=await call('publicOffer',args.id);
    const profile=await call('sellerProfile',o.seller);
    if(o.id!==args.id||!sameSeller(o.seller,profile.seller))invalid('Offre non reconnue.');
    const hotels=new Map();
    for(const id of new Set(o.options.flatMap(option=>option.hotels))){
      const h=await call('publicHotel',id);
      if(h.id!==id||!sameSeller(o.seller,h.seller))invalid('Hôtel associé à une autre fiche.');
      hotels.set(id,h);
    }
    const options=o.options.map(option=>'<section class="card"><h3>'+e(option.optionLabel||'Option '+option.id)+'</h3>'+
      '<span class="badge">'+(option.full?'Complet':option.available.length?e(option.available[0])+' place(s)':'Sans compteur')+'</span>'+
      (option.bedsMax.length?'<p>Jusqu’à '+e(option.bedsMax[0])+' lits par chambre</p>':'')+
      option.hotels.map(id=>hotel(hotels.get(id))).join('')+
      (o.pricesShown?(option.prices[0]||[]).map(rate).join(''):'<p>Prix masqué</p>')+'</section>');
    show(link('Retour au catalogue','catalogue',args.back)+
      '<section class="card">'+description(o,o.pricesShown)+link(profile.name,'catalogue',{profile:o.seller})+
      (profile.hajjApproved?' <span class="badge">Agréée Hajj</span>':'')+'</section><div class="grid">'+options.join('')+'</div>'+
      (o.full?'<p>Cette offre est complète.</p>':account==null?'<p>Connectez-vous avec un compte inscrit pour réserver.</p>':
      o.pricesShown?link('Réserver','reserver',{offer:o},'primary'):'<p>Actualisez le catalogue pour relire les prix.</p>'));
    return;
  }

  if(page==='admin'||page.startsWith('offre-admin')){
    if(!admin)invalid('Accès réservé au propriétaire.');
    const nav='<div class="row">'+link('Contrôle des offres','admin',{})+
      link('Agrément Hajj','offre-admin-hajj',{})+link('Prestataires','offre-admin-prestataires',{})+
      link('Réglages','offre-admin-reglages',{})+'</div>';
    if(page==='offre-admin-hajj'){
      // Il n’existe pas de lecture d’hajjVersion côté propriétaire dans le contrat du lot 2.
      show(nav+'<h2>Agrément Hajj</h2><p>Reprenez le numéro et la version que l’agence voit dans « Mes offres ».</p>'+
        form('<label>Numéro de l’agence<input name="agency" type="number" min="1" required></label>'+
          '<label>Version de l’agrément<input name="version" type="number" min="0" required></label>'+
          select('Décision','decision',{'':'Choisir',yes:'Accorder',no:'Retirer'}),'Confirmer',async f=>{
            const {agency,version,decision}=f.elements;
            if(!decision.value)invalid('Choisissez une décision.');
            const agree=decision.value==='yes';
            const id=BigInt(agency.value);
            if(!confirm((agree?'Accorder':'Retirer')+' l’agrément Hajj de l’agence nº '+id+' ?'))return;
            const result=await call('setHajjApproved',id,BigInt(version.value),agree);
            await go(page,{message:'Agence nº '+id+' · Agrément '+(agree?'accordé':'retiré')+' · Version '+result});
          })+(args.message?'<p role="status">'+e(args.message)+'</p>':''));
      return;
    }
    if(page==='offre-admin-reglages'){
      const status=await call('status');
      const settings=await call('settings');
      const rows=settings.map(s=>form('<label>'+e(limits[s.key]||s.key)+
        '<input name="value" type="number" min="'+e(s.min)+'" max="'+e(s.max)+'" value="'+e(s.value)+'" required></label>'+
        '<small>De '+e(s.min)+' à '+e(s.max)+' · Défaut '+e(s.default)+'</small>','Enregistrer',async f=>{
          const value=BigInt(f.elements.value.value);
          if(value===s.value)return;
          if(!confirm((limits[s.key]||s.key)+' · Passer de '+s.value+' à '+value+' ?'))return;
          await call('setSetting',s.key,s.version,value);await go(page);
        },'data-setting="'+e(s.key)+'"'));
      show(nav+'<h2>Réglages du service Commerce</h2><div class="card"><h3>Journal</h3><p>'+
        e(status.events)+' / '+e(status.eventsMax)+' événements · '+e(status.unlogged)+' non inscrits</p>'+
        '<p>Les budgets par opération peuvent être atteints avant le total.</p>'+
        (status.unlogged>0n?'<p role="alert">Certaines opérations n’ont pas pu être journalisées.</p>':'')+
        (status.registryFresh?'<p>Visite libre '+(status.browseOpen?'ouverte':'fermée')+' · Prix '+(status.pricesShown?'visibles':'masqués')+
        ' pour les visiteurs. Réglages gérés par le registre.</p>':'<p role="alert">Le registre n’a pas pu être actualisé à temps.</p>')+
        '</div><div class="grid">'+rows.join('')+'</div>');
      return;
    }
    if(page==='offre-admin-prestataires'){
      const result=await call('providers',offset,pageSize);
      const providerForm = row => form((row?'<b>Compte nº '+e(row.account)+'</b>':
        '<label>Numéro de compte existant<input type="number" min="1" name="account" required></label>')+
        '<label>Nom<input name="name" required value="'+e(row?.name||'')+'"></label><fieldset><legend>Rubriques</legend>'+
        ['ticket','visa','lodging'].map(r=>'<label><input type="checkbox" name="rubric" value="'+r+'"'+
          (row?.rubrics.some(v=>key(v)===r)?' checked':'')+'>'+rubrics[r]+'</label>').join('')+'</fieldset>',
        row?(row.active?'Modifier':'Réactiver'):'Inscrire',async f=>{
          const selected=[...f.querySelectorAll('[name=rubric]:checked')].map(i=>variant(i.value));
          if(!selected.length)invalid('Choisissez au moins une rubrique.');
          await call('setProvider',row?.account??BigInt(f.elements.account.value),row?.version??0n,
            checked(f.elements.name.value,120),selected,true);await go(page,args);
        });
      show(nav+'<h2>Prestataires</h2><details class="card"><summary>Ajouter un prestataire</summary>'+
        providerForm(null)+'</details><div class="grid">'+result.items.map(row=>'<article class="card">'+
          '<p class="badge">'+(row.active?'Actif':'Inactif')+'</p>'+providerForm(row)+
          (row.active?action('Désactiver',async()=>{
            if(!confirm('Désactiver le prestataire nº '+row.account+' ?'))return;
            await call('setProvider',row.account,row.version,row.name,row.rubrics,false);await go(page,args);
          },'danger'):'')+'</article>').join('')+'</div>'+pageNav(result));
      return;
    }
    const {status='',type='agency',number=''}=args;
    const filter={seller:number?[{[type]:BigInt(number)}]:[],status:opt(status)};
    const result=await call('adminOffers',filter,offset,pageSize);
    const search=form('<div class="grid">'+select('État','status',{'':'Tous',...states},status)+
      select('Vendeur','type',{agency:'Agence',provider:'Prestataire'},type)+
      '<label>Numéro facultatif<input type="number" min="1" name="number" value="'+e(number)+'"></label></div>',
      'Filtrer',f=>go(page,Object.fromEntries(new FormData(f))));
    const cards=result.items.map(o=>'<article class="card"><b>'+e(sellerLabel(o.seller))+' · '+states[key(o.status)]+'</b>'+
      description(o)+o.options.map(v=>'<h4>'+e(v.optionLabel)+'</h4>'+v.prices.map(rate).join('')).join('')+
      ('blocked' in o.status?'<p>'+e(o.blockedReason[0]||'')+'</p>'+action('Débloquer en brouillon',async()=>{
        await call('unblockOffer',o.id,o.version);await go(page,args);
      }):form('<label>Motif du blocage<textarea name="reason" required></textarea></label>','Bloquer',async f=>{
        await call('blockOffer',o.id,o.version,checked(f.elements.reason.value,500));await go(page,args);
      }))+'</article>');
    show(nav+'<h2>Contrôle des offres</h2>'+search+'<div class="grid">'+cards.join('')+'</div>'+pageNav(result));
    return;
  }

  if(!seller||account==null)invalid('Accès vendeur requis.');
  const can=permission=>ui.can(seller,permission);
  const read=(method,...params)=>call(method,seller,...params);
  const back=savedOffer=>go('gestion',{seller,savedOffer});
  const move = (o,restricted=false) => {
    const step=transitions[key(o.status)];
    if(!step || (restricted && !('published' in o.status)) || !can('published' in o.status?'safety':'sell'))return '';
    return action(step[1],async()=>{
      await call(step[0],o.id,o.version);await go('gestion',{seller,offset});
    },'published' in o.status?'danger':'primary');
  };
  const brief = async()=>{
    if(!can('safetyRead'))invalid('Vos droits ne permettent pas cet accès.');
    const result=await read('sellerOffersBrief',offset,pageSize);
    show('<h2>Retrait des offres</h2><p>Accès restreint. Vous pouvez retirer une publication.</p>'+
      result.items.filter(o=>'published' in o.status).map(o=>'<article class="card"><h3>'+e(o.title)+'</h3>'+move(o,true)+'</article>').join('')+
      pageNav(result,'gestion',{seller}));
  };
  if(!can('readOffers'))return brief();
  let sheet;
  try{sheet=await read('sellerSheet')}
  catch(err){if(err.code==='suspended')return brief();throw err}
  if(!sameSeller(seller,sheet.profile.seller))invalid('Fiche vendeur inattendue.');
  const sell=can('sell'), lodging=sheet.profile.rubrics.some(v=>'lodging' in v);
  const nav='<h2>'+e(sheet.profile.name)+'</h2><div class="row">'+
    link('Mes offres','gestion',{seller})+link('Mes hôtels','offre-hotels',{seller})+
    link('Moyens de paiement','offre-paiement',{seller})+'</div>';
  if(page==='offre-paiement'){
    const info=sheet.paymentInfo;
    const settings=await call('settings');
    const limit=settings.find(x=>x.key==='payment.changesPerDay');
    show(nav+'<h3>Moyens de paiement</h3><p>Seuls les prochains bons reprendront les nouvelles indications. Utilisez des données fictives.</p>'+
      (limit?'<p>Au plus '+e(limit.value)+' modifications par jour pour le vendeur. Nouveau jour à 1 h à Bangui.</p>':'')+
      (can('manageTeam')?form('<label>Indications pour les pèlerins<textarea name="paymentInfo" rows="5">'+e(info)+'</textarea></label>',
        'Enregistrer',async f=>{
          const next=f.elements.paymentInfo.value.trim();
          if([...next].length>500)invalid('Limitez les indications à 500 caractères.');
          if(next===info)invalid('Les indications sont inchangées.');
          await call('setPaymentInfo',seller,sheet.version,next);await back();
        },'id="paymentForm"'):'<p>'+e(info||'Aucune indication enregistrée.')+'</p>'));
    return;
  }
  const edit={...ui,form,show,nav,back,seller,sheet,select,cities,rubrics,variant,invalid};
  if(page==='offre-hotel'&&sell&&lodging)return hotelEditor(edit,args.hotel);
  if(page==='offre-hotels'){
    const result=await read('sellerHotels',offset,pageSize);
    const cards=result.items.map(h=>{
      if(!sameSeller(h.seller,seller))invalid('Hôtel non reconnu.');
      const controls=sell?'<div class="row">'+
        (lodging?link('Modifier','offre-hotel',{seller,hotel:h}):'')+
        (h.active||lodging?action(h.active?'Désactiver':'Réactiver',async()=>{
          await call('setHotelActive',h.id,h.version,!h.active);await go(page,args);
        }):'')+'</div>':'';
      const upload=sell&&lodging?form('<label>Photo fictive<input type="file" name="photo" required accept="image/jpeg,image/webp,image/png"></label>',
        'Ajouter la photo',async f=>{
          const settings=await call('settings');
          const bytes=await hotelImage(f.elements.photo.files[0],settings.find(x=>x.key==='photo.maxBytes').value);
          await call('addHotelPhoto',h.id,h.version,'image/jpeg',bytes);await go(page,args);
        }):'';
      return '<article class="card"><span class="badge">'+(h.active?'Actif':'Inactif')+'</span>'+hotel(h,true,sell)+controls+upload+'</article>';
    });
    show(nav+'<h3>Mes hôtels</h3>'+(sell&&lodging?link('Ajouter un hôtel','offre-hotel',{seller},'primary'):'')+
      '<div class="grid">'+cards.join('')+'</div>'+pageNav(result));
    return;
  }
  async function loadHotels(needed){
    const hotels=[];
    let anchor;
    do{
      const result=await read('sellerHotels',BigInt(hotels.length),50n);
      if(anchor!=null&&anchor!==result.anchor)invalid('Les données ont changé. Rouvrez le formulaire.');
      if(!result.items.every(h=>sameSeller(h.seller,seller)))invalid('Hôtel non reconnu.');
      anchor=result.anchor;
      hotels.push(...result.items);
      if(needed){
        for(const h of result.items)needed.delete(h.id);
        if(!needed.size)break;
      }
      if(BigInt(hotels.length)>=result.total)break;
      if(!result.items.length)invalid('La liste des hôtels est incomplète.');
    }while(ui.current());
    return hotels;
  }
  if(page==='offre-saisie'&&sell)return offerEditor(edit,await loadHotels(),args.offer);
  if(page!=='gestion')invalid('Opération indisponible.');
  const result=await read('sellerOffers',offset,pageSize);
  const outside=typeof args.savedOffer==='bigint'&&!result.items.some(o=>o.id===args.savedOffer);
  const needed=new Set(result.items.flatMap(o=>o.places.map(p=>p.hotel)));
  const names=new Map(needed.size?(await loadHotels(needed)).map(h=>[h.id,h.name]):[]);
  const hotelName=id=>names.has(id)?names.get(id)+' · nº '+id:'Hôtel nº '+id;
  const cards=result.items.map(o=>{
    if(!sameSeller(o.seller,seller))invalid('Offre non reconnue.');
    const blocked='blocked' in o.status;
    const stock=o.places.map(line=>{
      const title=hotelName(line.hotel);
      if(blocked||!sell)return '<p>'+e(title)+' · '+e(line.places)+' place(s)</p>';
      return form('<label>'+e(title)+' · Places<input type="number" min="0" name="places" value="'+e(line.places)+'" required></label>',
        'Enregistrer les places',async f=>{
          await call('setPlaces',o.id,line.hotel,line.version,BigInt(f.elements.places.value));await go(page,args);
        },'data-line="'+e(line.hotel)+'"');
    });
    const details=o.options.map(v=>{
      const available=v.hotels.map(id=>o.places.find(p=>p.hotel===id)?.places??0n);
      const n=available.length?available.reduce((a,b)=>a<b?a:b):null;
      return {n,html:'<h4>'+e(v.optionLabel||'Option '+v.id)+'</h4><p>'+
        (v.hotels.length?e(v.hotels.map(hotelName).join(' + '))+' · ':'')+
        (n==null?'Sans compteur':n===0n?'Complet':e(n)+' place(s)')+'</p>'+v.prices.map(rate).join('')};
    });
    const full=details.length&&details.every(d=>d.n===0n);
    const warning=full&&!blocked&&!('published' in o.status)?'<p>La publication indiquera « Complet ». Vérifiez les places.</p>':'';
    // Le numéro vient de la création confirmée. La liste relue fournit la version et l’état.
    const saved=o.id===args.savedOffer&&'draft' in o.status&&sell;
    const next=saved?'<div class="offer-guide stack" data-saved-offer><p role="status">Brouillon enregistré. Vous pouvez le publier maintenant ou plus tard.</p>'+
      warning+move(o)+'</div>':'';
    return '<article class="card"><span class="badge">'+states[key(o.status)]+'</span>'+description(o,true,next)+
      details.map(d=>d.html).join('')+stock.join('')+(saved?'':warning)+
      (blocked?'<p>'+e(o.blockedReason[0]||'')+'</p>':'<div class="row">'+
        (sell?link('Modifier','offre-saisie',{seller,offer:o}):'')+(saved?'':move(o))+'</div>')+'</article>';
  });
  const root=show(nav+('agency' in seller?'<p>'+e(sellerLabel(seller))+' · Agrément Hajj '+
    (sheet.profile.hajjApproved?'accordé':'absent')+' · Version '+e(sheet.hajjVersion)+'</p>':'')+
    (outside?'<p role="status" class="offer-guide">Offre nº '+e(args.savedOffer)+' enregistrée. Consultez les autres pages de « Mes offres » pour la retrouver.</p>':'')+
    '<div class="row">'+(sell?link('Créer une offre','offre-saisie',{seller},'primary'):'')+
    (sell&&lodging?link('Ajouter un hôtel','offre-hotel',{seller}):'')+'</div>'+
    '<div class="grid">'+cards.join('')+'</div>'+pageNav(result));
  root?.querySelectorAll('form[data-line]').forEach(f=>f.classList.add('placesForm'));
  root?.querySelector('[data-saved-offer]')?.closest('article').scrollIntoView({block:'start'});
}
