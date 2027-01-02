// Point d'entrée pour npm --prefix frontend test. Tous les acteurs sont fictifs.
import '../commerce-relation/tests/demo.test.mjs';
import '../commerce-relation/tests/reclamations.test.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createDemo} from '../commerce-relation/demo.js';
import {transport, page, esc, date} from '../commerce-relation/contrat.js';
import {personnel, publics, agence, moderation} from '../commerce-relation/avis.js';
import {agrement, saisie, synthese} from '../commerce-relation/agrement.js';

test('Contrat 3b et vues par destinataire conformes aux deux empreintes gelées', () => {
  for (const [ext, hash] of [
    ['did','eff3bb8a2f664b626fbfb8e2901ac33134bdb9e884b8be217361adb77de51c13'],
    ['vues.json','dfcc8a720ee07290e7bf334361b320396d986a8b74f25df8965ef37ac252bbba']
  ]) {
    const file = readFileSync(new URL('../../contrat/Commerce-lot3b.' + ext, import.meta.url));
    assert.equal(createHash('sha256').update(file).digest('hex'), hash, ext);
  }
});

const fields = data => new Map(Object.entries(data));
function screen(role, actor) {
  const invoke = transport(actor, role, () => true);
  const actions = new Map(), writes = [];
  const ui = {
    today:20270102, role, agency:1n, reservation:1n, seller:{agency:1n}, offer:1n, esc, date,
    action(label, fn) {
      if (!actions.has(label)) actions.set(label, fn);
      return '<button>' + esc(label) + '</button>';
    },
    form:(label, inputs, fn) => inputs + ui.action(label, fn),
    call:(...args) => invoke(false,...args),
    write:(...args) => { writes.push(args); return invoke(true,...args); },
    page:(...args) => page(ui,...args),
    go:params => { ui.params = params; }
  };
  return {
    writes,
    show(view, params = {}) {
      actions.clear();
      ui.go(params);
      return view(ui);
    },
    async click(label, data = {}) {
      assert.ok(actions.has(label), 'Action absente ' + label);
      return actions.get(label)(fields(data));
    }
  };
}

const input = {displayName:'<Test>', rating:'4', comment:'<avis>'};
test('Avis personnel, droits du service, versions, longueur et texte échappé', async () => {
  let now = Date.UTC(2027,0,2);
  const demo = createDemo({now:() => now});
  const p = screen('pilgrim',demo('pilgrim'));
  const publish = 'Publier mon avis';
  assert.match(await p.show(personnel), /Publier mon avis/);
  for (const bad of [{rating:'0'},{rating:'6'},{rating:'2.5'},{displayName:'  '},{comment:'a'.repeat(1001)}])
    await assert.rejects(p.click(publish,{...input,...bad}), /Vérifiez/);
  assert.equal(p.writes.length,0);
  await p.click(publish,input);
  assert.deepEqual(p.writes[0],['postReview',1n,0n,{...input,rating:4}]);
  const own = await p.show(personnel);
  assert.match(own,/&lt;avis&gt;/);
  assert.match(own,/&lt;Test&gt;/);
  assert.doesNotMatch(own,/<avis>|<Test>/);
  await p.click('Enregistrer mon avis',{...input,comment:'🌙'.repeat(1000)});
  assert.equal(p.writes[1][2],1n);
  now += 31*86400000;
  const closed = await p.show(personnel);
  assert.match(closed,/délai/);
  assert.doesNotMatch(closed,/Enregistrer mon avis|Publier mon avis/);
});

test('Réponse publique unique de l’agence, sans identifiant de réservation', async () => {
  const demo = createDemo();
  const seller = screen('seller',demo('seller'));
  const visitor = screen('public',demo('public'));
  const initial = await seller.show(agence);
  const replies = html => html.match(/Publier la réponse/g)?.length ?? 0;
  await seller.click('Publier la réponse',{reply:'  <Merci> '});
  assert.deepEqual(seller.writes[0],['replyReview',1n,1n,'<Merci>']);
  assert.equal(replies(await seller.show(agence)),replies(initial)-1);
  const html = await visitor.show(publics);
  assert.match(html,/&lt;Merci&gt;/);
  assert.doesNotMatch(html,/<Merci>|DEMO-001|Signaler cet avis|Publier la réponse/);
});

