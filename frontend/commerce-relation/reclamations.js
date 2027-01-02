import {borne} from './contrat.js';
// Lot 3b. Le service décide des droits et vérifie la version à l’écriture.
const card = body => '<article class="card stack">' + body + '</article>';
const hint = text => '<p class="muted">' + text + '</p>';
const stamp = (ui, at) => ui.esc(ui.date(at));
const description = (label, name) =>
  '<label>' + label + '<textarea name="' + name + '" rows="4" required></textarea></label>';

function requiredText(data, name) {
  const value = data.get(name)?.trim();
  if (!value) throw Error('Saisissez un texte avant de continuer.');
  return borne(value, 1000, name === 'conclusion' ? 'la conclusion' : 'le texte');
}

function check(ok) {
  if (!ok) throw Object.assign(Error('Le dossier a changé. Actualisez la liste.'), {reset:true});
}

function tabs(ui, choices, selected) {
  return '<div class="tabs row">' + choices.map(([panel, label]) =>
    ui.action(label, () => ui.go({panel}), panel === selected ? 'active' : '')
  ).join('') + '</div>';
}

function list(page, render, empty) {
  return (page.items.length ? page.items.map(render).join('') : card(hint(empty))) + page.pager;
}

// Le texte d’une réclamation close appartient au seul pèlerin qui l’a ouverte.
function history(ui, page, mine = false) {
  return list(page, row => card(
    '<h3>' + ui.esc(row.code) + '</h3>' +
    hint('Ouverte le ' + stamp(ui, row.openedAt) + ' · Clôturée le ' + stamp(ui, row.closedAt)) +
    (mine ? '<strong>Votre demande</strong><p>' + ui.esc(row.text) + '</p>' : '') +
    '<strong>Conclusion</strong><p>' + ui.esc(row.conclusion) + '</p>'
  ), 'Aucune réclamation clôturée.');
}

async function openClaim(ui, reservation, data) {
  try {
    return await ui.write('openClaim', reservation.id, reservation.version, requiredText(data, 'text'));
  } catch (error) {
    if (error.code !== 'forbidden' && error.code !== 'conflict') throw error;
    // Le droit a pu changer depuis l’affichage, y compris sans changement de version.
    const current = await ui.call('claimRight', reservation.id);
    if (current.open.length) return ui.go({});
    throw error;
  }
}

async function pilgrim(ui) {
  const id = ui.reservation;
  const r = await ui.call('myReservation', id);
  check(r.id === id);
  const right = await ui.call('claimRight', id);
  const notices = await ui.call('caseNotices', id);
  const closed = await ui.page('myClosedClaims', id);
  check(closed.items.every(c => c.reservation === id && c.code === r.code));
  const current = r.claim[0];
  const block = right.open[0];
  check(!!current === !!(block && Object.hasOwn(block, 'alreadyOpen')));
  let body = '<p class="eyebrow">Réservation ' + ui.esc(r.code) + '</p>';
  if (current) {
    body += '<h3>Réclamation en cours</h3>' + hint('Envoyée le ' + stamp(ui, current.at)) +
      '<p>' + ui.esc(current.text) + '</p>';
  } else if (block) {
    body += '<h3>' + (Object.hasOwn(block, 'tooLate') ? 'Délai dépassé' : 'Ouverture indisponible') + '</h3>';
    if (right.until.length) body += hint('Fin du délai le ' + stamp(ui, right.until[0]));
  } else {
    body += '<h3>Nouvelle réclamation</h3>';
    if (right.until.length) body += hint('Envoi possible jusqu’au ' + stamp(ui, right.until[0]));
    body += ui.form('Envoyer la réclamation', description('Votre réclamation', 'text'),
      data => openClaim(ui, r, data));
  }
  // Une ligne par avis d’ouverture, même si deux dates coïncident.
  const news = notices.length ? card('<h3>Réclamations de l’agence</h3><ul>' +
    notices.map(({at}) => '<li>Dépôt le ' + stamp(ui, at) + '</li>').join('') + '</ul>') : '';
  return card(body) + news + '<h3>Réclamations clôturées</h3>' + history(ui, closed, true);
}

