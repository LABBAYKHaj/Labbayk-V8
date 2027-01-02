import {borne} from './contrat.js';
const iso=day=>String(day).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');
function jour(day){
  const time=new Date(day+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(time.getTime())||
    time.toISOString().slice(0,10)!==day)throw Error('Vérifiez la date d’échéance.');
  return Number(day.replaceAll('-',''));
}
export function saisie(data,today=Number(new Date().toISOString().slice(0,10).replaceAll('-',''))){
  const field=k=>String(data.get(k)??'').trim();
  const country=field('country').toUpperCase(), authority=field('authority'), number=field('number');
  if(!/^[A-Z]{2}$/.test(country)||!authority||!number||!/^\d{4}$/.test(field('season')))
    throw Error('Renseignez le pays, l’autorité, le numéro et la saison.');
  borne(authority,120,'l’autorité');
  borne(number,60,'le numéro');
  const season=Number(field('season')),validUntil=jour(field('validUntil'));
  if(season<1400||season>1600)throw Error('Vérifiez la saison hégirienne (1400 à 1600).');
  if(validUntil<20260101||validUntil>21001231||validUntil<today)
    throw Error('Vérifiez l’échéance. Elle doit être comprise entre aujourd’hui (UTC) et fin 2100.');
  return {country,authority,number,season,validUntil};
}
export async function agrement(ui){
  const {agency,role,esc,call,write,form}=ui;
  const admin=role==='admin';
  const state=admin?await call('sellerHajjApproval',agency):{approval:await call('hajjApproval',agency)};
  const a=state.approval[0];
  if(admin&&a&&a.agency!==agency)throw Error('L’agrément ne correspond pas à cette agence.');
  const info=a?'<div class="row"><span class="badge">'+(admin&&a.expired?'Échu':'En cours')+'</span>'+
      '<span class="muted">Saison '+esc(a.season)+' H (année hégirienne)</span></div><h2>Agrément Hajj · '+esc(a.country)+'</h2>'+
      '<p>Autorité de délivrance<br><strong>'+esc(a.authority)+'</strong></p>'+
      '<dl><dt>Numéro</dt><dd>'+esc(a.number)+'</dd><dt>Échéance</dt><dd>'+
      esc(iso(a.validUntil).split('-').reverse().join('/'))+'</dd></dl>':
    '<h2>Agrément Hajj</h2><p>Aucun agrément en cours pour cette agence.</p>';
  const card='<section class="stack card">'+info+'</section>';
  if(!admin)return card;
  const field=(label,key,attr,value)=>'<label>'+label+'<input required name="'+key+'" '+attr+' value="'+esc(value)+'"></label>';
  const fields='<p class="muted">Reprenez les mentions du document fictif délivré par l’autorité nationale.</p>'+
    '<div class="grid">'+field('Pays (code à deux lettres)','country','maxlength="2" pattern="[A-Za-z]{2}"',a?.country)+
    field('Saison hégirienne','season','inputmode="numeric" pattern="[0-9]{4}"',a?.season)+'</div>'+
    field('Autorité nationale','authority','',a?.authority)+field('Numéro d’agrément','number','',a?.number)+
    field('Échéance','validUntil','type="date"',a?iso(a.validUntil):'');
  const grant=form(a?'Renouveler l’agrément':'Enregistrer l’agrément',fields,
    fd=>write('setHajjApproval',agency,state.version,saisie(fd,ui.today)));
  const revoke=a?'<details><summary>Retirer l’agrément</summary>'+
    form('Confirmer le retrait','<p>Les ventes passées restent enregistrées. Le retrait ne concerne pas l’Omra.</p>',
      ()=>write('setHajjApproved',agency,state.version,false),'danger')+'</details>':'';
  return '<div class="grid"><div class="stack">'+card+revoke+'</div><section class="card stack"><h2>Document officiel</h2>'+grant+'</section></div>';
}
export async function synthese(ui){
  const status=await ui.call('careStatus');
  const labels={openClaims:'Réclamations ouvertes',closedClaims:'Réclamations closes',
    openSellerCases:'Dossiers d’agence ouverts',closedSellerCases:'Dossiers d’agence clos',
    reviews:'Avis',hiddenReviews:'Avis masqués',reviewReports:'Avis visibles signalés',
    hajjApprovals:'Agréments Hajj',hajjExpired:'Agréments échus'};
  return '<h2>Vue d’ensemble</h2><div class="grid metrics">'+Object.entries(labels).map(([k,v])=>
    '<div class="card"><strong>'+ui.esc(status[k])+'</strong><p>'+v+'</p></div>').join('')+'</div>';
}
