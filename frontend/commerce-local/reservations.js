// Lots 1 et 2 uniquement. Les numéros, montants, droits et états viennent du service.
import {testNumber} from '../src/policy.js';
import {bookingDate as date,countLabel,fmt,genderLabel,warningText,downloadPDF} from './reservations-pdf.js';
import {preparePhoto,showProof} from './reservations-photo.js';

const labels={reserved:'Réservé',sold:'Vendu',cancelled:'Annulé'};
const kind=v=>Object.keys(v)[0];
const badge=r=>'<span class="badge">'+labels[kind(r.status)]+'</span>';
const variant=k=>({[k]:null});
const pageSize=12n;
const mismatch=()=>new Error('Dossier indisponible. Actualisez votre espace.');
const pendingKey=ui=>'reserve:'+ui.account;
const pendingBox=(ui)=>ui.pending.has(pendingKey(ui))?`
  <div class="card stack" role="status"><strong>Envoi à vérifier</strong>
    <p>Consultez vos réservations. Si la réponse manque, vous pouvez renvoyer exactement la même demande avec sa clé initiale. Si elle est déjà enregistrée, le service rendra le même dossier.</p>
    <button type="button" data-resa="retry">Reprendre le même envoi</button>
  </div>`:'';

function submit(ui,form,fn){
  form.onsubmit=e=>{
    e.preventDefault();
    if(ui.current()&&form.isConnected)ui.run(()=>fn(form));
  };
}
function click(ui,node,fn){
  if(node)node.onclick=()=>{if(ui.current()&&node.isConnected)ui.run(fn)};
}
function field(form,name,max,label,optional=false){
  const value=form.elements.namedItem(name).value.trim();
  if(!value&&!optional)throw Error('Complétez le champ « '+label+' ».');
  // Motoko Text.size compte des points de code et non les unités UTF-16 de maxlength.
  if([...value].length>max)throw Error(label+' · '+max+' caractères au maximum.');
  return value;
}
function setting(settings,key){
  const row=settings.find(s=>s.key===key);
  if(!row)throw Error('Réglages momentanément indisponibles.');
  return row.value;
}
function partyLimit(settings){
  return Number(setting(settings,'travelers.max'));
}
export function rates(offer){
  if(!offer.pricesShown||offer.full)return [];
  return offer.options.filter(o=>!o.full).flatMap(option=>
    (option.prices[0]||[]).map(price=>({option,price})));
}
function makeInput(form,offer,choices,limit){
  const elements=form.elements;
  const {option,price}=choices[Number(elements.rate.value)];
  const count=Number(elements.party.value),couples=Number(elements.couples.value);
  if(!Number.isInteger(count)||count<1||count>limit||!Number.isInteger(couples)||couples<0||couples*2>count)
    throw Error('Vérifiez le nombre de voyageurs et de couples.');
  if(option.available.length&&BigInt(count)>option.available[0])throw Error('Places insuffisantes pour ce groupe.');
  const travelers=Array.from({length:count},(_,i)=>{
    const gender=elements.namedItem('gender'+i).value;
    if(!['man','woman'].includes(gender))throw Error('Précisez le sexe de chaque voyageur.');
    return {name:field(form,'name'+i,80,'Voyageur '+(i+1)),gender:variant(gender)};
  });
  const contact=field(form,'contact',40,'Téléphone').replace(/\s/g,'');
  if(!testNumber(contact))throw Error('Utilisez un numéro fictif du portail, par exemple +23600000123.');
  return {offer:offer.id,offerVersion:offer.version,option:option.id,beds:price.beds,
    contact,travelers,couples,note:field(form,'note',500,'Note',true)};
}

