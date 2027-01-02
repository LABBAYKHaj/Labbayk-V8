import {borne} from './contrat.js';
const text=(fd,k)=>String(fd.get(k)??'').trim();
function motif(ui,title,button,ref,callback){
  const repere=' · avis '+ref;
  return '<details><summary>'+ui.esc(title)+'</summary>'+ui.form(button+repere,
    '<label>Motif'+ui.esc(repere)+'<textarea name="reason" rows="2" required></textarea></label>',fd=>{
      const reason=text(fd,'reason');
      if(!reason)throw Error('Saisissez le motif.');
      return callback(borne(reason,300,'le motif'));
    })+'</details>';
}
const nombre=n=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(Number(n)/100);
function score(label,value){
  const s=value[0];
  return '<div><p class="eyebrow">'+label+'</p>'+(s?
    '<strong>'+nombre(s.average100)+' <small>/ 5</small></strong><p>'+s.count+' avis</p>':
    '<p>Note non publiée</p>')+'</div>';
}
function contenu(ui,r){
  const {esc,date}=ui;
  const reply=r.reply[0];
  const stars=Number.isInteger(r.rating)&&r.rating>=1&&r.rating<=5?
    '<span class="stars" role="img" aria-label="'+r.rating+' sur 5">'+'★'.repeat(r.rating)+'☆'.repeat(5-r.rating)+'</span>':'';
  return '<div class="row apart"><strong>'+esc(r.displayName)+'</strong>'+stars+'</div>'+
    '<p class="muted">'+esc(r.offerTitle)+' · '+esc(date(r.at))+
    (r.editedAt?.length?' · Modifié le '+esc(date(r.editedAt[0])):'')+'</p>'+
    '<p class="message">'+esc(r.comment)+'</p>'+
    (reply?'<blockquote><strong>Réponse de l’agence</strong><p>'+esc(reply.text)+'</p>'+
      '<small>'+esc(date(reply.at))+'</small></blockquote>':'');
}
function liste(p,render){
  return p.items.length?p.items.map(r=>'<article class="card stack">'+render(r)+'</article>').join('')+
    p.pager:'<p class="card muted">Aucun avis dans cette liste.</p>';
}
const same=(s,t)=>['agency','provider'].some(k=>Object.hasOwn(s,k)&&s[k]===t[k]);
export async function publics(ui){
  const {seller,offer,params,call,action,go}=ui;
  const agency=params.filter==='agency';
  const filter={seller:[seller],offer:agency?[]:[offer]};
  const [sr,or,p]=await Promise.all([call('sellerRating',seller),call('offerRating',offer),
    ui.page('publicReviews',filter)]);
  if(p.items.some(r=>!same(seller,r.seller)||(!agency&&r.offer!==offer)||r.hidden||
    'reservation' in r||'account' in r))throw Error('Liste des avis incohérente.');
  let position=params.offset??0n;
  return '<section class="scores">'+score('Note de l’offre',or)+score('Note de l’agence',sr)+'</section>'+
    '<div class="tabs row">'+action('Cette offre',()=>go({}),agency?'':'active')+
    action('Toute l’agence',()=>go({filter:'agency'}),agency?'active':'')+'</div>'+
    liste(p,r=>{
      const card=contenu(ui,r);
      if(ui.role==='public')return card;
      position+=1n;
      const rang=position+' sur '+p.total;
      if(ui.role==='admin')return card +
        '<p>Le retrait de sûreté masque la dernière version de cet avis, même modifiée depuis votre lecture.</p>'+
        motif(ui,'Retrait de sûreté · avis '+rang,'Confirmer le retrait de sûreté',rang,
          reason=>ui.write('setReviewHidden',r.id,0n,true,reason));
      return card+motif(ui,'Signaler cet avis ('+rang+')','Envoyer le signalement',rang,
        reason=>ui.write('reportReview',r.id,reason));
    });
}
async function reviewLimit(ui){
  const rows=(await ui.call('settings')).filter(row=>row?.key==='review.commentMax');
  const value=rows[0]?.value;
  // Bornes du lot 3b, jamais de valeur de secours si le réglage est absent.
  if(rows.length!==1 || typeof value!=='bigint' || value<100n || value>1000n)
    throw Error('Limite des commentaires indisponible. Relisez votre espace.');
  return Number(value);
}
const limitHint=max=>(max===1000?'1 000':String(max))+' caractères maximum.';

