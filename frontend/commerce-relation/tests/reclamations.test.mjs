import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reclamations} from '../reclamations.js';
import {createDemo} from '../demo.js';
import {date,esc,money,page,transport} from '../contrat.js';

function screen(role, actor) {
  const invoke = transport(actor, role, () => true);
  const calls = [], actions = new Map();
  const ui = {
    caseKeys:new Map(), role, reservation:1n, seller:{agency:1n}, esc, date, money,
    action(label, fn) {
      assert.ok(!actions.has(label), 'Commande ambiguë : ' + label);
      actions.set(label, fn);
      return '<button>' + esc(label) + '</button>';
    },
    form:(label, fields, fn) => fields + ui.action(label, fn),
    call:(name,...args) => { calls.push([name,...args]); return invoke(false,name,...args); },
    page:(...args) => page(ui,...args),
    async write(name,...args) {
      calls.push([name,...args]);
      await invoke(true,name,...args);
      return ui.go({});
    },
    async go(params = {}) {
      ui.params = params;
      actions.clear();
      return reclamations(ui);
    }
  };
  return {
    show:ui.go, calls, caseKeys:ui.caseKeys, params:() => ui.params,
    click(label, data = {}) {
      assert.ok(actions.has(label), 'Action absente ' + label);
      return actions.get(label)(new Map(Object.entries(data)));
    }
  };
}

test('Réclamation du pèlerin, lecture explicite, clôture et conclusions selon le profil', async () => {
  const demo = createDemo();
  const mine = screen('pilgrim',demo('pilgrim'));
  const seller = screen('seller',demo('seller'));
  const owner = screen('admin',demo('admin'));
  const open = 'Envoyer la réclamation';
  assert.match(await mine.show(), /Votre réclamation/);
  await assert.rejects(mine.click(open,{text:'  '}), /Saisissez/);
  const sent = await mine.click(open,{text:'  <mon-texte> '});
  assert.match(sent, /&lt;mon-texte&gt;/);
  assert.doesNotMatch(sent, /Envoyer la réclamation|<mon-texte>/);
  assert.deepEqual(mine.calls.filter(([name]) => name === 'openClaim'), [['openClaim',1n,1n,'<mon-texte>']]);
  const rows = await owner.show();
  assert.doesNotMatch(rows, /mon-texte|Consulter les versements/);
  assert.deepEqual(owner.calls, [['claims',0n,8n]]);
  const detail = await owner.click('Examiner la réclamation · DEMO-001');
  assert.match(detail,/&lt;mon-texte&gt;/);
  assert.equal(owner.calls.length,2);
  assert.deepEqual(owner.calls.at(-1), ['claimReservation',1n]);
  const ledger = await owner.click('Consulter les versements');
  assert.match(ledger, /RECU-1/);
  assert.doesNotMatch(ledger, /Consulter les versements/);
  assert.deepEqual(owner.calls.at(-1), ['claimLedger',1n]);
  const result = await owner.click('Clôturer la réclamation',{conclusion:'<décision>'});
  assert.doesNotMatch(result,/RECU-1|mon-texte/);
  assert.deepEqual(owner.calls.slice(3), [['closeClaim',1n,2n,'<décision>'],['claims',0n,8n]]);
  await seller.show();
  for (const html of [await owner.click('Clôturés'),await seller.click('Réclamations des pèlerins')]) {
    assert.match(html,/&lt;décision&gt;/);
    assert.doesNotMatch(html,/Votre demande|mon-texte|<décision>|RECU-1|Consulter les versements/);
  }
  const history = await mine.show();
  assert.match(history,/Votre demande/);
  assert.match(history,/&lt;mon-texte&gt;/);
  assert.match(history,/&lt;décision&gt;/);
  assert.match(history,/Envoi possible jusqu’au/);
  assert.match(history,/Nouvelle réclamation/);
});

test('Après clôture, un champ texte inattendu reste invisible à l’agence et au propriétaire', async () => {
  const demo = createDemo();
  await demo('pilgrim').openClaim(1n,1n,'Message du pèlerin');
  await demo('admin').closeClaim(1n,2n,'Décision commune');
  for (const [role,method,tab] of [
    ['seller','sellerClosedClaims','Réclamations des pèlerins'],
    ['admin','closedClaims','Clôturés']
  ]) {
    const actor = demo(role);
    const load = actor[method];
    actor[method] = async (...args) => {
      const {ok} = await load(...args);
      return {ok:{...ok,items:ok.items.map(row=>({...row,text:'Champ privé inattendu'}))}};
    };
    const view = screen(role,actor);
    await view.show();
    const html = await view.click(tab);
    assert.match(html,/Décision commune/);
    assert.doesNotMatch(html,/Votre demande|Champ privé inattendu|Message du pèlerin/);
  }
});