// Une seule demande incertaine par compte et session. Aucun renvoi automatique.
// Le même objet Candid est rejoué, même si le tarif a changé entre-temps.
export async function sendBooking(ui,input){
  const slot=pendingKey(ui);
  let pending=ui.pending.get(slot);
  if(!pending){
    if(!input)throw mismatch();
    pending={key:ui.key(),input};
    ui.pending.set(slot,pending);
  }else if(input)throw Error('Vérifiez votre demande précédente dans « Mes réservations ».');
  let id;
  try{ id=await ui.call('reserve',pending.key,pending.input) }
  catch(err){
    if(ui.pending.get(slot)===pending&&['invalid','limit','full','notFound','stale','conflict'].includes(err.code))ui.pending.delete(slot);
    if(err.code==='stale')throw Error('L’offre a changé. Relisez les tarifs dans le catalogue avant de réserver.');
    if(err.code==='limit')throw Error('Plafond de réservations atteint. Vérifiez vos demandes ouvertes et la limite quotidienne.');
    throw err;
  }
  if(!ui.current()||ui.pending.get(slot)!==pending)return;
  ui.pending.delete(slot);
  return ui.go('resa-detail',{id});
}
async function bookingForm(ui,offer){
  if(ui.pending.has(pendingKey(ui)))return ui.go('dossiers');
  const {esc}=ui;
  const settings=await ui.call('settings');
  const choices=rates(offer),limit=partyLimit(settings);
  if(!choices.length)throw Error('Aucun tarif disponible. Revenez au catalogue.');
  ui.show(`<h2>Réserver</h2>
    <form class="card stack" id="bookForm" autocomplete="off">
      <h3>${esc(offer.title)}</h3><strong>${esc(offer.sellerName)}</strong>
      <p>Données fictives uniquement. Jusqu’à ${setting(settings,'reservations.openPerAccount')} demandes ouvertes
      et ${setting(settings,'reservations.perDay')} créations par jour. Le compteur quotidien repart à 1 h à Bangui, même en cas d’annulation.</p>
      <label>Option et tarif par personne<select name="rate">${choices.map(({option:o,price:p},i)=>
        `<option value="${i}">${esc(o.optionLabel||'Option '+o.id)} · ${p.beds.length?p.beds[0]+' lits · ':''}${fmt(p.priceXaf)}${o.available.length?' · '+o.available[0]+' place(s)':''}</option>`).join('')}</select></label>
      <div class="grid"><label>Voyageurs<select name="party">${Array.from({length:limit},(_,i)=>'<option>'+(i+1)+'</option>').join('')}</select></label>
      <label>Couples<input type="number" name="couples" min="0" max="0" step="1" value="0" required></label></div>
      <div class="stack" id="partyFields"></div>
      <label>Téléphone fictif du responsable<input name="contact" type="tel" placeholder="+23600000123" required></label>
      <label>Note pour l’agence (facultatif)<textarea name="note"></textarea></label>
      <output id="quote" class="money" aria-live="polite"></output>
      <p>${warningText} Le tarif est figé à la réservation. Pour changer la demande, annulez-la puis refaites-la.</p>
      <button class="primary" type="submit">Confirmer la demande</button>
    </form>`);
  const f=ui.root.querySelector('#bookForm'),e=f.elements,rows=f.querySelector('#partyFields');
  function quote(){
    const n=Number(e.party.value),{price}=choices[Number(e.rate.value)];
    e.couples.max=String(Math.floor(n/2));
    while(rows.childElementCount>n)rows.lastElementChild.remove();
    for(let i=rows.childElementCount;i<n;i++)rows.insertAdjacentHTML('beforeend',`
      <div class="grid"><label>Voyageur ${i+1}${i?'':' · Responsable'}<input dir="auto" name="name${i}" required></label>
      <label>Sexe<select name="gender${i}" required><option value="">Choisir</option>
      <option value="man">Homme</option><option value="woman">Femme</option></select></label></div>`);
    f.querySelector('#quote').textContent='Total · '+fmt(price.priceXaf*BigInt(n))+
      (offer.depositXaf.length?' · Acompte pour le groupe · '+fmt(offer.depositXaf[0]*BigInt(n)):'');
  }
  quote();e.party.onchange=e.rate.onchange=quote;
  submit(ui,f,async()=>{
    const input=makeInput(f,offer,choices,limit);
    try{await sendBooking(ui,input)}
    catch(err){
      if(ui.current()&&ui.pending.has(pendingKey(ui))&&err.code==='unknown')await ui.go('dossiers');
      else throw err;
    }
  });
}
function verify(ui){
  ui.show(`<h2>Vérifier un numéro</h2>
    <form id="checkForm" class="card stack" autocomplete="off">
      <label>Numéro de réservation<input name="code" placeholder="LBK-…" maxlength="32" required></label>
      <button class="primary" type="submit">Vérifier le numéro</button>
      <div role="status" id="checkResult"></div>
    </form>`);
  const form=ui.root.querySelector('#checkForm'),out=form.querySelector('#checkResult');
  form.oninput=()=>out.replaceChildren();
  submit(ui,form,async()=>{
    out.replaceChildren();
    const code=field(form,'code',32,'Numéro').toUpperCase();
    let v;
    try{v=await ui.call('verifyReservation',code)}
    catch(err){if(err.code==='notFound')throw Error('Numéro introuvable. Vérifiez les caractères saisis.');throw err}
    if(!ui.current()||code!==form.elements.code.value.trim().toUpperCase())return;
    out.innerHTML=badge(v)+'<p>'+countLabel(v.travelers)+'</p>'+
      (v.sellerName.length&&v.offerTitle.length?'<strong>'+ui.esc(v.offerTitle[0])+'</strong><p>'+ui.esc(v.sellerName[0])+'</p>':'');
  });
}