test('Un signalement, deux listes de modération, notes retirées sous le seuil puis rétablies', async () => {
  const demo = createDemo();
  const p = screen('pilgrim',demo('pilgrim'));
  const admin = screen('admin',demo('admin'));
  const visitor = screen('public',demo('public'));
  assert.match(await p.show(publics),/3 avis/);
  await p.click('Envoyer le signalement · avis 1 sur 3',{reason:'<motif>'});
  assert.deepEqual(p.writes[0],['reportReview',1n,'<motif>']);
  const visible = await admin.show(moderation);
  assert.match(visible,/&lt;motif&gt;/);
  assert.doesNotMatch(visible,/Rétablir cet avis/);
  await admin.click('Confirmer le masquage · avis nº 1',{reason:'À vérifier'});
  assert.deepEqual(admin.writes[0],['setReviewHidden',1n,1n,true,'À vérifier']);
  const reduced = await visitor.show(publics);
  assert.equal(reduced.match(/Note non publiée/g).length,2);
  assert.doesNotMatch(reduced,/Amina|À vérifier/);
  const hidden = await admin.show(moderation,{hidden:true});
  assert.match(hidden,/À vérifier/);
  assert.doesNotMatch(hidden,/Masquer cet avis/);
  await admin.click('Confirmer le rétablissement · avis nº 1',{reason:'Vérifié'});
  assert.deepEqual(admin.writes[1],['setReviewHidden',1n,2n,false,'Vérifié']);
  assert.match(await visitor.show(publics),/3 avis/);
});

test('Deux avis signalés, choix du second puis rétablissement par numéro et version', async () => {
  const demo = createDemo();
  const p = screen('pilgrim',demo('pilgrim'));
  const admin = screen('admin',demo('admin'));
  const html = await p.show(publics);
  for (let n=1;n<=3;n++) {
    const repere = ' · avis '+n+' sur 3';
    assert.ok(html.includes('<summary>Signaler cet avis ('+n+' sur 3)</summary>'));
    assert.ok(html.includes('<label>Motif'+repere+'<textarea'));
    assert.ok(html.includes('<button>Envoyer le signalement'+repere+'</button>'));
  }
  await p.click('Envoyer le signalement · avis 3 sur 3',{reason:'Contrôle'});
  assert.deepEqual(p.writes,[['reportReview',3n,'Contrôle']]);
  const rows = await admin.show(moderation);
  for (const id of [2,3]) {
    assert.ok(rows.includes('Masquer cet avis nº '+id+'</summary>'));
    assert.ok(rows.includes('Motif · avis nº '+id+'<textarea'));
  }
  await admin.click('Confirmer le masquage · avis nº 3',{reason:'Vérifier'});
  await admin.show(moderation,{hidden:true});
  await admin.click('Confirmer le rétablissement · avis nº 4',{reason:'Contrôlé'});
  assert.deepEqual(admin.writes,[
    ['setReviewHidden',3n,1n,true,'Vérifier'],
    ['setReviewHidden',4n,1n,false,'Contrôlé']
  ]);
});

test('Retrait de sûreté, rang de la page courante et identifiant de la ligne restent distincts', async () => {
  const demo = createDemo(), actor = demo('admin');
  const read = actor.publicReviews;
  actor.publicReviews = async filter => {
    const {ok:{items}} = await read(filter,0n,8n);
    return {ok:{items:[items[2],items[0]],total:10n,anchor:6n}};
  };
  const admin = screen('admin',actor);
  const rows = await admin.show(publics,{offset:8n,total:10n,anchor:6n,filter:'agency'});
  assert.match(rows,/Retrait de sûreté · avis 9 sur 10/);
  assert.match(rows,/Motif · avis 10 sur 10/);
  assert.doesNotMatch(rows,/avis nº |réservation nº /i);
  await admin.click('Confirmer le retrait de sûreté · avis 10 sur 10',{reason:'Relire'});
  assert.deepEqual(admin.writes,[['setReviewHidden',1n,0n,true,'Relire']]);
  assert.doesNotMatch(await screen('public',demo('public')).show(publics),/<summary>|<textarea/);
});

test('Avis masqué sans signalement, seules les métadonnées servent au rétablissement', async () => {
  const actor = createDemo()('admin');
  const row = (await actor.reviewReports(true,0n,8n)).ok.items[0];
  actor.reviewReports = async () => ({ok:{anchor:1n,total:1n,items:[{
    ...row, reports:0n, displayName:'Prénom fictif', comment:'Texte confidentiel', rating:4,
    reply:[{text:'Réponse confidentielle',at:row.at}], lastReason:['Texte confidentiel'], lastAt:[], hiddenReason:['Motif de contrôle']
  }]}});
  const html = await screen('admin',actor).show(moderation,{hidden:true});
  assert.match(html,/Motif de contrôle/);
  assert.match(html,/Rétablir cet avis/);
  assert.doesNotMatch(html,/Prénom fictif|confidentiel|★/);
});