test('Dossier de l’agence, une date pour le pèlerin avant comme après la clôture', async () => {
  const demo = createDemo({now:() => Date.UTC(2027,0,2)});
  const mine = screen('pilgrim',demo('pilgrim'));
  const seller = screen('seller',demo('seller'));
  const owner = screen('admin',demo('admin'));
  await seller.show();
  const save = 'Ouvrir un dossier';
  const html = await seller.click(save, {text:'<interne>'});
  assert.match(html,/&lt;interne&gt;/);
  assert.doesNotMatch(html,/Clôturer le dossier|name="conclusion"/);
  assert.match(seller.calls.find(([name]) => name === 'openSellerCase')[2], /^[a-f0-9-]{36}$/);
  const before = await mine.show();
  assert.equal(before.match(/Dépôt le/g).length,2);
  assert.doesNotMatch(before,/interne|rectifier|Rectification/);
  await owner.show();
  const cases = await owner.click('Agences');
  assert.match(cases,/&lt;interne&gt;/);
  assert.doesNotMatch(cases,/Consulter les versements|Examiner la réclamation/);
  await owner.click('Clôturer le dossier nº 3',{conclusion:'<réponse privée>'});
  assert.deepEqual(owner.calls.find(([name]) => name === 'closeSellerCase'),['closeSellerCase',3n,1n,'<réponse privée>']);
  assert.equal(await mine.show(),before);
  assert.match(await seller.show(), /&lt;réponse privée&gt;/);
  await owner.click('Agences');
  assert.match(await owner.click('Clôturés'), /&lt;réponse privée&gt;/);
  assert.ok(!owner.calls.some(([name]) => ['claimLedger','claimReservation'].includes(name)));
});

test('Délai expiré entre affichage et écriture, relecture du droit sans renvoi', async () => {
  let now = Date.UTC(2027,0,2);
  const demo = createDemo({now:() => now});
  const mine = screen('pilgrim',demo('pilgrim'));
  await mine.show();
  const submit = 'Envoyer la réclamation';
  await mine.click(submit, {text:'Première demande'});
  await demo('admin').closeClaim(1n,2n,'Décision');
  await mine.show();
  now += 31*86400000;
  const html = await mine.click(submit,{text:'Nouvelle demande'});
  assert.match(html,/Délai dépassé/);
  assert.doesNotMatch(html,/Envoyer la réclamation/);
  assert.equal(mine.calls.filter(([name]) => name === 'openClaim').length,2);
  assert.deepEqual(mine.calls[mine.calls.findLastIndex(([name]) => name === 'openClaim')+1],['claimRight',1n]);
});

test('Une version périmée ou une lecture refusée ne déclenche pas de nouvelle écriture', async () => {
  for (const code of ['stale','forbidden']) {
    const actor = createDemo()('pilgrim');
    actor.openClaim = async () => ({err:{[code]:null}});
    const mine = screen('pilgrim',actor);
    await mine.show();
    await assert.rejects(mine.click('Envoyer la réclamation',{text:'Demande'}), {code});
    assert.equal(mine.calls.filter(([name]) => name === 'openClaim').length,1);
  }
});

test('Pas de consultation hors rôle ni de mélange de réservations', async () => {
  const demo = createDemo();
  const visitor = screen('public',demo('public'));
  await assert.rejects(visitor.show(), /connexion/);
  assert.deepEqual(visitor.calls,[]);
  const actor = demo('admin');
  const owner = screen('admin',actor);
  const read = actor.claimReservation;
  await owner.show();
  actor.claimReservation = async id => ({ok:{...(await read(id)).ok,id:44n}});
  await assert.rejects(owner.click('Examiner la réclamation · DEMO-002'),/dossier a changé/);
  actor.claimReservation = read;
  await owner.show();
  await owner.click('Examiner la réclamation · DEMO-002');
  actor.claimLedger = async id => ({ok:{reservation:id,payments:[{reservation:99n}]}});
  await assert.rejects(owner.click('Consulter les versements'),/dossier a changé/);
  assert.ok(!owner.params().ledger);
});