function sellerMatch(a,b){
  return kind(a)===kind(b)&&a[kind(a)]===b[kind(b)];
}
async function sellerRows(ui,args){
  if(!ui.can(args.seller,'readRequests'))throw mismatch();
  const {status='',offer='',offset=0n}=args;
  const filter={status:status?[variant(status)]:[],offer:offer?[BigInt(offer)]:[]};
  const result=await ui.call('sellerReservations',args.seller,filter,offset,pageSize);
  if(result.items.some(r=>!sellerMatch(r.seller,args.seller)))throw mismatch();
  return result;
}
function filters({status='',offer=''},esc){
  return `<form class="card grid" id="bookingFilter" autocomplete="off">
    <label>État<select name="status"><option value="">Tous les états</option>
    ${Object.entries(labels).map(([k,label])=>`<option value="${k}" ${k===status?'selected':''}>${label}</option>`).join('')}
    </select></label>
    <label>Nº de l’offre<input name="offer" inputmode="numeric" pattern="[0-9]+" maxlength="20" value="${esc(offer)}" placeholder="Toutes les offres"></label>
    <button type="submit">Filtrer</button>
  </form>`;
}
function listItem(r,mode,esc){
  const claim=mode==='reclamations';
  const title=claim?'Réclamation du '+date(r.at):esc(r.snapshot.offerTitle);
  const sub=claim?'':`
    ${badge(r)} <span>${countLabel(r.travelers.length)}</span>
    <p>${mode==='ventes'?esc(r.travelers[0].name):esc(r.snapshot.sellerName)} · Offre nº ${r.offer}</p>
    ${r.declaredPaidAt.length?'<small>Paiement déclaré</small>':''}
    ${r.claim.length?'<small>Réclamation ouverte le '+date(r.claim[0].at)+'</small>':''}
    ${r.placesCheckAt.length&&mode==='ventes'?'<strong>Places à vérifier</strong>':''}
    ${r.placeAlertAt.length&&kind(r.status)==='reserved'?'<strong>Manque de places signalé</strong>':''}`;
  return `<article class="card stack">
    <strong>${title}</strong><bdi>${esc(r.code)}</bdi>${sub}
    <button type="button" data-resa="open" data-id="${claim?r.reservation:r.id}">Ouvrir le dossier</button>
  </article>`;
}
async function list(ui,page,args){
  const {esc}=ui,{offset=0n}=args;
  const sales=page==='ventes',claims=page==='reclamations';
  const rows=sales?await sellerRows(ui,args):await ui.call(claims?'claims':'myReservations',offset,pageSize);
  if(!sales&&!claims&&rows.items.some(r=>r.account!==ui.account))throw mismatch();
  const title=sales?'Réservations de l’agence':claims?'Réclamations ouvertes':'Mes réservations';
  const subtitle=sales?'Vérifiez le paiement directement avec le client avant la vente.':
    claims?'La consultation de la liste, de chaque dossier et de chaque preuve est journalisée.':
    'Ouvrez un dossier pour consulter vos documents PDF.';
  const next=offset+BigInt(rows.items.length);
  ui.show(`<h2>${title}</h2><p>${subtitle}</p>
    ${sales?filters(args,esc):claims?'':pendingBox(ui)}
    ${args.anchor!=null&&rows.anchor!==args.anchor?'<p role="status">Des changements sont intervenus. Revoyez les pages précédentes si nécessaire.</p>':''}
    <div class="grid">${rows.items.map(r=>listItem(r,page,esc)).join('')||'<p>Aucun dossier à afficher.</p>'}</div>
    <div class="row">
      ${offset?'<button data-resa="prev" type="button">Précédent</button>':''}
      ${rows.items.length?'<span>'+(offset+1n)+' – '+next+' sur '+rows.total+'</span>':''}
      ${next<rows.total?'<button data-resa="next" type="button">Suivant</button>':''}
    </div>`);
  const get=s=>ui.root.querySelector(s);
  if(sales)submit(ui,get('#bookingFilter'),form=>ui.go('ventes',{seller:args.seller,
    status:form.elements.status.value,offer:form.elements.offer.value}));
  click(ui,get('[data-resa=retry]'),()=>sendBooking(ui));
  const turn=offset=>ui.go(page,{...args,offset,anchor:rows.anchor});
  click(ui,get('[data-resa=prev]'),()=>turn(offset>pageSize?offset-pageSize:0n));
  click(ui,get('[data-resa=next]'),()=>turn(next));
  ui.root.querySelectorAll('[data-resa=open]').forEach((node,i)=>{
    const r=rows.items[i];
    click(ui,node,()=>ui.go(claims?'resa-claim':sales?'resa-sale':'resa-detail',
      {...args,id:claims?r.reservation:r.id}));
  });
}

