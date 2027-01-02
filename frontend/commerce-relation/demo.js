// LAB 3b. Jeu fictif dans l'onglet, sans persistance, identité réelle ou réseau.
// Ces réponses simulent le contrat. Elles ne prouvent pas les droits du service.
// Le vendeur de la démo est un chef d'agence. Les tests couvrent aussi le
// prestataire en son nom propre, sur un jeu de réservations distinct.
const agency=1n, offer=1n, offerTitle='Séjour à La Mecque';
const day=86400000000000n;
const err=(name,value=null)=>({err:{[name]:value}});
const invalid=field=>err('invalid',field);
const ok=value=>({ok:value});
const text=value=>typeof value==='string' && value.trim()!=='';
const sameVariant=(value,key,id)=>value!=null&&Object.keys(value).length===1&&Object.hasOwn(value,key)&&value[key]===id;
const pick=(row,keys)=>Object.fromEntries(keys.split(' ').map(key=>[key,row[key]]));
const reviewKeys='id at offer offerTitle displayName rating comment editedAt reply';
const publicApproval='country authority number season validUntil';
const closedKeys='id reservation code openedAt closedAt conclusion';

function validDay(value){
  if(!Number.isInteger(value)||value<20260101||value>21001231)return false;
  const s=String(value),iso=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6);
  return Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().startsWith(iso);
}
function booking(id,sold,seller){
  return {
    id,account:id,code:'DEMO-00'+id,seller,offer,option:1n,status:{sold:null},version:1n,
    createdAt:sold-day,updatedAt:sold,soldAt:[sold],declaredPaidAt:[],paidXaf:[200000n],
    cancelReason:[],cancelledAt:[],cancelledBySeller:[],paymentRef:[],claim:[],hasProof:false,
    hotels:[1n],contact:'',note:'',placesCheckAt:[],placeAlertAt:[],beds:[2],couples:0,
    travelers:[{name:'Voyageur fictif '+id,gender:{man:null}}],
    snapshot:{offerTitle,sellerName:'agency' in seller?'Agence Démo':'Prestataire Démo',optionLabel:'Chambre double',kind:{omra:null},
      rubric:{lodging:null},tier:[],departure:[],return:[],hotelNames:['Hôtel Démo'],paymentInfo:'',
      unitPriceXaf:300000n,totalXaf:300000n,depositXaf:[],depositTotalXaf:[]}
  };
}

