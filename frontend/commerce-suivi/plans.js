// Contrat Commerce 3a. Les identifiants et versions sont ceux de la lecture,
// jamais des valeurs choisies dans le formulaire.
function short(value, max, label, required = true) {
  const text = String(value ?? '').trim();
  if (required && !text) throw new Error(label + ' obligatoire.');
  if ([...text].length > max) throw new Error(label + ' limité à ' + max + ' caractères.');
  return text;
}

export function plan(ui, model, offer) {
  const {esc} = ui;
  const owner = offer === null;
  const writable = owner ? ui.admin === true : ui.can('sell');
  const groups = [
    ['docs', 'Pièces par voyageur', 'Pièce', 'Ajouter une pièce'],
    ['steps', 'Étapes du dossier', 'Étape', 'Ajouter une étape']
  ];
  const intro = owner
    ? 'Le modèle sert aux offres sans plan personnalisé lors de leur première vente. Les plans déjà copiés sont conservés.'
    : 'Ce plan s’applique à tous les dossiers de l’offre. Toute étape obligatoire compte pour le départ.';
  const title = owner ? 'Modèle de suivi' : 'Plan de suivi de l’offre';
  const limit = kind => Number(ui.settings.find(s => s.key === 'plan.' + kind)?.value ?? 0n);
  const counts = {docs: model.docs.length, steps: model.steps.length};
  const fields = groups.map(([kind, label, item, addLabel]) => {
    const max = limit(kind);
    const row = (entry, i) => {
      const prefix = kind + '-' + i;
      if (!writable) return '<p>' + esc(entry.title) + (entry.required ? ' · Obligatoire' : '') + '</p>';
      return '<div class="card stack"><label>' + item + ' ' + (i + 1) +
        '<input name="' + prefix + '" value="' + esc(entry?.title ?? '') + '"></label>' +
        '<div class="row">' +
        (kind === 'steps' ? '<label><input type="checkbox" name="' + prefix + '-required"' +
          (entry?.required ? ' checked' : '') + '> Obligatoire</label>' : '') +
        '<label><input type="checkbox" name="' + prefix + '-remove"> Retirer</label></div></div>';
    };
    const add = writable && max ? ui.action(addLabel, async () => {
      const box = ui.root.querySelector('[data-plan="' + kind + '"]');
      const kept = counts[kind] - box.querySelectorAll('input[name$="-remove"]:checked').length;
      if (kept >= max) throw new Error('Limite de ' + max + ' lignes atteinte. Retirez une ligne pour en ajouter une.');
      box.insertAdjacentHTML('beforeend', row(null, counts[kind]++));
      box.lastElementChild.querySelector('input').focus();
    }) : '';
    return '<section class="stack"><h3>' + label + '</h3>' +
      (writable ? '<p class="muted">Maximum de ' + max + ' lignes. Chaque titre peut contenir 120 caractères.</p>' : '') +
      '<div class="stack" data-plan="' + kind + '">' + model[kind].map(row).join('') + '</div>' +
      (!model[kind].length && !add ? '<p>Aucune ligne.</p>' : '') + add + '</section>';
  }).join('');
  const save = async fd => {
    const input = {docs: [], steps: []};
    for (const [kind] of groups) {
      for (let i = 0; i < counts[kind]; i++) {
        const name = kind + '-' + i;
        if (fd.has(name + '-remove')) continue;
        const old = model[kind][i];
        const entry = {id: old ? [old.id] : [], title: short(fd.get(name), 120, 'Titre')};
        if (kind === 'steps') entry.required = fd.has(name + '-required');
        input[kind].push(entry);
      }
      if (input[kind].length > limit(kind)) throw new Error('Ce plan dépasse le nombre de lignes autorisé.');
    }
    if (owner) await ui.write('setPlanModel', model.version, input);
    else await ui.write('setOfferPlan', offer, model.version, input);
  };
  return '<section class="card stack"><h2>' + title + '</h2><p>' + intro + '</p>' +
    (writable ? ui.form(owner ? 'Enregistrer le modèle' : 'Enregistrer le plan', fields, save) :
      '<p class="badge">Lecture seule</p>' + fields) + '</section>';
}

const states = {missing:'Manquante', received:'Reçue', validated:'Validée', redo:'À reprendre'};