function closeForm(ui, seller, id, version) {
  const notice = seller
    ? 'Seuls l’agence et le propriétaire verront la conclusion.'
    : 'Le pèlerin et l’agence verront la conclusion. La clôture libère la photo de preuve et met fin à votre accès au texte et aux versements.';
  return ui.form(seller ? 'Clôturer le dossier nº ' + id : 'Clôturer la réclamation',
    hint(notice) + description(seller ? 'Conclusion du dossier nº ' + ui.esc(id) : 'Conclusion', 'conclusion'),
    data => ui.write(seller ? 'closeSellerCase' : 'closeClaim', id, version, requiredText(data, 'conclusion')));
}

function sellerCase(ui, row) {
  const closed = row.closedAt.length > 0;
  check(closed === (row.conclusion.length > 0));
  return card('<div class="row"><h3>' + ui.esc(row.code) + '</h3>' +
    '<span class="badge">' + (closed ? 'Clôturé' : 'En cours') + '</span></div>' +
    hint('Dossier n° ' + ui.esc(row.id) + ' · Déposé le ' + stamp(ui, row.at)) +
    '<p>' + ui.esc(row.text) + '</p>' +
    (closed ? '<strong>Conclusion du ' + stamp(ui, row.closedAt[0]) + '</strong><p>' +
      ui.esc(row.conclusion[0]) + '</p>' : ui.role === 'admin' ? closeForm(ui, true, row.id, row.version) : ''));
}

async function seller(ui) {
  const conclusions = ui.params.panel === 'conclusions';
  const nav = tabs(ui, [['mine', 'Dossiers de l’agence'], ['conclusions', 'Réclamations des pèlerins']],
    conclusions ? 'conclusions' : 'mine');
  if (conclusions) return nav + history(ui, await ui.page('sellerClosedClaims', ui.seller));
  const page = await ui.page('mySellerCases', ui.seller);
  const previous = ui.caseKeys.get(ui.reservation);
  const key = previous ?? crypto.randomUUID();
  function render(row) {
    const content = sellerCase(ui, row);
    if (!previous || row.reservation !== ui.reservation) return content;
    // Le contrat ne renvoie pas la clé. Une date ou un texte semblable
    // ne prouve pas à lui seul qu'il s'agit bien du dépôt en attente.
    return card(content + ui.action('Je reconnais le dossier nº ' + row.id, () => {
      if (ui.caseKeys.get(ui.reservation) === previous) ui.caseKeys.delete(ui.reservation);
      return ui.go({});
    }));
  }
  function submit(data) {
    const message = requiredText(data, 'text');
    // Aucune relance automatique. Après perte de réponse, une nouvelle saisie
    // présente la même clé au service, qui compare le contenu sans le dupliquer.
    ui.caseKeys.delete(ui.reservation);
    return ui.write('openSellerCase', ui.reservation, key, message).catch(error => {
      if (error.uncertain) ui.caseKeys.set(ui.reservation, key);
      if (error.code === 'conflict') {
        ui.caseKeys.delete(ui.reservation);
        error.reset = true;
      }
      throw error;
    });
  }
  const form = card('<h3>' + (previous ? 'Reprendre le dépôt' : 'Nouvelle réclamation de l’agence') + '</h3>' +
    hint('Réservation n° ' + ui.esc(ui.reservation) + ' · Le pèlerin verra seulement la date du dépôt.') +
    ui.form('Ouvrir un dossier', description('Motif de l’agence', 'text'),
      submit));
  const rows = list(page, render, 'Aucun dossier déposé par l’agence.');
  if (!previous) return nav + form + rows;
  return nav + card(hint('Réponse incertaine. Vérifiez vos dossiers avant de renvoyer. Si vous reconnaissez le dépôt, confirmez-le pour préparer un autre dossier. Sinon, reprenez le même texte avec la clé conservée.')) + rows + form;
}

// Les lectures tracées sont déclenchées exclusivement par les deux boutons.
// Le passage vers le détail garde en mémoire uniquement les champs affichés et la version.
async function examine(ui, row) {
  const r = await ui.call('claimReservation', row.reservation);
  const claim = r.claim[0];
  check(r.id === row.reservation && r.code === row.code && claim && claim.at === row.at);
  return ui.go({panel:'detail', detail:{id:r.id, code:r.code, version:r.version, at:claim.at, text:claim.text}});
}

