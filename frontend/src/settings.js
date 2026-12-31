// Les bornes correspondent au registre. R4 ajoute un réglage facultatif pour la compatibilité R3.
const fields = new Map([
  ['signup.free', ['Inscription libre', 'add']],
  ['signup.phone', ['Inscription par numéro', 'mobile']],
  ['phone.agencyConfirm', ['Confirmation du numéro par une agence', 'agency']],
  ['phone.autoVerify', ['Vérification WhatsApp', 'chat']],
  ['public.browse', ['Visite libre des agences', 'globe']],
  ['public.agencyContact', ['Coordonnées publiques des agences', 'globe']],
  ['public.prices', ['Prix publics', 'wallet']],
  ['messages.beforeBooking', ['Messages avant réservation', 'chat']],
  ['assistant.visitor', ['Assistance IA pour les visiteurs', 'stars']],
  ['assistant.visitorDaily', ['Questions par visiteur et par jour', 'list', 0, 1000]],
  ['lock.idleSeconds', ['Verrouillage après inactivité', 'time', 30, 86400, 'secondes']],
  ['pin.minDigits', ['Code secret des nouveaux appareils', 'lock', 6, 12, 'chiffres']]
]);

const warning = 'Fermer l’inscription libre bloque aussi l’arrivée de nouvelles agences dont le chef doit créer un compte. Les comptes existants et les invitations restent utilisables.';
const opening = 'Ce réglage ouvre les inscriptions à tous. Attendez que le chef soit prêt. Refermez dès la création de son compte ou en cas d’interruption. La fermeture est manuelle.';
const error = (code, message) => Object.assign(new Error(message), {code});
const unavailable = () => error('unavailable', 'Les réglages du registre sont incomplets ou incompatibles. Actualisez la page.');
const stale = () => error('stale', 'Le réglage ou la session a changé. Actualisez la page et vérifiez la valeur actuelle.');
const integer = x => (typeof x === 'bigint' || Number.isSafeInteger(x)) ? Number(x) : NaN;

export function parseSettings(rows) {
  if (!Array.isArray(rows)) throw unavailable();
  const result = {};
  for (const [key, [, , min = 0, max = 1]] of fields) {
    const matches = rows.filter(r => r?.key === key);
    // Le registre R3 en ligne ne connaît pas encore ce réglage.
    if (key === 'public.browse' && matches.length === 0) continue;
    if (matches.length !== 1) throw unavailable();
    const [r] = matches;
    const n = integer(r.value);
    if (integer(r.min) !== min || integer(r.max) !== max ||
        !Number.isSafeInteger(n) || n < min || n > max) throw unavailable();
    result[key] = n;
  }
  return Object.freeze(result);
}

function format(key, value) {
  const [, , min, , unit] = fields.get(key);
  if (min === undefined) return value === 1 ? 'Oui' : 'Non';
  return [value.toLocaleString('fr-FR'), unit].filter(Boolean).join(' ');
}