export async function personnel(ui){
  const {call,reservation,esc,date}=ui;
  const state=await call('myReview',reservation);
  const r=state.review[0],blocked=state.post[0];
  if(r&&(r.reservation!==reservation||r.offer!==ui.offer||!same(r.seller,ui.seller)))
    throw Error('Cet avis ne correspond pas au dossier.');
  const deadline=state.until.length?'<p class="muted">Échéance le '+esc(date(state.until[0]))+' (Bangui)</p>':'';
  const summary=r?'<article class="card stack"><span class="badge">'+(r.hidden?'Avis masqué':'Avis publié')+
    '</span>'+contenu(ui,r)+'</article>':'';
  if(blocked)return summary+'<section class="card stack"><h2>Avis indisponible</h2><p>'+
    ('notSold' in blocked?'La vente reste à confirmer.':'Le délai de publication ou de modification est terminé.')+
    '</p>'+deadline+'</section>';
  const max=await reviewLimit(ui);
  const rating=[1,2,3,4,5].map(n=>'<label><input type="radio" name="rating" value="'+n+
    '" required '+(r?.rating===n?'checked':'')+'><span>'+n+' ★</span></label>').join('');
  const fields='<fieldset><legend>Votre note sur 5</legend><div class="rating">'+rating+'</div></fieldset>'+
    '<label>Prénom affiché<input name="displayName" autocomplete="off" required value="'+esc(r?.displayName)+'"></label>'+
    '<label>Votre commentaire (facultatif)<textarea name="comment" rows="4">'+esc(r?.comment)+'</textarea></label>'+
    '<p class="muted">'+limitHint(max)+' Votre prénom et votre avis seront publics. Évitez les coordonnées et les numéros de dossier.</p>';
  return summary+'<section class="card stack"><h2>'+(r?'Modifier mon avis':'Comment s’est passé votre séjour ?')+'</h2>'+
    deadline+ui.form(r?'Enregistrer mon avis':'Publier mon avis',fields,fd=>{
      const rating=Number(fd.get('rating')), displayName=text(fd,'displayName'), comment=text(fd,'comment');
      if(!Number.isInteger(rating)||rating<1||rating>5||!displayName)
        throw Error('Vérifiez votre note, le prénom et la longueur du commentaire.');
      borne(displayName,40,'le prénom');
      borne(comment,max,'le commentaire');
      return ui.write('postReview',reservation,r?.version??0n,{rating,displayName,comment});
    })+'</section>';
}
export async function agence(ui){
  const p=await ui.page('sellerReviews',ui.seller);
  if(p.items.some(r=>'reservation' in r||'account' in r))throw Error('Liste des avis incohérente.');
  const max=p.items.some(r=>!r.reply.length)?await reviewLimit(ui):null;
  return '<h2>Avis reçus</h2>'+liste(p,r=>(r.hidden?'<span class="badge">Masqué</span>':'')+
    contenu(ui,r)+(r.reply.length?'':ui.form('Publier la réponse',
    '<label>Réponse publique de l’agence<textarea name="reply" rows="2" required></textarea></label>'+
    '<p class="muted">Une seule réponse par avis. '+limitHint(max)+'</p>',fd=>{
      const reply=text(fd,'reply');
      if(!reply)throw Error('Saisissez votre réponse.');
      return ui.write('replyReview',r.id,r.version,borne(reply,max,'la réponse'));
    })));
}
export async function moderation(ui){
  const {params,esc,action,go}=ui;
  const hidden=params.hidden===true, p=await ui.page('reviewReports',hidden);
  if(p.items.some(r=>r.hidden!==hidden||(!hidden&&!r.reports)||'reservation' in r||'account' in r))
    throw Error('Liste de modération incohérente.');
  return '<div class="tabs row">'+action('Avis signalés',()=>go({}),hidden?'':'active')+
    action('Avis masqués',()=>go({hidden:true}),hidden?'active':'')+'</div>'+
    liste(p,r=>'<p class="eyebrow">Avis nº '+esc(r.review)+' · Signalements reçus '+esc(r.reports)+'</p>'+
      (r.reports?contenu(ui,r):'<p>Contenu non affiché</p>')+
      (r.reports && r.lastReason.length?'<p>Dernier signalement · '+esc(r.lastReason[0])+'</p>':'')+
      (hidden?'<p>Masqué '+(r.hiddenAt.length?'le '+esc(ui.date(r.hiddenAt[0])):'')+' · '+esc(r.hiddenReason[0])+'</p>':'')+
      motif(ui,(hidden?'Rétablir cet avis nº ':'Masquer cet avis nº ')+r.review,
        hidden?'Confirmer le rétablissement':'Confirmer le masquage','nº '+r.review,
        reason=>ui.write('setReviewHidden',r.review,r.version,!hidden,reason)));
}