async function payments(ui, detail) {
  const ledger = await ui.call('claimLedger', detail.id);
  check(ledger.reservation === detail.id && ledger.payments.every(p => p.reservation === detail.id));
  const {totalXaf, paidXaf, dueXaf} = ledger;
  const rows = ledger.payments.map(({at, amountXaf, receipt, reversedAt}) => ({at, amountXaf, receipt, reversedAt}));
  return ui.go({panel:'detail', detail, ledger:{totalXaf, paidXaf, dueXaf, rows}});
}

function ledgerView(ui, ledger) {
  const amounts = '<div class="grid">' +
    [['Prix', ledger.totalXaf], ['Versé', ledger.paidXaf], ['Reste dû', ledger.dueXaf]].map(([label, amount]) =>
      '<div><div class="muted">' + label + '</div><strong>' + ui.esc(ui.money(amount)) + '</strong></div>'
    ).join('') + '</div>';
  const entries = ledger.rows.map(p => '<li>' + stamp(ui, p.at) + ' · ' + ui.esc(ui.money(p.amountXaf)) +
    ' · Reçu ' + ui.esc(p.receipt) + (p.reversedAt.length ? ' · Annulé le ' + stamp(ui, p.reversedAt[0]) : '') +
    '</li>').join('');
  return amounts + (entries ? '<ul>' + entries + '</ul>' : hint('Aucun versement.'));
}

function detailView(ui) {
  const {detail, ledger} = ui.params;
  return ui.action('Retour à la liste', () => ui.go({})) +
    card('<h3>Réservation ' + ui.esc(detail.code) + '</h3>' +
      hint('Réclamation du ' + stamp(ui, detail.at)) + '<p>' + ui.esc(detail.text) + '</p>') +
    card('<h3>Versements</h3>' + (ledger ? ledgerView(ui, ledger) : (hint('Cette consultation sera inscrite au journal.') +
      ui.action('Consulter les versements', () => payments(ui, detail))))) +
    card('<h3>Décision de clôture</h3>' + closeForm(ui, false, detail.id, detail.version));
}

async function admin(ui) {
  const {panel} = ui.params;
  if (panel === 'detail') return detailView(ui);
  const agency = panel === 'agency' || panel === 'agencyClosed';
  const closed = panel === 'closed' || panel === 'agencyClosed';
  const pendingPanel = agency ? 'agency' : 'open';
  const closedPanel = agency ? 'agencyClosed' : 'closed';
  const nav = tabs(ui, [['open', 'Pèlerins'], ['agency', 'Agences']], pendingPanel) +
    tabs(ui, [[pendingPanel, 'En cours'], [closedPanel, 'Clôturés']], closed ? closedPanel : pendingPanel);
  if (agency) {
    const page = await ui.page('sellerCases', !closed);
    check(page.items.every(c => (c.closedAt.length > 0) === closed));
    return nav + list(page, row => sellerCase(ui, row), 'Aucun dossier dans cette liste.');
  }
  if (closed) return nav + history(ui, await ui.page('closedClaims'));
  const page = await ui.page('claims');
  return nav + (page.items.length ? hint('Chaque consultation de réservation est inscrite au journal.') : '') +
    list(page, row => card('<h3>Réservation ' + ui.esc(row.code) + '</h3>' +
      hint('Déposée le ' + stamp(ui, row.at)) +
      ui.action('Examiner la réclamation · ' + row.code, () => examine(ui, row), 'primary')), 'Aucune réclamation en cours.');
}

export async function reclamations(ui) {
  switch (ui.role) {
    case 'pilgrim': return pilgrim(ui);
    case 'commercial':
      return '<h3>Réclamations des pèlerins</h3>' + history(ui, await ui.page('sellerClosedClaims', ui.seller));
    case 'seller': return seller(ui);
    case 'admin': return admin(ui);
    default: throw Error('Cet espace nécessite une connexion.');
  }
}
