import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDemo} from '../demo.js';

// Les types parcourus par la démo sont nommés dans le .did. Vérifier les champs
// exacts de chaque réponse observée, y compris pour les résultats imbriqués.
const did=readFileSync(new URL('../../../contrat/Commerce-lot3b.did',import.meta.url),'utf8');
const declarations=new Map([...did.matchAll(/^type (\w+) =\s*([\s\S]+?);(?=\ntype |\nservice )/gm)]
  .map(([,name,body])=>[name,body]));
const results=new Map([...declarations.get('Commerce').matchAll(/(\w+): \([^)]*\) ->\s*\((\w+)\)/g)]
  .map(([,name,type])=>[name,type]));

function check(type,value){
  if(declarations.has(type))return check(declarations.get(type),value);
  if(type.startsWith('opt ')||type.startsWith('vec ')){
    assert(Array.isArray(value));
    if(type.startsWith('opt '))assert(value.length<=1);
    for(const v of value)check(type.slice(4),v);
  }else if(/^(record|variant) /.test(type)){
    const fields=new Map(type.slice(type.indexOf('{')+1,-1).replaceAll('"','').split(';')
      .map(x=>x.trim()).filter(Boolean).map(x=>x.split(': ')));
    if(type.startsWith('record'))assert.deepEqual(Object.keys(value).sort(),[...fields.keys()].sort());
    else assert.equal(Object.keys(value).length,1);
    for(const [key,v] of Object.entries(value)){
      assert(fields.has(key),key);
      if(fields.get(key))check(fields.get(key),v);
      else assert.equal(v,null);
    }
  }else if(type==='text')assert.equal(typeof value,'string');
  else if(type==='bool')assert.equal(typeof value,'boolean');
  else if(type==='nat'||type==='int')assert(typeof value==='bigint'&&(type==='int'||value>=0n));
  else if(type==='nat8'||type==='nat32')assert(Number.isInteger(value)&&value>=0&&value<2**Number(type.slice(3)));
  else assert.fail('Type non vérifié : '+type);
}
function fixture(options={}){
  let ms=Date.UTC(2027,0,2);
  const as=createDemo({...options,now:()=>ms});
  const callAs=(role,identity)=>Object.fromEntries(Object.entries(as(role,identity)).map(([name,method])=>[
    name,async(...args)=>{
      const value=await method(...args);
      assert(results.has(name),name);
      check(results.get(name),value);
      return value;
    }
  ]));
  return {p:callAs('pilgrim'),a:callAs('admin'),s:callAs('seller'),v:callAs('public'),callAs,
    advance:days=>{ms+=days*86400000}};
}
const seller={agency:1n},filter={seller:[seller],offer:[1n]},input={displayName:'Test',rating:5,comment:'Merci.'};
const ok=async promise=>{const result=await promise;assert.ok('ok' in result);return result.ok};
const denied=async (promise,reason)=>assert.deepEqual((await promise).err,{[reason]:null});

test('Les 25 méthodes 3b et les cinq appels antérieurs sont les seuls exposés',()=>{
  const methods=[...results].filter(([,r])=>r.startsWith('CareResult')).map(([m])=>m);
  assert.equal(methods.length,25);
  assert.deepEqual(Object.keys(createDemo()('public')).sort(),[...methods,
    'settings','setHajjApproved','openClaim','myReservation','claims','claimReservation'].sort());
});