test('Les vues refusent les lignes étrangères et les champs réservés', async () => {
  const demo = createDemo();
  for (const [role, method, view, extra] of [
    ['public','publicReviews',publics,{offer:99n}],
    ['public','publicReviews',publics,{seller:{provider:1n}}],
    ['public','publicReviews',publics,{hidden:true}],
    ['seller','sellerReviews',agence,{account:1n}],
    ['admin','reviewReports',moderation,{reservation:1n}]
  ]) {
    const actor = demo(role), read = actor[method];
    actor[method] = async (...args) => {
      const result = await read(...args);
      Object.assign(result.ok.items[0],extra);
      return result;
    };
    await assert.rejects(screen(role,actor).show(view), /incohérente/);
  }
  const actor = demo('pilgrim');
  actor.myReview = async () => ({ok:{review:[{reservation:2n}],post:[],until:[]}});
  await assert.rejects(screen('pilgrim',actor).show(personnel), /dossier/);
});

const doc = {country:' cf ', authority:'Autorité <locale>', number:'LAB-2', season:'1449', validUntil:'2028-02-29'};
test('Agrément, affichage public, retrait, nouvelle attribution et version conservée', async () => {
  const demo = createDemo({now:() => Date.UTC(2027,0,2)});
  const a = screen('admin',demo('admin')), visitor = screen('public',demo('public'));
  assert.match(await a.show(agrement), /Renouveler/);
  await a.click('Confirmer le retrait');
  assert.deepEqual(a.writes[0],['setHajjApproved',1n,1n,false]);
  assert.match(await visitor.show(agrement),/Aucun agrément/);
  assert.doesNotMatch(await a.show(agrement),/Confirmer le retrait/);
  await a.click('Enregistrer l’agrément',doc);
  assert.deepEqual(a.writes[1],['setHajjApproval',1n,2n,{...doc,country:'CF',season:1449,validUntil:20280229}]);
  const visible = await visitor.show(agrement);
  assert.match(visible,/Autorité &lt;locale&gt;/);
  assert.match(visible,/29\/02\/2028/);
  assert.doesNotMatch(visible,/Retirer|Renouveler|<locale>/);
  const status = await a.show(synthese);
  assert.match(status,/Agréments Hajj/);
  assert.match(status,/Avis visibles signalés/);
  assert.doesNotMatch(status,/LAB-2|DEMO-001|Amina/);
});

test('Document Hajj incomplet ou date impossible, aucun envoi', () => {
  for (const bad of [{country:'C'},{number:' '},{authority:''},{season:'2e3'},
    {validUntil:'2027-02-29'},{validUntil:'2028-04-31'}])
    assert.throws(()=>saisie(fields({...doc,...bad})),/Renseignez|Vérifiez/);
});

test('Le transport sépare rôles, lectures et écritures avant l’appel', async () => {
  let calls = 0;
  const fn = async () => { calls++; return {ok:1n}; };
  const actor = {setHajjApproved:fn,postReview:fn,claimLedger:fn,careStatus:fn};
  const admin = transport(actor,'admin',()=>true);
  const visitor = transport(actor,'public',()=>true);
  await assert.rejects(admin(true,'setHajjApproved',1n,0n,true),/non autorisée/);
  await assert.rejects(admin(false,'setHajjApproved',1n,0n,false),/non autorisée/);
  await assert.rejects(admin(true,'careStatus'),/non autorisée/);
  await assert.rejects(visitor(true,'postReview'),/non autorisée/);
  await assert.rejects(visitor(false,'claimLedger'),/non autorisée/);
  assert.equal(calls,0);
});

test('Changement de profil pendant une lecture, réponse abandonnée', async () => {
  let current = true, finish;
  const invoke = transport({myReview:()=>new Promise(resolve=>{finish=resolve})},'pilgrim',()=>current);
  const pending = invoke(false,'myReview',1n);
  current = false;
  finish({ok:{review:[]}});
  await assert.rejects(pending,/Session terminée/);
  await assert.rejects(invoke(false,'myReview',1n),/Session terminée/);
});

test('Une réponse d’écriture absente ou ambiguë impose une relecture, sans nouvel envoi', async () => {
  for (const reply of [undefined,{ok:1n,err:{stale:null}}]) {
    let calls = 0;
    const invoke = transport({postReview:async()=>{calls++;return reply}},'pilgrim',()=>true);
    await assert.rejects(invoke(true,'postReview',1n,0n,input),{reset:true,message:/incertaine/});
    assert.equal(calls,1);
  }
});