export function pieces(ui, file, reservation, vendeur) {
  const {esc} = ui;
  const progress = file.progress;
  const sold = Object.hasOwn(file.status, 'sold');
  // Une option vide côté vendeur indique que le détail est confidentiel.
  // Un tableau vide de pièces autorisées signifie qu'aucun état n'a été saisi.
  const docs = vendeur ? (ui.can('readFiles') ? file.docs[0] : null) : file.docs;
  const docBlock = vendeur ? ui.block(file.allowed.setDocState) : '';
  const stepBlock = vendeur ? ui.block(file.allowed.setStep) : '';
  const editDoc = vendeur && sold && !docBlock && ui.can('verifyDoc');
  const editStep = vendeur && sold && !stepBlock && ui.can('manageTasks');
  const when = status => status ? '<small class="muted">' + esc(ui.date(status.at)) + '</small>' : '';
  function piece(traveler, def) {
    const status = docs.find(d => d.traveler === traveler && d.doc === def.id);
    const state = status ? Object.keys(status.state)[0] : 'missing';
    const reason = state === 'redo' ? status.reason : '';
    const fields = editDoc ? ui.form('Enregistrer la pièce',
      '<label>État de la pièce<select name="state">' + Object.entries(states).map(([id, text]) =>
        '<option value="' + id + '"' + (id === state ? ' selected' : '') + '>' + text + '</option>'
      ).join('') + '</select></label>' +
      '<label>Motif pour « À reprendre »<textarea name="reason">' + esc(reason) + '</textarea></label>' +
      '<small class="muted">Motif visible par le pèlerin, 300 caractères maximum.</small>',
      async fd => {
        const key = fd.get('state');
        if (!Object.hasOwn(states, key)) throw new Error('Sélectionnez un état de pièce.');
        const why = key === 'redo' ? short(fd.get('reason'), 300, 'Motif') : '';
        await ui.write('setDocState', file.reservation, file.versions.docs, traveler, def.id, {[key]:null}, why);
      }) : '';
    return '<div class="card stack"><div class="row"><strong>' + esc(def.title) + '</strong>' +
      '<span class="badge">' + (states[state] ?? 'État inconnu') + '</span></div>' + when(status) +
      (reason ? '<p>' + esc(reason) + '</p>' : '') + fields + '</div>';
  }
  function step(def) {
    const status = file.steps.find(s => s.step === def.id);
    const done = status?.done === true;
    const note = vendeur ? status?.note ?? '' : '';
    const fields = editStep ? ui.form('Enregistrer l’étape',
      '<label><input type="checkbox" name="done"' + (done ? ' checked' : '') + '> Étape terminée</label>' +
      '<label>Note interne de l’équipe<textarea name="note">' + esc(note) + '</textarea></label>' +
      '<small class="muted">300 caractères maximum.</small>', async fd => {
        await ui.write('setStep', file.reservation, file.versions.steps, def.id, fd.has('done'),
          short(fd.get('note'), 300, 'Texte', false));
      }) : note ? '<p>Note interne · ' + esc(note) + '</p>' : '';
    return '<div class="card stack"><strong>' + esc(def.title) + '</strong><div class="row">' +
      '<span class="badge">' + (done ? 'Terminée' : 'À faire') + '</span>' +
      (def.required ? 'Obligatoire' : 'Facultative') + '</div>' + when(status) + fields + '</div>';
  }
  let detail = '<p>Aucune pièce demandée.</p>';
  if (!docs) detail = '<p>Votre rôle donne accès au nombre de pièces validées uniquement.</p>';
  else if (file.plan.docs.length) detail = reservation.travelers.map((t, index) =>
    '<details' + (index === 0 ? ' open' : '') + '><summary>' + esc(t.name) +
    '</summary><div class="stack">' + file.plan.docs.map(d => piece(BigInt(index), d)).join('') +
    '</div></details>').join('');
  return '<section class="card stack"><h2>Pièces des voyageurs</h2><p>' +
    progress.docsValidated + ' / ' + progress.docsTotal + ' validées</p>' +
    (docs && docBlock ? '<p class="muted">' + esc(docBlock) + '</p>' : '') + detail + '</section>' +
    '<section class="card stack"><h2>Étapes du dossier</h2><p>' + progress.stepsDone + ' / ' +
    progress.stepsRequired + ' étapes obligatoires terminées</p>' +
    (stepBlock ? '<p class="muted">' + esc(stepBlock) + '</p>' : '') +
    (file.plan.steps.map(step).join('') || '<p>Aucune étape manuelle.</p>') + '</section>';
}

export function tableau(ui, d, stocks) {
  const {esc} = ui;
  const metric = (label, value) => '<div class="card stack"><span class="muted">' + label +
    '</span><strong class="amount">' + esc(String(value)) + '</strong></div>';
  const last = dates => dates.length ? ' · ' + esc(ui.date(dates[0])) : '';
  return '<section class="stack"><h2>Tableau de bord</h2><p class="muted">Au ' + esc(ui.date(d.at)) +
    ' · Montants des ventes actives</p><div class="grid">' +
    metric('Reçu net', ui.money(d.receivedXaf)) + metric('Reste dû', ui.money(d.dueXaf)) +
    metric('Ventes actives', d.activeSales) + metric('Voyageurs', d.travelersSold) +
    metric('Dossiers prêts', d.readyFiles) + metric('Dossiers incomplets', d.incompleteFiles) +
    metric('Demandes ouvertes', d.openRequests) + metric('Départs sous ' + d.soonDays + ' jours', d.departuresSoon) +
    metric('Demandes annulées', d.cancelledRequests) + metric('Ventes annulées', d.cancelledSales) +
    '</div><div class="card"><h3>Suivi des places</h3><p>Alertes · ' + d.placeAlerts + last(d.placeAlertLastAt) +
    '</p><p>Vérifications · ' + d.placesChecks + last(d.placesCheckLastAt) + '</p></div>' +
    '<h3>Places par option</h3><p class="muted">Le nombre disponible correspond à l’hôtel qui a le moins de places.</p>' +
    (stocks.map(s => '<div class="card stack"><strong>' + esc(s.offerTitle) + '</strong><span>' + esc(s.optionLabel) +
      '</span><span class="badge">' + (s.full ? 'Complet' : !s.available.length ? 'Sans stock hôtelier' :
        s.available[0] + (s.available[0] === 1n ? ' place' : ' places')) + '</span></div>').join('') ||
      '<p>Aucune option à afficher.</p>') + '</section>';
}