test('Avis, délais, réponse unique et pagination sans mélange entre profils',async()=>{
  const {p,s,a,v,advance}=fixture();
  await denied(v.myReview(1n),'unauthenticated');
  await denied(s.myReview(1n),'forbidden');
  await denied(p.myReview(2n),'notFound');
  await denied(s.sellerReviews({agency:2n},0n,10n),'forbidden');
  const initial=await ok(v.publicReviews(filter,0n,2n));
  assert.equal(initial.total,3n);
  assert.equal(initial.items.length,2);
  const rest=await ok(v.publicReviews(filter,2n,2n));
  assert.equal(rest.items.length,1);
  assert.equal(initial.anchor,rest.anchor);
  assert.equal((await ok(v.publicReviews({...filter,offer:[2n]},0n,5n))).total,0n);
  assert.deepEqual(await ok(p.myReview(1n)),{post:[],until:[],review:[]});
  assert.deepEqual((await p.postReview(1n,0n,{...input,rating:6})).err,{invalid:'rating'});
  assert.deepEqual((await p.postReview(1n,0n,{...input,comment:'x'.repeat(1001)})).err,{invalid:'comment'});
  const version=await ok(p.postReview(1n,0n,input));
  await denied(p.postReview(1n,0n,input),'conflict');
  const rev=await ok(p.postReview(1n,version,{...input,comment:'À refaire.'}));
  await denied(p.postReview(1n,version,input),'stale');
  const {items,anchor}=await ok(s.sellerReviews(seller,0n,10n));
  assert.notEqual(anchor,initial.anchor);
  const [first]=items;
  assert.equal(first.comment,'À refaire.');
  const current=await ok(s.replyReview(first.id,rev,'Merci !'));
  await denied(s.replyReview(first.id,current,'Bis'),'conflict');
  const [row]=(await ok(p.myReview(1n))).review;
  assert.equal(row.reply[0].text,'Merci !');
  row.reply[0].text='hors copie';
  assert.equal((await ok(p.myReview(1n))).review[0].reply[0].text,'Merci !');
  assert.equal((await ok(a.careStatus())).reviews,5n);
  advance(31);
  assert.deepEqual((await ok(p.myReview(1n))).post,[{tooLate:null}]);
  await denied(p.postReview(1n,current,input),'tooLate');
});

test('Signalement unique, listes distinctes et seuil de trois notes publiques',async()=>{
  const {a,p,s,v}=fixture();
  assert.deepEqual(await ok(v.sellerRating(seller)),[{count:3n,average100:400n}]);
  assert.deepEqual(await ok(v.offerRating(2n)),[]);
  await denied(v.reportReview(1n,'Motif'),'unauthenticated');
  await ok(p.reportReview(1n,'Motif'));
  await denied(p.reportReview(1n,'Bis'),'conflict');
  const reports=async hidden=>(await ok(a.reviewReports(hidden,0n,10n))).items;
  const [r]=await reports(false);
  assert.equal(r.review,1n);
  await denied(s.setReviewHidden(r.review,r.version,true,'Motif'),'forbidden');
  const version=await ok(a.setReviewHidden(r.review,r.version,true,'Motif'));
  await denied(a.setReviewHidden(r.review,r.version,false,'Motif'),'stale');
  assert.deepEqual((await reports(false)).map(x=>x.review),[2n]);
  assert.deepEqual((await reports(true)).map(x=>x.review),[1n,4n]);
  assert.deepEqual(await ok(v.offerRating(1n)),[]);
  assert.equal((await ok(v.publicReviews(filter,0n,20n))).total,2n);
  await ok(a.setReviewHidden(r.review,version,false,'Examen terminé'));
  assert.equal((await ok(v.offerRating(1n)))[0].count,3n);
});