test('Pagination, une modification entre deux lectures invalide la page suivante', async () => {
  const params = {offset:8n,anchor:3n,total:10n};
  const ui = {params,action:()=>'',call:async()=>({items:[1,2],total:10n,anchor:3n})};
  assert.deepEqual((await page(ui,'reviews')).items,[1,2]);
  for (const delta of [{anchor:4n},{total:11n},{items:[]},{items:[1,2,3]}]) {
    ui.call = async () => ({items:[1,2],total:10n,anchor:3n,...delta});
    await assert.rejects(page(ui,'reviews'), {reset:true});
  }
});

test('Note seule, prénom en signes Unicode et motif borné avant tout envoi', async () => {
  const demo = createDemo(), p = screen('pilgrim',demo('pilgrim'));
  assert.match(await p.show(personnel),/facultatif/);
  const note = {rating:'5', displayName:'🌙'.repeat(40), comment:'  '};
  await assert.rejects(p.click('Publier mon avis',{...note,displayName:note.displayName+'a'}), /prénom/i);
  await p.click('Publier mon avis',note);
  assert.equal(p.writes.length,1);
  assert.equal(p.writes[0][3].comment,'');
  await p.show(publics);
  await assert.rejects(p.click('Envoyer le signalement · avis 1 sur 4',{reason:'a'.repeat(301)}),/300/);
  assert.equal(p.writes.length,1);
});

test('Deux signalements du même avis ne changent ni le nombre d’avis signalés ni la version', async () => {
  const demo = createDemo(), a = demo('admin');
  await demo('pilgrim').reportReview(2n,'Signalement distinct');
  assert.equal((await a.careStatus()).ok.reviewReports,1n);
  assert.equal((await a.reviewReports(false,0n,10n)).ok.items[0].version,1n);
  assert.equal((await a.setReviewHidden(2n,1n,true,'Contrôle')).ok,2n);
  assert.equal((await a.careStatus()).ok.reviewReports,0n);
});

test('Retrait de sûreté explicite, sans repli depuis une version périmée ni rétablissement à zéro', async () => {
  const demo = createDemo(), a = demo('admin'), admin = screen('admin',a);
  assert.match(await admin.show(publics), /dernière version/);
  await demo('seller').replyReview(1n,1n,'Réponse après lecture');
  assert.ok((await a.setReviewHidden(1n,1n,true,'Vérifier')).err.stale === null);
  await admin.click('Confirmer le retrait de sûreté · avis 1 sur 3',{reason:'Vérifier'});
  assert.deepEqual(admin.writes,[['setReviewHidden',1n,0n,true,'Vérifier']]);
  assert.deepEqual((await a.setReviewHidden(1n,0n,true,'Bis')).err,{conflict:null});
  assert.deepEqual((await a.setReviewHidden(1n,0n,false,'Bis')).err,{stale:null});
  const hidden = await admin.show(moderation,{hidden:true});
  assert.doesNotMatch(hidden,/Amina|Réponse après lecture/);
  await admin.click('Confirmer le rétablissement · avis nº 1',{reason:'Vérifié'});
  assert.equal(admin.writes[1][2],3n);
});

test('Saison hégirienne, bornes incluses et dernier jour UTC valable', async () => {
  const base = {...doc,validUntil:'2027-01-02'};
  for (const season of ['1400','1600'])
    assert.equal(saisie(fields({...base,season}),20270102).validUntil,20270102);
  for (const bad of [{season:'2027'},{season:'1399'},{season:'1601'},{authority:'a'.repeat(121)},
      {number:'n'.repeat(61)},{validUntil:'2027-01-01'},{validUntil:'2101-01-01'}])
    assert.throws(()=>saisie(fields({...base,...bad}),20270102), /Vérifiez/);
  const demo = createDemo({now:()=>Date.UTC(2027,0,2)});
  assert.match(await screen('public',demo('public')).show(agrement), /1448 H .*hégirienne/);
  const a = demo('admin');
  const data = {...base,country:'CF',season:1448,validUntil:20270101};
  assert.deepEqual((await a.setHajjApproval(1n,1n,data)).err,{invalid:'validUntil'});
});

test('Un refus de champ indique le libellé connu sans renvoyer un texte arbitraire', async () => {
  for (const [invalid,re] of [['validUntil',/échéance/],['<secret>',/^Vérifiez les informations saisies\.$/]]) {
    const invoke = transport({setHajjApproval:async()=>({err:{invalid}})},'admin',()=>true);
    await assert.rejects(invoke(true,'setHajjApproval',1n,1n,{}),e=>re.test(e.message));
  }
});