export function settingsUI({read, write, dialog, close, say, refresh, esc, link, row, group, note, heading, tag}) {
  let shown = null;
  let draft = null;
  let serial = 0;

  async function authorize(p) {
    if (!p?.ii || !p.admin || !p.principal || await read('myAdmin') !== true) {
      throw error('forbidden', 'Ces réglages sont réservés au propriétaire de la plateforme.');
    }
  }

  async function page(p) {
    shown = draft = null;
    await authorize(p);
    const values = parseSettings(await read('settings'));
    shown = {owner: p.principal, values};
    function item(key) {
      const [title, image] = fields.get(key);
      return row('cfg-edit', image, title, format(key, values[key]), key);
    }
    return '<div class="narrow">' + link('account', 'Mon espace') +
      heading('Réglages du propriétaire', 'Choisissez un réglage puis confirmez le changement pour le registre d’essai.') +
      group('Inscription et numéro', tag(values['signup.free'] ? 'Inscription libre ouverte' : 'Inscription libre fermée')) +
      '<section class="paper directory">' + item('signup.free') +
      '<div id="warning-free">' + (values['signup.free'] ? note('Inscription ouverte. Refermez-la immédiatement après la création du compte du chef ou en cas d’interruption.', 'warn') : '') + note(warning, 'warn') + '</div>' +
      item('signup.phone') + item('phone.agencyConfirm') +
      note('Vérification WhatsApp · ' + format('phone.autoVerify', values['phone.autoVerify']) +
           ' dans le registre. L’envoi de messages est désactivé pour cet essai.') +
      '</section>' + group('Visite libre') + '<section class="paper directory">' +
      (Object.hasOwn(values, 'public.browse') ? item('public.browse') +
        note('Lorsque la visite libre est fermée, seuls les comptes enregistrés et le propriétaire peuvent consulter les agences dans cette interface.') :
        note('Ce réglage de visite libre sera disponible avec le registre R4.')) +
      item('public.agencyContact') + item('public.prices') + item('messages.beforeBooking') +
      note('Les choix de prix et de messagerie sont enregistrés pour la suite. Cet essai ne propose ni réservation ni envoi de message.') +
      '</section>' + group('Assistance IA') + '<section class="paper directory">' +
      item('assistant.visitor') + item('assistant.visitorDaily') + '</section>' +
      group('Accès aux comptes') + '<section class="paper directory">' +
      item('lock.idleSeconds') + item('pin.minDigits') +
      note('Les codes secrets des appareils déjà enregistrés restent valables.') + '</section></div>';
  }

  function token() {
    return '<input type="hidden" name="request" value="' + draft.id + '">';
  }

  function confirmChange(value) {
    const {key, before} = draft;
    const [title] = fields.get(key);
    draft = {...draft, value, id: ++serial};
    const caution = key === 'signup.free' ? note(value === 0 ? warning : opening, 'warn') :
      key === 'public.browse' ? note(value === 0 ? 'Les visiteurs sans compte ne pourront plus consulter les agences. Les comptes existants gardent leur accès.' : 'Les fiches des agences actives seront à nouveau consultables sans compte.', 'warn') : '';
    dialog('Confirmer le changement', token() + '<h3>' + esc(title) + '</h3>' +
      '<p>Valeur actuelle · ' + esc(format(key, before)) +
      '</p><p><b>Nouvelle valeur · ' + esc(format(key, value)) + '</b></p>' +
      caution + link('close', 'Annuler'), 'cfg-apply', 'Confirmer et enregistrer');
  }

  async function action(k, key, p) {
    draft = null;
    if (k !== 'cfg-edit' || !fields.has(key) || key === 'phone.autoVerify') {
      throw error('forbidden', 'Réglage indisponible pendant cet essai.');
    }
    await authorize(p);
    if (shown?.owner !== p.principal) throw stale();
    const [title, , min, max, unit] = fields.get(key);
    if (!Object.hasOwn(shown.values, key)) throw error('forbidden', 'Ce réglage est indisponible sur cette version du registre.');
    const before = shown.values[key];
    draft = {key, before, owner: p.principal, id: ++serial};
    if (min === undefined) return confirmChange(1 - before);
    const label = unit ? 'Nombre de ' + unit : 'Nombre de questions';
    dialog(title, token() + '<label>' + esc(label) +
      '<input type="number" name="value" inputmode="numeric" step="1" min="' + min +
      '" max="' + max + '" required value="' + before + '"></label>' +
      '<small>Entrez un nombre entier de ' + min + ' à ' + max + '.</small>',
      'cfg-check', 'Vérifier le changement');
  }

  async function submit(id, fd, p) {
    const request = draft;
    if (!request || request.owner !== p?.principal || fd.get('request') !== String(request.id)) throw stale();
    const {key, before, value} = request;
    if (id === 'cfg-check' && value === undefined) {
      const [, , min, max] = fields.get(key);
      const raw = fd.get('value');
      const n = Number(raw);
      if (min === undefined || typeof raw !== 'string' || !/^\d+$/.test(raw) || n < min || n > max || before === n) {
        throw error('invalid', 'Choisissez une autre valeur dans la plage indiquée.');
      }
      return confirmChange(n);
    }
    if (id !== 'cfg-apply' || value === undefined) throw stale();
    // Consommer la confirmation une seule fois, même si la réponse se perd.
    draft = null;
    close();
    await authorize(p);
    if (parseSettings(await read('settings'))[key] !== before) {
      await refresh();
      throw stale();
    }
    try {
      const result = await write('setSetting', key, BigInt(value));
      if (result !== BigInt(value) || parseSettings(await read('settings'))[key] !== value) throw stale();
    } catch (e) {
      if (e?.code === 'forbidden') throw e;
      throw error('unavailable', 'Enregistrement non confirmé. Actualisez les réglages et vérifiez la valeur avant tout nouvel essai.');
    }
    await refresh();
    say('Réglage enregistré et vérifié.');
  }

  return {page, action, submit};
}