test('Avis sans signalement, contenu retiré de la vue de modération et rétablissement tracé',async()=>{
  const moderationLog=[];
  const {a,p,s,v}=fixture({moderationLog});
  const hidden=async()=>(await ok(a.reviewReports(true,0n,8n))).items;
  const [initial]=await hidden();
  assert.equal(initial.review,4n);
  assert.equal(initial.reports,0n);
  assert.equal(initial.comment,'');
  const version=await ok(p.postReview(1n,0n,input));
  const [{id}]=(await ok(p.myReview(1n))).review;
  const answered=await ok(s.replyReview(id,version,'Une réponse de l’agence'));
  const masked=await ok(a.setReviewHidden(id,answered,true,'Examen de précaution'));
  const [entry]=await hidden();
  assert.equal(entry.review,id);
  assert.equal(entry.version,masked);
  assert.equal(entry.reports,0n);
  assert.deepEqual(entry.hiddenReason,['Examen de précaution']);
  assert.deepEqual(entry.hiddenAt,[moderationLog[0].at]);
  assert.equal(entry.comment,'');
  assert.equal(entry.displayName,'');
  assert.equal(entry.rating,0);
  assert.deepEqual(entry.reply,[]);
  assert.equal((await ok(p.myReview(1n))).review[0].comment,input.comment);
  assert.equal((await ok(s.sellerReviews(seller,0n,8n))).items[0].reply[0].text,'Une réponse de l’agence');
  assert.ok((await ok(v.publicReviews(filter,0n,8n))).items.every(r=>r.id!==id));
  assert.deepEqual((await a.setReviewHidden(id,masked,false,'  ')).err,{invalid:'reason'});
  await denied(a.setReviewHidden(id,answered,false,'Périmé'),'stale');
  assert.equal((await hidden())[0].version,masked);
  await ok(a.setReviewHidden(id,masked,false,'Contrôle terminé'));
  assert.deepEqual(moderationLog.map(({review,hidden,reason})=>[review,hidden,reason]),[
    [id,true,'Examen de précaution'],[id,false,'Contrôle terminé']
  ]);
  assert.ok((await hidden()).every(r=>r.review!==id));
  assert.ok((await ok(a.reviewReports(false,0n,8n))).items.every(r=>r.review!==id));
  const [restored]=(await ok(v.publicReviews(filter,0n,8n))).items;
  assert.equal(restored.comment,input.comment);
  assert.equal(restored.reply[0].text,'Une réponse de l’agence');
});

test('Journal plein, le masquage reste possible et le rétablissement reste sans effet',async()=>{
  const {a,v}=fixture({moderationLimit:0});
  const version=await ok(a.setReviewHidden(1n,1n,true,'Précaution'));
  const before=await ok(a.reviewReports(true,0n,8n));
  await denied(a.setReviewHidden(1n,version,false,'Vérifié'),'unavailable');
  assert.deepEqual(await ok(a.reviewReports(true,0n,8n)),before);
  assert.equal((await ok(v.publicReviews(filter,0n,8n))).total,2n);
});

test('Seule la réclamation pèlerin ouverte donne accès au dossier et aux versements',async()=>{
  const {a,p,s,advance}=fixture();
  const [brief]=(await ok(a.claims(0n,10n))).items;
  assert.equal(brief.reservation,2n);
  const r=await ok(a.claimReservation(2n));
  assert.equal(r.claim[0].at,brief.at);
  assert.equal((await ok(a.claimLedger(2n))).payments[0].reservation,2n);
  await denied(p.myReservation(2n),'notFound');
  const initial=await ok(p.myReservation(1n));
  const version=await ok(p.openClaim(1n,initial.version,'Texte privé'));
  assert.deepEqual((await ok(p.claimRight(1n))).open,[{alreadyOpen:null}]);
  await denied(p.openClaim(1n,version,'Bis'),'conflict');
  await denied(a.closeClaim(1n,initial.version,'Fini'),'stale');
  const updated=await ok(a.closeClaim(1n,version,'Fini'));
  await denied(a.claimLedger(1n),'noClaim');
  await denied(a.claimReservation(1n),'forbidden');
  assert.equal((await ok(p.myClosedClaims(1n,0n,5n))).items[0].text,'Texte privé');
  for(const list of [await ok(a.closedClaims(0n,5n)),await ok(s.sellerClosedClaims(seller,0n,5n))]){
    assert.equal(list.items[0].conclusion,'Fini');
    assert(!('text' in list.items[0]));
  }
  assert.deepEqual((await ok(p.claimRight(1n))).open,[]);
  advance(31);
  assert.deepEqual((await ok(p.claimRight(1n))).open,[{tooLate:null}]);
  await denied(p.openClaim(1n,updated,'Encore'),'forbidden');
});