export function allowed(r,mode,can){
  const mine=mode==='resa-detail',sales=mode==='resa-sale',waiting=kind(r.status)==='reserved';
  const claim=!!r.claim.length,sold=!!r.soldAt.length;
  return {
    declare:mine&&waiting&&!sold,
    attach:mine&&waiting&&!sold&&!(claim&&r.hasProof),
    remove:mine&&r.hasProof&&!sold&&!claim,
    claim:mine&&!claim,
    sell:sales&&waiting&&can(r.seller,'decide'),
    cancel:kind(r.status)!=='cancelled'&&(mine||(sales&&can(r.seller,'safety')))
  };
}

function details(r,mode,esc){
  const s=r.snapshot,mine=mode==='resa-detail',sales=mode==='resa-sale',claim=r.claim[0];
  const waiting=kind(r.status)==='reserved';
  const when=r.cancelledAt.length?
    `<p>Annulation par ${r.cancelledBySeller[0]?'le vendeur':'le pèlerin'} le ${date(r.cancelledAt[0])}. ${esc(r.cancelReason[0])}</p>`:
    waiting&&r.placeAlertAt.length?
      `<p role="alert">Manque de places signalé le ${date(r.placeAlertAt[0])}. En cas de paiement, l’agence propose une autre option ou rembourse directement. Aucun remboursement automatique.</p>`:'';
  return `<article class="card stack">
    <div class="row"><strong id="reservationCode">${esc(r.code)}</strong>${badge(r)}</div>
    <h2>${esc(s.offerTitle)}</h2>
    <p>${esc(s.sellerName)} · ${esc(s.optionLabel)} · Offre nº ${r.offer}</p>
    ${s.departure.length||s.return.length?`<p>Départ le ${date(s.departure[0])||'—'} · Retour le ${date(s.return[0])||'—'}</p>`:''}
    ${s.hotelNames.length?'<p>'+s.hotelNames.map(esc).join(' · ')+'</p>':''}
    <small>Demandé le ${date(r.createdAt)}</small>${when}
    ${sales&&r.placesCheckAt.length?'<strong>Places à vérifier. Vérifiez les compteurs des hôtels concernés.</strong>':''}
    ${mine?`<div class="row"><button type="button" data-resa="bon">Bon de réservation · PDF</button>
      ${r.soldAt.length?'<button type="button" data-resa="confirmation">Confirmation de réservation · PDF</button>':''}</div>`:''}
    <h3>${countLabel(r.travelers.length)}</h3>
    <ol>${r.travelers.map((t,i)=>`<li><bdi>${esc(t.name)}</bdi> · ${genderLabel(t.gender)}${i?'':' · Responsable'}</li>`).join('')}</ol>
    <p>Couples · ${r.couples}${r.beds.length?' · Chambre de '+r.beds[0]+' lits':''}</p>
    <p>Contact · <bdi>${esc(r.contact)}</bdi></p>${r.note?'<p>'+esc(r.note)+'</p>':''}
    <h3>Prix à la réservation</h3>
    <p class="money">${r.travelers.length} × ${fmt(s.unitPriceXaf)} = ${fmt(s.totalXaf)}</p>
    ${s.depositTotalXaf.length?'<p>Acompte · '+fmt(s.depositTotalXaf[0])+' pour le groupe</p>':''}
    <p>${esc(s.paymentInfo||'Consultez le vendeur pour les modalités de paiement.')}</p>
    ${r.declaredPaidAt.length?'<p>Paiement déclaré le '+date(r.declaredPaidAt[0])+(r.paymentRef.length?' · '+esc(r.paymentRef[0]):'')+'</p>':''}
    ${r.soldAt.length?`<p>Reçu à la vente du ${date(r.soldAt[0])} · ${fmt(r.paidXaf[0])}</p>
      <p>${r.cancelledAt.length?'Reste au moment de la vente':'Reste à payer'} · ${fmt(s.totalXaf-r.paidXaf[0])}</p>`:''}
    ${claim?`<strong>Réclamation ouverte le ${date(claim.at)}</strong>${sales?'':'<p>'+esc(claim.text)+'</p>'}`:''}
    ${r.hasProof?'<button type="button" data-resa="proof">Voir la preuve</button><div id="photoProof"></div>':'<small>Aucune preuve jointe.</small>'}
    ${mine&&r.soldAt.length?'<p>La vente fige la preuve, même après annulation.</p>':''}
    ${mine&&claim&&r.hasProof&&!r.soldAt.length?'<p>La réclamation fige la photo. Elle reste comptée dans votre stockage.</p>':''}
  </article>`;
}