test('Dossiers vendeur, limite de vingt, reprise sans doublon et place rendue après clôture', async () => {
  const demo=createDemo(), chef=demo('seller'), admin=demo('admin');
  // Le jeu contient déjà un dossier ouvert.
  for(let i=1;i<=19;i++) assert.equal((await chef.openSellerCase(1n,'clé'+i,'Test')).ok,BigInt(i+2));
  assert.equal((await chef.openSellerCase(1n,'clé1','Test')).ok,3n);
  assert.deepEqual((await chef.openSellerCase(1n,'suite','Test')).err,{limit:null});
  assert.equal((await admin.closeSellerCase(3n,1n,'Fini')).ok,2n);
  assert.equal((await chef.openSellerCase(1n,'suite','Test')).ok,22n);
});

test('Signalements par profil et jour UTC avec une limite réduite, et note répétée sans effet', async () => {
  let now=Date.UTC(2027,0,2,23,59);
  const demo=createDemo({now:()=>now,reportsPerDay:1}), p=demo('pilgrim');
  assert.equal((await p.reportReview(1n,'A')).ok,null);
  assert.deepEqual((await p.reportReview(2n,'B')).err,{limit:null});
  assert.equal((await demo('seller').reportReview(2n,'B')).ok,null);
  now+=60000;
  assert.equal((await p.reportReview(2n,'B')).ok,null);
  const note={rating:4,displayName:'Test',comment:''};
  assert.equal((await p.postReview(1n,0n,note)).ok,1n);
  assert.equal((await p.postReview(1n,1n,note)).ok,1n);
  assert.deepEqual((await p.myReview(1n)).ok.review[0].editedAt,[]);
});

test('Le plafond du service borne le commentaire et la réponse en signes Unicode',async()=>{
  const demo=createDemo({commentMax:120});
  const p=screen('pilgrim',demo('pilgrim')), s=screen('seller',demo('seller'));
  const max='🌙'.repeat(120);
  assert.match(await p.show(personnel),/120 caractères maximum/);
  await assert.rejects(p.click('Publier mon avis',{...input,comment:max+'x'}),/120 signes/);
  assert.equal(p.writes.length,0);
  await p.click('Publier mon avis',{...input,comment:max});
  assert.match(await s.show(agence),/120 caractères maximum/);
  await assert.rejects(s.click('Publier la réponse',{reply:max+'x'}),/120 signes/);
  assert.equal(s.writes.length,0);
  await s.click('Publier la réponse',{reply:max});
  assert.equal(s.writes[0].at(-1),max);
});

test('Réglage absent, ambigu ou invalide, aucune saisie fondée sur une limite inventée',async()=>{
  const good={key:'review.commentMax',value:300n,min:100n,max:1000n,default:1000n,version:1n};
  for(const bad of [[],[good,good],...[99n,1001n,'200',undefined].map(value=>[{...good,value}]),{ok:[good]}]){
    const actor=createDemo()('pilgrim');
    actor.settings=async()=>bad;
    await assert.rejects(screen('pilgrim',actor).show(personnel),/indisponible/);
  }
});

test('Réglage relu à chaque affichage et refus après changement de profil',async()=>{
  const actor=createDemo()('pilgrim');
  let value=200n;
  actor.settings=async()=>[{key:'review.commentMax',value,min:100n,max:1000n,default:1000n,version:1n}];
  const p=screen('pilgrim',actor);
  assert.match(await p.show(personnel),/200 caractères/);
  value=100n;
  assert.match(await p.show(personnel),/100 caractères/);
  let active=true;
  const invoke=transport(actor,'pilgrim',()=>active);
  const reading=invoke(false,'settings');
  active=false;
  await assert.rejects(reading,/Session terminée/);
});

test('Parcours commun du lot 3b sur acteurs simulés, réponse perdue après dépôt', async () => {
  const {parcours} = await import('../commerce-relation/tests/parcours.mjs');
  const make = createDemo({now:() => Date.UTC(2027,0,2)});
  const actors = {pilgrim:make('pilgrim'), seller:make('seller'), admin:make('admin'), public:make('public')};
  for (const role of ['commercial','files','accounting','logistics']) actors[role] = make(role, {[role]:1n});
  // Placer les autres avis et réclamations avant ceux du parcours.
  for (const [actor,method] of [[actors.seller,'sellerReviews'],[actors.admin,'claims']]) {
    const read = actor[method];
    actor[method] = async (...args) => {
      const result = await read(...args);
      result.ok.items.reverse();
      return result;
    };
  }
  await parcours(actors, {agency:1n, offer:1n, seller:{agency:1n}, reservation:1n, today:20270102});
});