export function createDemo({now=Date.now,providerId,moderationLog=[],moderationLimit=Infinity,reportsPerDay=10,commentMax=1000,openPerSeller=20}={}){
  const isAgency=providerId===undefined;
  const seller=isAgency?{agency}:{provider:providerId};
  const sameSeller=s=>isAgency?sameVariant(s,'agency',agency):sameVariant(s,'provider',providerId);
  const clock=()=>BigInt(now())*1000000n;
  const today=()=>Number(new Date(now()).toISOString().slice(0,10).replaceAll('-',''));
  const start=clock();
  let anchor=1n;
  function changed(value){anchor++;return ok(value)}
  function page(rows,offset,limit){
    const items=rows.slice(Number(offset),Number(offset+limit));
    return ok({items,total:BigInt(rows.length),anchor});
  }

  const mine=booking(1n,start-8n*day,seller),other=booking(2n,start-7n*day,seller);
  other.claim=[{at:start-day,text:'Le reçu de mon acompte manque dans le dossier.'}];
  other.updatedAt=other.claim[0].at;
  const reservations=[mine,other],closed=[],sellerKeys=new Map();
  const cases=[
    {id:2n,reservation:other.id,code:other.code,version:1n,at:start-day,closedAt:[],conclusion:[],
      text:'La liste transmise à l’hôtel comporte un doublon.'},
    {id:1n,reservation:mine.id,code:mine.code,version:2n,at:start-5n*day,closedAt:[start-4n*day],
      text:'Le nom de la chambre est à rectifier.',conclusion:['Rectification confirmée par l’hôtel.']}
  ];
  let nextCase=3n;
  const reviews=[
    ['Amina',5,'L’équipe nous a accompagnés dès notre arrivée.'],
    ['Idriss',4,'Le trajet était bien organisé. Le départ a pris du retard.'],
    ['Mariam',3,'Les horaires ont changé la veille du départ.'],
    ['Ali',2,'Ce message fictif est en cours de modération.']
  ].map(([displayName,rating,comment],i)=>({
    id:BigInt(i+1),at:start-BigInt(i+2)*day,version:1n,offer,offerTitle,displayName,rating,comment,
    reply:[],editedAt:[],hidden:i===3,hiddenAt:i===3?[start-day]:[],hiddenReason:i===3?['Vérification en cours']:[],
    reports:i===1?1n:0n,lastReason:i===1?['Contenu à vérifier']:[],lastAt:i===1?[start-day]:[],reporters:new Set()
  }));
  let ownReview;
  const visible=()=>reviews.filter(r=>!r.hidden);
  function rating(match){
    const list=visible();
    if(!match||list.length<3)return ok([]);
    const total=list.reduce((sum,r)=>sum+r.rating,0);
    return ok([{count:BigInt(list.length),average100:BigInt(Math.round(total*100/list.length))}]);
  }
  function reviewRight(){
    const until=ownReview?[ownReview.at+30n*day]:[];
    const post=until.length&&clock()>until[0]?[{tooLate:null}]:[];
    const review=ownReview?[{...pick(ownReview,reviewKeys+' version hidden'),seller,reservation:mine.id}]:[];
    return {post,until,review};
  }
  function claimRight(){
    const last=closed.find(c=>c.reservation===mine.id);
    const until=last?[last.closedAt+30n*day]:[];
    const open=mine.claim.length?[{alreadyOpen:null}]:last&&clock()>until[0]?[{tooLate:null}]:[];
    return {open,until};
  }
  const underClaim=id=>reservations.find(r=>r.id===id&&r.claim.length);
  let version=1n;
  let approval={agency,authority:'Autorité de démonstration',country:'CF',number:'LAB-2027-01',
    season:1448,validUntil:20271231,recordedAt:start-day};
  const expired=()=>approval.validUntil<today();

  const common={
    settings(){return [{key:'review.commentMax',value:BigInt(commentMax),min:100n,max:1000n,default:1000n,version:0n}]},
    publicReviews(filter,offset,limit){
      const match=(!filter.offer.length||filter.offer[0]===offer)&&(!filter.seller.length||sameSeller(filter.seller[0]));
      return page(match?visible().map(r=>({...pick(r,reviewKeys),seller})):[],offset,limit);
    },
    sellerRating:s=>rating(sameSeller(s)),
    offerRating:id=>rating(id===offer),
    hajjApproval:id=>ok(id===agency&&approval&&!expired()?[pick(approval,publicApproval)]:[])
  };
  const reportDays=new Map();
  function report(role,id,reason){
    const row=visible().find(r=>r.id===id);
    if(!row)return err('notFound');
    if(!text(reason)||[...reason].length>300)return invalid('reason');
    if(row.reporters.has(role))return err('conflict');
    const date=today(), previous=reportDays.get(role);
    const count=previous?.date===date?previous.count:0;
    if(count>=reportsPerDay)return err('limit');
    reportDays.set(role,{date,count:count+1});
    row.reporters.add(role);
    row.reports++;row.lastReason=[reason];row.lastAt=[clock()];
    return changed(null);
  }

  const pilgrim={
    myReview:id=>id===mine.id?ok(reviewRight()):err('notFound'),
    postReview(id,expected,input){
      if(id!==mine.id)return err('notFound');
      if(reviewRight().post.length)return err('tooLate');
      if(ownReview&&expected===0n)return err('conflict');
      if((ownReview?.version??0n)!==expected)return err('stale');
      const {displayName,comment,rating}=input;
      if(!Number.isInteger(rating)||rating<1||rating>5)return invalid('rating');
      if(!text(displayName)||[...displayName].length>40)return invalid('displayName');
      if(typeof comment!=='string'||[...comment].length>commentMax)return invalid('comment');
      if(ownReview&&ownReview.rating===rating&&ownReview.comment===comment&&ownReview.displayName===displayName)return ok(ownReview.version);
      if(ownReview)ownReview.editedAt=[clock()];
      else{
        ownReview={id:BigInt(reviews.length+1),offer,offerTitle,at:clock(),editedAt:[],reply:[],
          hidden:false,hiddenAt:[],hiddenReason:[],reports:0n,lastReason:[],lastAt:[],reporters:new Set()};
        reviews.unshift(ownReview);
      }
      Object.assign(ownReview,{displayName,comment,rating,version:expected+1n});
      return changed(ownReview.version);
    },
    myReservation:id=>id===mine.id?ok(mine):err('notFound'),
    claimRight:id=>id===mine.id?ok(claimRight()):err('notFound'),
    openClaim(id,expected,message){
      if(id!==mine.id)return err('notFound');
      if(mine.version!==expected)return err('stale');
      if(mine.claim.length)return err('conflict');
      if(claimRight().open.length)return err('forbidden');
      if(!text(message)||[...message].length>1000)return invalid('text');
      mine.updatedAt=clock();mine.claim=[{at:mine.updatedAt,text:message}];
      return changed(++mine.version);
    },
    myClosedClaims(id,offset,limit){
      if(id!==mine.id)return err('notFound');
      return page(closed.filter(c=>c.reservation===id),offset,limit);
    },
    caseNotices(id){
      if(id!==mine.id)return err('notFound');
      // Une clôture vendeur ne modifie ni le contenu ni l'ordre de ces lignes.
      return ok(cases.filter(c=>c.reservation===id).map(c=>({at:c.at})));
    }
  };

  const sellerApi={
    sellerReviews(s,offset,limit){
      if(!sameSeller(s))return err('forbidden');
      return page(reviews.map(r=>pick(r,reviewKeys+' hidden version')),offset,limit);
    },
    replyReview(id,expected,message){
      const r=reviews.find(r=>r.id===id);
      if(!r)return err('forbidden');
      if(r.version!==expected)return err('stale');
      if(r.reply.length)return err('conflict');
      if(!text(message)||[...message].length>commentMax)return invalid('text');
      r.reply=[{at:clock(),text:message}];
      return changed(++r.version);
    },
    sellerClosedClaims(s,offset,limit){
      if(!sameSeller(s))return err('forbidden');
      return page(closed.map(c=>pick(c,closedKeys)),offset,limit);
    },
    mySellerCases:(s,offset,limit)=>sameSeller(s)?page(cases,offset,limit):err('forbidden'),
    openSellerCase(id,key,message){
      const r=reservations.find(r=>r.id===id);
      if(!r)return err('notFound');
      if(!text(key)||[...key].length>64)return invalid('key');
      if(!text(message)||[...message].length>1000)return invalid('text');
      const prior=sellerKeys.get(key);
      if(prior)return prior.reservation===id&&prior.text===message?ok(prior.id):err('conflict');
      if(cases.filter(c=>!c.closedAt.length).length>=openPerSeller)return err('limit');
      const row={id:nextCase++,reservation:id,code:r.code,text:message,at:clock(),
        version:1n,closedAt:[],conclusion:[]};
      cases.unshift(row);sellerKeys.set(key,row);
      return changed(row.id);
    }
  };

  const admin={
    reviewReports(hidden,offset,limit){
      const list=reviews.filter(r=>r.hidden===hidden&&(hidden||r.reports>0n));
      return page(list.map(r=>({
        review:r.id,seller,...pick(r,'at offer offerTitle hidden version reports lastReason lastAt hiddenAt hiddenReason'),
        ...(r.reports?pick(r,'displayName rating comment reply'):{displayName:'',rating:0,comment:'',reply:[]})
      })),offset,limit);
    },
    setReviewHidden(id,expected,hidden,reason){
      const row=reviews.find(r=>r.id===id);
      if(!row)return err('notFound');
      if(!(hidden===true&&expected===0n)&&row.version!==expected)return err('stale');
      if(!text(reason)||[...reason].length>300)return invalid('reason');
      if(row.hidden===hidden)return err('conflict');
      // A15. Un journal de modération plein ne bloque que le rétablissement.
      const at=clock();
      if(moderationLog.length<moderationLimit)moderationLog.push({at,review:id,hidden,reason});
      else if(!hidden)return err('unavailable');
      row.hidden=hidden;row.hiddenAt=hidden?[at]:[];row.hiddenReason=hidden?[reason]:[];
      return changed(++row.version);
    },
    claims(offset,limit){
      return page(reservations.filter(r=>r.claim.length).map(r=>({
        reservation:r.id,seller,code:r.code,at:r.claim[0].at
      })),offset,limit);
    },
    claimReservation(id){
      const r=underClaim(id);
      return r?ok(r):err('forbidden');
    },
    claimLedger(id){
      const r=underClaim(id);
      if(!r)return err('noClaim');
      const paidXaf=r.paidXaf[0],totalXaf=r.snapshot.totalXaf;
      return ok({reservation:id,version:1n,paidXaf,totalXaf,dueXaf:totalXaf-paidXaf,payments:[
        {id,reservation:id,amountXaf:paidXaf,atSale:true,at:r.soldAt[0],receipt:'RECU-'+id,
          method:[],note:'',paidOn:[],reverseReason:[],reversedAt:[]}
      ]});
    },
    closeClaim(id,expected,conclusion){
      const r=underClaim(id);
      if(!r)return err('noClaim');
      if(r.version!==expected)return err('stale');
      if(!text(conclusion)||[...conclusion].length>1000)return invalid('conclusion');
      const [{text:message,at:openedAt}]=r.claim;
      r.updatedAt=clock();r.claim=[];r.hasProof=false;
      closed.unshift({id:nextCase++,reservation:id,code:r.code,text:message,
        openedAt,closedAt:r.updatedAt,conclusion});
      return changed(++r.version);
    },
    closedClaims(offset,limit){
      return page(closed.map(c=>({...pick(c,closedKeys),seller})),offset,limit);
    },
    sellerCases(open,offset,limit){
      return page(cases.filter(c=>!c.closedAt.length===open).map(c=>({
        ...c,seller,status:reservations.find(r=>r.id===c.reservation).status
      })),offset,limit);
    },
    closeSellerCase(id,expected,conclusion){
      const c=cases.find(c=>c.id===id);
      if(!c)return err('notFound');
      if(c.closedAt.length)return err('closed');
      if(c.version!==expected)return err('stale');
      if(!text(conclusion)||[...conclusion].length>1000)return invalid('conclusion');
      c.closedAt=[clock()];c.conclusion=[conclusion];
      return changed(++c.version);
    },
    sellerHajjApproval(id){
      if(id!==agency)return err('notFound');
      return ok({version,approval:approval?[{...approval,expired:expired()}]:[]});
    },
    setHajjApproval(id,expected,input){
      if(id!==agency)return err('notFound');
      if(expected!==version)return err('stale');
      const {country,authority,number,season,validUntil}=input;
      if(typeof country!=='string'||!/^[A-Z]{2}$/.test(country))return invalid('country');
      if(!text(authority)||[...authority].length>120)return invalid('authority');
      if(!text(number)||[...number].length>60)return invalid('number');
      if(!Number.isInteger(season)||season<1400||season>1600)return invalid('season');
      if(!validDay(validUntil)||validUntil<today())return invalid('validUntil');
      approval={agency,country,authority,number,season,validUntil,recordedAt:clock()};
      return changed(++version);
    },
    setHajjApproved(id,expected,approved){
      if(approved!==false)return invalid('approval');
      if(id!==agency)return err('notFound');
      if(expected!==version)return err('stale');
      approval=null;
      return changed(++version);
    },
    careStatus(){
      const n=(list,where)=>BigInt(list.filter(where).length);
      return ok({
        reviews:BigInt(reviews.length),hiddenReviews:n(reviews,r=>r.hidden),
        reviewReports:n(reviews,r=>!r.hidden&&r.reports>0n),
        openClaims:n(reservations,r=>r.claim.length),closedClaims:BigInt(closed.length),
        openSellerCases:n(cases,c=>!c.closedAt.length),closedSellerCases:n(cases,c=>c.closedAt.length),
        hajjApprovals:approval&&!expired()?1n:0n,hajjExpired:approval&&expired()?1n:0n
      });
    }
  };

  // Un profil dispose des mêmes signatures que les autres. Le simulateur refuse
  // aussi les appels directs hors rôle et ne partage aucune référence mutable.
  const registered={reportReview:report};
  const groups=[common,registered,pilgrim,sellerApi,admin];
  return (role,identity={chef:agency})=>{
    const reader=['commercial','files','accounting','logistics'].includes(role);
    const specific=reader?sellerApi:new Map([['pilgrim',pilgrim],['seller',sellerApi],['admin',admin]]).get(role);
    const representsSeller=role==='seller'&&(isAgency?sameVariant(identity,'chef',agency):sameSeller(identity));
    const member=reader&&isAgency&&sameVariant(identity,role,agency);
    const actor={};
    for(const group of groups)for(const [name,method] of Object.entries(group)){
      actor[name]=async(...args)=>{
        if(group!==common&&!specific)return err('unauthenticated');
        if(group!==common&&group!==registered&&group!==specific)return err('forbidden');
        if(reader&&group!==common&&!(member&&name==='sellerClosedClaims'))return err('forbidden');
        if(group===sellerApi&&!representsSeller&&!member)return err('forbidden');
        if(group===registered)args.unshift(role);
        if(args.length!==method.length)throw Error('Arguments incorrects pour '+name);
        return structuredClone(method(...args));
      };
    }
    return actor;
  };
}