test('Les avis d’ouverture restent identiques même si le service renvoie des champs privés', async () => {
  const actor = createDemo()('pilgrim'), read = actor.caseNotices;
  const mine = screen('pilgrim',actor), expected = await mine.show();
  actor.caseNotices = async id => ({ok:(await read(id)).ok.map(row=>({
    ...row, text:'interne', conclusion:['privé'], id:123n, code:'secret', closedAt:[1n]
  }))});
  assert.match(expected,/Dépôt le/);
  assert.equal(await mine.show(),expected);
});

test('Le Commercial consulte les conclusions sans aucun appel réservé au Chef', async () => {
  const demo = createDemo(), actor = demo('commercial',{commercial:1n});
  const view = screen('commercial',actor);
  const version = (await demo('pilgrim').openClaim(1n,1n,'Texte initial')).ok;
  await demo('admin').closeClaim(1n,version,'Solution convenue');
  const html = await view.show();
  assert.match(html,/Solution convenue/);
  assert.doesNotMatch(html,/Texte initial|Ouvrir un dossier|Clôturer|Dossiers de l’agence/);
  assert.deepEqual(view.calls.map(([method])=>method),['sellerClosedClaims']);
  // Un refus du faux service ne doit pas dissimuler une fuite du transport.
  const sent=[];
  const probe = name => async()=>{ sent.push(name); return {ok:null}; };
  const invoke = transport({mySellerCases:probe('lecture'),openSellerCase:probe('écriture')},'commercial',()=>true);
  await assert.rejects(invoke(false,'mySellerCases',{agency:1n},0n,5n),/autorisée/);
  await assert.rejects(invoke(true,'openSellerCase',1n,'clé','texte'),/autorisée/);
  assert.deepEqual(sent,[]);
  assert.deepEqual((await actor.openSellerCase(1n,'clé','texte')).err,{forbidden:null});
  assert.deepEqual((await demo('commercial',{commercial:2n}).sellerClosedClaims({agency:1n},0n,5n)).err,{forbidden:null});
});

test('Dossier vendeur, réponse perdue puis relecture et reprise explicite avec la même clé', async () => {
  const actor = createDemo()('seller'), open = actor.openSellerCase;
  const seller = screen('seller',actor), save = 'Ouvrir un dossier', data = {text:'Exemple unique'};
  await seller.show();
  assert.throws(()=>seller.click(save,{text:'x'.repeat(1001)}),/1 000/);
  actor.openSellerCase = async (...args) => { await open(...args); throw Error(); };
  await assert.rejects(seller.click(save,data), /incertaine/);
  actor.openSellerCase = open;
  await seller.show();
  const keys = () => seller.calls.filter(([name])=>name==='openSellerCase').map(row=>row[2]);
  assert.equal(keys().length,1);
  assert.match(keys()[0],/^[a-f0-9-]{36}$/);
  assert.deepEqual([...seller.caseKeys],[[1n,keys()[0]]]);
  const html = await seller.click(save,data);
  assert.equal(keys().length,2);
  assert.equal(keys()[0],keys()[1]);
  assert.equal(html.match(/Exemple unique/g).length,1);
});

test('Réponse perdue, dossier reconnu sur relecture, autre dossier sans conflit ni envoi implicite', async () => {
  const actor=createDemo()('seller'), open=actor.openSellerCase;
  const seller=screen('seller',actor), save='Ouvrir un dossier';
  await seller.show();
  actor.openSellerCase=async(...args)=>{await open(...args);throw Error()};
  await assert.rejects(seller.click(save,{text:'Premier dossier'}),/incertaine/);
  actor.openSellerCase=open;
  const html=await seller.show();
  assert.match(html,/Premier dossier/);
  assert.match(html,/Je reconnais le dossier nº 3/);
  assert.doesNotMatch(html,/Je reconnais le dossier nº 2/);
  await seller.click('Je reconnais le dossier nº 3');
  const writes=()=>seller.calls.filter(row=>row[0]==='openSellerCase');
  assert.equal(writes().length,1);
  assert.equal(seller.caseKeys.size,0);
  await seller.click(save,{text:'Autre dossier'});
  assert.equal(writes().length,2);
  assert.notEqual(writes()[0][2],writes()[1][2]);
});