const action=(op,title,body,button)=>`
  <details class="card" data-resa="${op}">
    <summary>${title}</summary>
    <form class="stack" autocomplete="off">${body}
      <button type="submit" class="${op==='cancel'||op==='remove'?'danger':'primary'}">${button}</button>
    </form>
  </details>`;
function controls(r,a,settings,esc){
  const common=a.declare||a.attach?
    `<small>Le service autorise jusqu’à ${setting(settings,'reservation.paymentEdits')} corrections de référence et dépôts de photo au total. Le premier appui sur « J’ai payé » ne consomme aucune correction.</small>`:'';
  const proofWarning='Une réclamation fige toute preuve jointe jusqu’à sa clôture.';
  return `${common}
    ${a.declare?action('declare',r.declaredPaidAt.length?'Modifier la référence':'J’ai payé',`
      <p>Vous signalez un paiement fait directement au vendeur. Seul le vendeur confirme la vente.</p>
      <label>Référence fictive (facultatif)<input name="ref" value="${esc(r.paymentRef[0]||'')}"></label>`,
      'Enregistrer la déclaration'):''}
    ${a.attach?action('attach',r.hasProof?'Remplacer la preuve':'Joindre une preuve',`
      <p>Utilisez une image fictive. La preuve est visible du vendeur et, en cas de réclamation, du propriétaire. Stockage autorisé par compte · ${fmtBytes(setting(settings,'proofBytes.perAccount'))}.</p>
      ${r.claim.length?'<strong>'+proofWarning+' Vérifiez cette première photo avant l’envoi.</strong>':''}
      <label>Photo de preuve<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required></label>
      <div data-preview role="status"></div>`,'Enregistrer la preuve'):''}
    ${a.remove?action('remove','Retirer la photo',`
      <p>Le retrait libère du stockage. Il conserve la déclaration et ne restitue aucune correction.
      ${r.cancelledAt.length?'Après cette annulation, aucun nouveau dépôt ne sera possible.':''}</p>`,'Confirmer le retrait'):''}
    ${a.sell?action('sell','Vendu',`
      <p>Vérifiez le paiement. Total · ${fmt(r.snapshot.totalXaf)}.
      ${r.hotels.length?'La vente retire '+r.travelers.length+' place(s) dans chaque hôtel de cette option.':'Cette prestation est sans compteur de places.'}</p>
      <label>Montant reçu (FCFA)<input type="number" min="0" step="1" max="${r.snapshot.totalXaf}" name="paid" required></label>
      <output aria-live="polite"></output>`,'Confirmer « Vendu »'):''}
    ${a.claim?action('claim','Ouvrir une réclamation',`
      <p>Le propriétaire pourra consulter le dossier, votre numéro et votre preuve éventuelle. Le vendeur verra uniquement l’existence et la date de la réclamation. ${proofWarning} La clôture sera disponible ultérieurement.</p>
      <label>Décrivez le problème fictif<textarea name="reason" required></textarea></label>`,'Envoyer la réclamation'):''}
    ${a.cancel?action('cancel','Annuler la réservation',`
      <p>${r.soldAt.length&&r.hotels.length?'Les places reviendront aux hôtels débités encore dans l’offre, dans la limite du plafond.':''}
      Aucun remboursement automatique. L’annulation est définitive.</p>
      <label>Motif de l’annulation<textarea name="reason" required></textarea></label>`,'Confirmer l’annulation'):''}`;
}
function fmtBytes(n){return new Intl.NumberFormat('fr-FR',{maximumFractionDigits:6}).format(Number(n)/1e6)+' Mo'}
function paidAmount(form,total){
  const amount=form.elements.paid.value;
  if(!/^\d+$/.test(amount)||BigInt(amount)>total)throw Error('Vérifiez le montant reçu.');
  return BigInt(amount);
}
function operation(op,form,r,preview){
  switch(op){
    case 'declare':{
      const ref=field(form,'ref',80,'Référence',true);
      return ['declarePaid',ref?[ref]:[]];
    }
    case 'attach':return ['setProof','image/jpeg',preview()];
    case 'remove':return ['removeProof'];
    case 'claim':return ['openClaim',field(form,'reason',1000,'Réclamation')];
    case 'sell':return ['markSold',paidAmount(form,r.snapshot.totalXaf)];
    case 'cancel':return ['cancelReservation',field(form,'reason',300,'Motif')];
    default:throw mismatch();
  }
}

