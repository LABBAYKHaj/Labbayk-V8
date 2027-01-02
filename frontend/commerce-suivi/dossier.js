import {chambres,couples} from './chambres.js';
import {paiements,recu,verifier} from './paiements.js';
import {pieces,plan,tableau} from './plans.js';

const size=20n;
const sameSeller=(a,b)=>a&&b&&['agency','provider'].some(k=>Object.hasOwn(a,k)&&a[k]===b[k]);
const status=r=>Object.keys(r.status)[0];
const states={sold:'Vendu',cancelled:'Annulé',reserved:'Réservé'};
const stale=()=>{throw Error('Le dossier a changé. Actualisez la liste.')};

export function checkFile(f,r,seller){
  if(!f || !r || f.reservation!==r.id || f.code!==r.code || status(f)!==status(r) ||
     !Object.hasOwn(states,status(f)) || seller&&!sameSeller(seller,r.seller))stale();
  if(!seller && ('placements' in f || f.steps.some(x=>'note' in x) || f.beds.some(x=>'occupants' in x)))stale();
  if(f.ledger.reservation!==r.id || f.ledger.totalXaf!==r.snapshot.totalXaf)stale();
}

export async function roomPage(call,offer,hotel){
  const head=await call('offerRooms',offer,hotel,0n,size);
  const items=[...head.items];
  while(BigInt(items.length)<head.total){
    const page=await call('offerRooms',offer,hotel,BigInt(items.length),size);
    if(page.setVersion!==head.setVersion || page.anchor!==head.anchor ||
        page.total!==head.total || !page.items.length)stale();
    items.push(...page.items);
  }
  if(BigInt(items.length)!==head.total)stale();
  return {...head,items};
}