test('Dossier vendeur, clé rejouée, même avis de date avant et après clôture',async()=>{
  const {a,p,s}=fixture();
  const id=await ok(s.openSellerCase(1n,'essai','Seulement pour l’agence'));
  assert.equal(await ok(s.openSellerCase(1n,'essai','Seulement pour l’agence')),id);
  await denied(s.openSellerCase(1n,'essai','Changé'),'conflict');
  const list=await ok(s.mySellerCases(seller,0n,8n));
  assert.equal(list.total,3n);
  const [c]=(await ok(a.sellerCases(true,0n,5n))).items;
  assert.equal(c.id,id);
  await denied(p.sellerCases(true,0n,5n),'forbidden');
  await denied(a.claimLedger(1n),'noClaim');
  const before=await ok(p.caseNotices(1n));
  assert.deepEqual(before[0],{at:c.at});
  await ok(a.closeSellerCase(c.id,c.version,'Conclusion privée'));
  assert.deepEqual(await ok(p.caseNotices(1n)),before);
  assert.deepEqual((await ok(a.sellerCases(false,0n,8n))).items[0].conclusion,['Conclusion privée']);
});

test('Seul le Chef engage son agence et seul le prestataire engage son propre compte',async()=>{
  for(const [options,owner,allowed,others] of [
    [{},seller,{chef:1n},[{commercial:1n},{chef:2n},{provider:1n}]],
    [{providerId:9n},{provider:9n},{provider:9n},[{provider:10n},{chef:9n},{commercial:9n}]]
  ]){
    const {a,callAs}=fixture(options);
    const actor=callAs('seller',allowed);
    const before=await ok(actor.mySellerCases(owner,0n,8n));
    for(const identity of others){
      const stranger=callAs('seller',identity);
      await denied(stranger.openSellerCase(1n,'clé','Interdit'),'forbidden');
    }
    assert.deepEqual(await ok(actor.mySellerCases(owner,0n,8n)),before);
    const id=await ok(actor.openSellerCase(1n,'clé','Dossier du vendeur'));
    const [row]=(await ok(a.sellerCases(true,0n,8n))).items;
    assert.equal(row.id,id);
    assert.deepEqual(row.seller,owner);
    await denied(callAs('seller',others[0]).openSellerCase(1n,'clé','Dossier du vendeur'),'forbidden');
  }
});

test('Agrément, version après retrait, nouvelle attribution et échéance',async()=>{
  const {a,s,v,advance}=fixture();
  const [{number}]=await ok(v.hajjApproval(1n));
  const {version,approval:[initial]}=await ok(a.sellerHajjApproval(1n));
  assert.equal(number,initial.number);
  assert.deepEqual((await a.setHajjApproved(1n,version,true)).err,{invalid:'approval'});
  await denied(s.setHajjApproved(1n,version,false),'forbidden');
  await ok(a.setHajjApproved(1n,version,false));
  const empty=await ok(a.sellerHajjApproval(1n));
  assert.deepEqual(empty,{version:version+1n,approval:[]});
  assert.deepEqual(await ok(v.hajjApproval(1n)),[]);
  const doc={number:'LAB-2',authority:'Autorité Démo',country:'CF',season:1448,validUntil:20270110};
  await denied(a.setHajjApproval(1n,version,doc),'stale');
  await ok(a.setHajjApproval(1n,empty.version,doc));
  await denied(a.setHajjApproved(1n,empty.version,false),'stale');
  assert.deepEqual(await ok(v.hajjApproval(1n)),[doc]);
  advance(10);
  assert.deepEqual(await ok(v.hajjApproval(1n)),[]);
  assert.equal((await ok(a.sellerHajjApproval(1n))).approval[0].expired,true);
});