async function detail(ui,page,args){
  const sales=page==='resa-sale',mine=page==='resa-detail',listPage=sales?'ventes':mine?'dossiers':'reclamations';
  const {id,feedback,...back}=args;
  const r=sales?(await sellerRows(ui,args)).items.find(row=>row.id===id):
    await ui.call(mine?'myReservation':'claimReservation',id);
  if(!r&&sales)return ui.go('ventes',{seller:args.seller});
  if(!r||r.id!==id||(mine&&r.account!==ui.account)||(page==='resa-claim'&&!r.claim.length))throw mismatch();
  const a=allowed(r,page,ui.can);
  const settings=a.declare||a.attach?await ui.call('settings'):[];
  if(!ui.current())return;
  ui.show(`<div class="stack">
    <div class="row"><button type="button" data-resa="back">Retour à la liste</button>
    <button type="button" data-resa="refresh">Actualiser le dossier</button></div>
    ${details(r,page,ui.esc)}${controls(r,a,settings,ui.esc)}
  </div>`);
  const get=op=>ui.root.querySelector('[data-resa="'+op+'"]');
  const refresh=()=>ui.go(page,{...back,id});
  click(ui,get('back'),()=>ui.go(listPage,back));
  click(ui,get('refresh'),refresh);
  for(const doc of ['bon','confirmation'])click(ui,get(doc),async()=>{
    const now=await ui.call('myReservation',id);
    if(!ui.current())return;
    if(now.account!==ui.account||now.id!==id)throw mismatch();
    downloadPDF(now,doc==='confirmation');
    if(now.version!==r.version)await refresh();
  });
  click(ui,get('proof'),()=>showProof(ui,id));
  const preview=a.attach?preparePhoto(ui,get('attach').querySelector('form'),Number(setting(settings,'photo.maxBytes'))):null;
  if(a.sell){
    const form=get('sell').querySelector('form'),output=form.querySelector('output');
    form.oninput=()=>{
      try{output.textContent='Reste à payer · '+fmt(r.snapshot.totalXaf-paidAmount(form,r.snapshot.totalXaf))}
      catch{output.textContent=''}
    };
  }
  for(const [op,enabled] of Object.entries(a)){
    if(!enabled)continue;
    submit(ui,get(op).querySelector('form'),async form=>{
      const [method,...rest]=operation(op,form,r,preview);
      let message;
      try{await ui.call(method,id,r.version,...rest)}
      catch(err){
        // Une vente refusée faute de places peut poser une alerte sans modifier la version.
        message={
          full:'Places insuffisantes. Aucune vente confirmée. Consultez le dossier.',
          unknown:'Confirmation non reçue. Vérifiez l’état relu avant toute nouvelle action.',
          stale:'Le dossier a changé. Vérifiez sa nouvelle version avant de continuer.'
        }[err.code];
        if(!message)throw err;
      }
      if(ui.current())await ui.go(page,{...args,feedback:message||'Opération enregistrée.'});
    });
  }
  if(feedback)ui.notice(feedback);
}

export async function reservations(ui,page,args={}){
  if(page==='verifier')return verify(ui);
  if(page==='reclamations'||page==='resa-claim'){
    if(!ui.admin)throw mismatch();
  }else if(ui.account==null)throw mismatch();
  switch(page){
    case 'reserver':return bookingForm(ui,args.offer);
    case 'dossiers':case 'ventes':case 'reclamations':return list(ui,page,args);
    case 'resa-detail':case 'resa-sale':case 'resa-claim':return detail(ui,page,args);
    default:throw mismatch();
  }
}