function pager(ui,p,route){
  const offset=route.offset??0n;
  if(route.anchor!=null && route.anchor!==p.anchor)stale();
  const move=(label,next)=>ui.action(label,()=>ui.go({...route,offset:next,anchor:p.anchor}));
  const end=offset+BigInt(p.items.length);
  return p.total<=size?'':'<div class="row">'+
    (offset?move('Précédent',offset-size):'')+'<span>'+(offset+1n)+' – '+end+' sur '+p.total+'</span>'+
    (end<p.total?move('Suivant',end):'')+'</div>';
}
const sellerList=(ui,offset)=>ui.call('sellerReservations',ui.seller,{status:[],offer:[]},offset,size);
async function list(ui,route){
  const offset=route.offset??0n;
  const p=ui.seller?await sellerList(ui,offset):await ui.call('myReservations',offset,size);
  const cards=p.items.map(r=>{
    if(ui.seller&&!sameSeller(ui.seller,r.seller))stale();
    const open=()=>ui.go({view:'file',id:r.id,offset,code:r.code,tab:'summary'});
    return '<article class="card stack"><div class="row"><span class="badge">'+states[status(r)]+
      '</span><strong>'+ui.esc(r.code)+'</strong></div><h3>'+ui.esc(r.snapshot.offerTitle)+'</h3><p>'+
      ui.esc(r.snapshot.sellerName)+' · '+r.travelers.length+' voyageur(s)</p>'+
      (r.soldAt.length?ui.action('Ouvrir le dossier',open,'primary'):'<p>Le suivi commence après la vente.</p>')+'</article>';
  }).join('');
  return '<h2>'+(ui.seller?'Dossiers de l’agence':'Mes dossiers')+'</h2>'+
    (cards?'<div class="grid">'+cards+'</div>':'<p class="card">Aucune réservation.</p>')+pager(ui,p,route);
}
function summary(ui,f,r){
  const p=f.progress;
  const payment='cancelled' in f.status
    ? ['Solde à l’annulation',ui.money(f.ledger.dueXaf)]
    : ['Paiement',p.paymentComplete?'Soldé':ui.money(f.ledger.dueXaf)+' à régler'];
  return '<section class="card stack"><h2>Préparation du départ</h2><div class="grid">'+
    [payment,
     ['Pièces validées',p.docsValidated+' / '+p.docsTotal],
     [ui.seller?'Lits attribués':'Lits publiés',p.bedsAssigned+' / '+p.bedsTotal],
     ['Étapes obligatoires',p.stepsDone+' / '+p.stepsRequired]]
      .map(([title,value])=>'<div><div class="muted">'+title+'</div><strong>'+value+'</strong></div>').join('')+
    '</div><h3>Voyageurs</h3><ul>'+r.travelers.map(t=>'<li dir="auto">'+ui.esc(t.name)+'</li>').join('')+'</ul></section>';
}
async function file(ui,route){
  const {id,offset,code,tab}=route;
  const seller=!!ui.seller;
  const r=seller?(await sellerList(ui,offset)).items.find(x=>x.id===id):await ui.call('myReservation',id);
  if(!r || r.id!==id || r.code!==code || !r.soldAt.length || seller&&!sameSeller(ui.seller,r.seller))stale();
  const f=await ui.call(seller?'sellerFile':'myFile',id);
  checkFile(f,r,ui.seller);
  const tabs=[['summary','Avancement'],['ledger','Versements'],['docs','Pièces et étapes'],['beds','Hébergement']];
  if(seller&&ui.can('sell'))tabs.push(['plan','Plan de l’offre']);
  const title='cancelled' in f.status?'Vente annulée':f.progress.ready?'Prêt au départ':'En préparation';
  const head='<section class="card stack"><div class="row"><span class="badge ready">'+title+
    '</span><strong>'+ui.esc(code)+'</strong></div><h2>'+ui.esc(r.snapshot.offerTitle)+'</h2>'+
    '<div class="row">'+tabs.map(([key,label])=>ui.action(label,()=>ui.go({...route,tab:key}),tab===key?'primary':'')).join('')+'</div></section>';
  let body;
  switch(tab){
    case 'summary':body=summary(ui,f,r);break;
    case 'ledger':body=paiements(ui,f,r,seller);break;
    case 'docs':body=pieces(ui,f,r,seller);break;
    case 'beds':
      body=couples(ui,f,r,seller);
      if(seller){
        const pages=[];
        for(const hotel of r.hotels)pages.push(await roomPage(ui.call,r.offer,hotel));
        body+=chambres(ui,f,r,pages);
      }
      break;
    case 'plan':
      if(!seller||!ui.can('sell'))stale();
      ui.settings=await ui.call('settings');
      body=plan(ui,await ui.call('offerPlan',r.offer),r.offer);break;
    default:stale();
  }
  return head+body;
}
async function box(ui,route){
  const p=await ui.call('myBox',route.offset??0n,size);
  const rows=p.items.map(item=>{
    const kind=Object.keys(item.kind)[0], receipt=kind==='receipt';
    const title={receipt:'Reçu',voucher:'Bon de réservation',confirmation:'Confirmation de vente'}[kind];
    if(!title)stale();
    const download=async()=>{
      const r=await ui.call('myReservation',item.reservation);
      if(r.id!==item.reservation||item.void)stale();
      if(receipt){
        const f=await ui.call('myFile',item.reservation);
        checkFile(f,r,null);
        const payment=f.ledger.payments.find(x=>x.id===item.kind.receipt);
        if(!payment || payment.receipt!==item.number || payment.reversedAt.length)stale();
        if(ui.current())await recu(f,r,payment.id);
      }else{
        if(r.code!==item.number||'cancelled' in r.status||kind==='confirmation'&& !r.soldAt.length)stale();
        const {downloadPDF}=await import('./bon.js');
        if(ui.current())downloadPDF(r,kind==='confirmation');
      }
    };
    return '<article class="card stack"><span class="badge">'+(item.void?'Annulé':'Valide')+'</span><h3>'+title+'</h3><p>'+
      ui.esc(item.number)+' · '+ui.esc(ui.date(item.at))+'</p>'+
      (item.void?'':ui.action(receipt?'Télécharger le reçu':kind==='voucher'?'Télécharger le bon':'Télécharger la confirmation',download))+'</article>';
  }).join('');
  return '<h2>Mes documents</h2><div class="grid">'+(rows||'Aucun document.')+'</div>'+pager(ui,p,route);
}
export function routes(role,profile){
  const tabs=profile.admin?[['model','Modèle'],['status','État du service']]:
    profile.seller?[['list','Dossiers'],['dashboard','Tableau de bord']]:
    role==='client'?[['list','Mes dossiers'],['box','Mes documents']]:[];
  return [...tabs,['verify','Vérifier un reçu']];
}
export async function render(ui,route){
  switch(route.view){
    case 'list':return list(ui,route);
    case 'file':return file(ui,route);
    case 'box':return box(ui,route);
    case 'verify':return verifier(ui);
    case 'dashboard':{
      const d=await ui.call('dashboard',ui.seller);
      const stock=await ui.call('sellerStock',ui.seller,route.offset??0n,size);
      return tableau(ui,d,stock.items)+pager(ui,stock,route);
    }
    case 'model':
      ui.settings=await ui.call('settings');
      return plan(ui,await ui.call('planModel'),null);
    case 'status':{
      const s=await ui.call('trackStatus');
      return '<section class="card stack"><h2>Activité du service</h2><div class="grid">'+
        [['Plans',s.plans],['Chambres',s.rooms],['Versements',s.payments],['Traces',s.events+' / '+s.eventsMax],['Sans trace',s.unlogged]]
          .map(([title,n])=>'<div>'+title+'<br><strong>'+ui.esc(n)+'</strong></div>').join('')+'</div></section>';
    }
    default:throw Error('Vue indisponible.');
  }
}
