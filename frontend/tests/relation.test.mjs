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
    role, agency:1n, reservation:1n, seller:{agency:1n}, offer:1n, esc, date,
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
  await p.click('Envoyer le signalement',{reason:'<motif>'});
  assert.deepEqual(p.writes[0],['reportReview',1n,'<motif>']);
  const visible = await admin.show(moderation);
  assert.match(visible,/&lt;motif&gt;/);
  assert.doesNotMatch(visible,/Rétablir cet avis/);
  await admin.click('Confirmer le masquage',{reason:'À vérifier'});
  assert.deepEqual(admin.writes[0],['setReviewHidden',1n,2n,true,'À vérifier']);
  const reduced = await visitor.show(publics);
  assert.equal(reduced.match(/Note non publiée/g).length,2);
  assert.doesNotMatch(reduced,/Amina|À vérifier/);
  const hidden = await admin.show(moderation,{hidden:true});
  assert.match(hidden,/À vérifier/);
  assert.doesNotMatch(hidden,/Masquer cet avis/);
  await admin.click('Confirmer le rétablissement',{reason:'Vérifié'});
  assert.deepEqual(admin.writes[1],['setReviewHidden',1n,3n,false,'Vérifié']);
  assert.match(await visitor.show(publics),/3 avis/);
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

const doc = {country:' cf ', authority:'Autorité <locale>', number:'LAB-2', season:'2028', validUntil:'2028-02-29'};
test('Agrément, affichage public, retrait, nouvelle attribution et version conservée', async () => {
  const demo = createDemo({now:() => Date.UTC(2027,0,2)});
  const a = screen('admin',demo('admin')), visitor = screen('public',demo('public'));
  assert.match(await a.show(agrement), /Renouveler/);
  await a.click('Confirmer le retrait');
  assert.deepEqual(a.writes[0],['setHajjApproved',1n,1n,false]);
  assert.match(await visitor.show(agrement),/Aucun agrément/);
  assert.doesNotMatch(await a.show(agrement),/Confirmer le retrait/);
  await a.click('Enregistrer l’agrément',doc);
  assert.deepEqual(a.writes[1],['setHajjApproval',1n,2n,{...doc,country:'CF',season:2028,validUntil:20280229}]);
  const visible = await visitor.show(agrement);
  assert.match(visible,/Autorité &lt;locale&gt;/);
  assert.match(visible,/29\/02\/2028/);
  assert.doesNotMatch(visible,/Retirer|Renouveler|<locale>/);
  const status = await a.show(synthese);
  assert.match(status,/Agréments Hajj/);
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