test('Le profil et la sortie de page isolent aussi les réponses tardives', async () => {
  const {caseSession}=await import('../contrat.js');
  const profile=new EventTarget(), win=new EventTarget(), current=caseSession(profile,win);
  for(const [target,type] of [[profile,'change'],[win,'pagehide']]){
    const previous=current();
    previous.set(1n,'clé');
    target.dispatchEvent(new Event(type));
    previous.set(2n,'tardif');
    assert.equal(current().size,0);
    assert.notEqual(current(),previous);
  }
});

test('Réponse vendeur à un avis inconnu, même refus que le service', async () => {
  const seller=createDemo()('seller');
  assert.deepEqual((await seller.replyReview(999n,1n,'Réponse')).err,{forbidden:null});
});

for (const role of ['files','accounting','logistics']) {
  test('Conclusions seules dans la bonne agence · '+role,async()=>{
    const demo=createDemo();
    const v=(await demo('pilgrim').openClaim(1n,1n,'Message privé')).ok;
    await demo('admin').closeClaim(1n,v,'Réponse partagée');
    const actor=demo(role,{[role]:1n});
    const view=screen('commercial',actor);
    const html=await view.show();
    assert.match(html,/Réponse partagée/);
    assert.doesNotMatch(html,/Message privé|Ouvrir un dossier|Clôturer|Dossiers de l’agence/);
    assert.deepEqual(view.calls.map(([name])=>name),['sellerClosedClaims']);
    for(const wrong of [{[role]:2n},{chef:1n},{}]){
      await assert.rejects(screen('commercial',demo(role,wrong)).show(),/autorisée/);
    }
    assert.deepEqual(await actor.mySellerCases({agency:1n},0n,8n),{err:{forbidden:null}});
    assert.deepEqual(await actor.openSellerCase(1n,'clé','motif'),{err:{forbidden:null}});
  });
}

test('Deux réclamations, la seconde lecture reste liée à la réservation choisie', async () => {
  const demo = createDemo();
  await demo('pilgrim').openClaim(1n,1n,'Première demande privée');
  const owner = screen('admin',demo('admin'));
  const rows = await owner.show();
  assert.match(rows,/Examiner la réclamation · DEMO-001/);
  assert.match(rows,/Examiner la réclamation · DEMO-002/);
  assert.doesNotMatch(rows,/Première demande privée|Le reçu de mon acompte/);
  const detail = await owner.click('Examiner la réclamation · DEMO-002');
  assert.deepEqual(owner.calls,[['claims',0n,8n],['claimReservation',2n]]);
  assert.match(detail,/Le reçu de mon acompte/);
  assert.doesNotMatch(detail,/Première demande privée|RECU-/);
  const ledger = await owner.click('Consulter les versements');
  assert.match(ledger,/RECU-2/);
  assert.doesNotMatch(ledger,/RECU-1/);
});

test('Deux dossiers sur la même réservation, seule la clôture ciblée est envoyée', async () => {
  const demo = createDemo();
  const seller = demo('seller');
  await seller.openSellerCase(1n,'premier','Dossier à clore');
  await seller.openSellerCase(1n,'second','Dossier à conserver');
  const actor = demo('admin');
  const owner = screen('admin',actor);
  await owner.show();
  const rows = await owner.click('Agences');
  assert.match(rows,/Clôturer le dossier nº 4/);
  assert.match(rows,/Clôturer le dossier nº 3/);
  assert.match(rows,/Conclusion du dossier nº 3/);
  await owner.click('Clôturer le dossier nº 3',{conclusion:'Résolu'});
  assert.deepEqual(owner.calls.filter(([name])=>name==='closeSellerCase'),
    [['closeSellerCase',3n,1n,'Résolu']]);
  const list = async open => (await actor.sellerCases(open,0n,8n)).ok.items.map(c=>c.id);
  assert.deepEqual(await list(true),[4n,2n]);
  assert.deepEqual(await list(false),[3n,1n]);
});

test('Le parcours commun refuse une commande ambiguë sans appeler le service', async () => {
  const {screen:shared} = await import('./parcours.mjs');
  const actor = createDemo()('admin');
  let calls = 0;
  const owner = shared(actor,'admin',{});
  await owner.render(ui => {
    ui.action('Ouvrir', () => { calls++; });
    ui.action('Ouvrir', () => { calls++; });
  });
  await assert.rejects(owner.choose('Ouvrir'),/Commande ambiguë/);
  assert.equal(calls,0);
});
