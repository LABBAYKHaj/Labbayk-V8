import {createDemo} from './demo.js';
import {caseSession, date, esc, money, page, transport} from './contrat.js';
import {agence, moderation, personnel, publics} from './avis.js';
import {reclamations} from './reclamations.js';
import {agrement, synthese} from './agrement.js';

// Seuls les profils de la démonstration sont commutables. Une même simulation
// permet de suivre un dossier entre ses destinataires, dans cet onglet.
const actorFor = createDemo();
const sections = {
  personal: ['Mon avis', personnel],
  seller: ['Avis reçus', agence],
  public: ['Avis publics', publics],
  claims: ['Réclamations', reclamations],
  overview: ['Vue d’ensemble', synthese],
  moderation: ['Modération', moderation],
  hajj: ['Agrément Hajj', agrement]
};
// Profils de la simulation uniquement. Même vue restreinte pour les quatre lecteurs.
const readers = {commercial:'Commercial',files:'Dossiers',accounting:'Comptabilité',logistics:'Logistique'};
const profiles = {
  pilgrim: ['Mon séjour', 'Séjour à La Mecque · Agence Démo', ['personal', 'claims', 'public', 'hajj']],
  seller: ['Mon agence', 'Chef d’agence · Agence Démo', ['seller', 'claims', 'public', 'hajj']],
  ...Object.fromEntries(Object.entries(readers).map(([key,name])=>
    [key,['Mon agence',name+' · Agence Démo',['claims','hajj']]])),
  admin: ['Suivi des dossiers', 'Espace du propriétaire', ['overview', 'moderation', 'public', 'claims', 'hajj']],
  public: ['Agence Démo', 'Séjour à La Mecque · Visite libre', ['public', 'hajj']]
};
const role = document.querySelector('#role'), nav = document.querySelector('nav');
const title = document.querySelector('h1'), context = document.querySelector('#context');
const root = document.querySelector('#result'), message = document.querySelector('#message');
let revision = 0, busy = false;
const callbacks = new Map();
// Seules les clés d'opérations incertaines survivent à la relecture du même profil.
const caseKeys = caseSession(role, window);

function notify(text = '', error = false) {
  message.hidden = !text;
  message.className = error ? 'error' : '';
  message.textContent = text;
  if (text) message.scrollIntoView({block:'nearest'});
}

function setBusy(value) {
  busy = nav.inert = root.inert = value;
  root.setAttribute('aria-busy', String(value));
}

function clear() {
  revision++;
  callbacks.clear();
  root.replaceChildren();
  root.removeAttribute('aria-label');
  nav.replaceChildren();
  title.textContent = context.textContent = '';
  notify();
  setBusy(false);
}

function fail(error, reset) {
  if (reset) {
    clear();
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Relire mon espace';
    retry.onclick = () => show();
    root.append(retry);
  }
  notify(error?.name === 'Error' ? error.message : 'Affichage indisponible. Relisez votre espace.', true);
}

async function execute(id, data) {
  const fn = callbacks.get(id), active = revision;
  if (!fn || busy || document.hidden) return;
  setBusy(true);
  notify();
  try {
    await fn(data);
  } catch (error) {
    if (active === revision) fail(error, error?.reset);
  } finally {
    if (active === revision) setBusy(false);
  }
}

async function show(view, params = {}, success = '') {
  clear();
  if (document.hidden) return;
  const who = role.value, active = revision;
  const current = () => active === revision && who === role.value && !document.hidden;
  if (!Object.hasOwn(profiles, who)) return fail(Error('Profil indisponible.'), true);
  const [heading, description, tabs] = profiles[who];
  view ??= tabs[0];
  if (!tabs.includes(view)) return fail(Error('Vue indisponible.'), true);
  const [label, render] = sections[view];
  const reader = Object.hasOwn(readers,who);
  const viewRole = reader ? 'commercial' : who;
  const invoke = transport(actorFor(who, reader ? {[who]:1n} : undefined), viewRole, current);

  // Les données et les actions du détail ne sont jamais dans l’URL ou l’historique.
  function bind(fn) {
    if (!current()) throw Error('Session terminée.');
    const id = active + '-' + callbacks.size;
    callbacks.set(id, fn);
    return id;
  }
  const ui = {
    caseKeys:caseKeys(), role:viewRole, reservation:1n, agency:1n, seller:{agency:1n}, offer:1n, params,
    esc, money, date,
    call:(...args) => invoke(false, ...args),
    page:(...args) => page(ui, ...args),
    go:next => current() && show(view, next),
    async write(...args) {
      await invoke(true, ...args);
      // Après une clôture, ne jamais recharger automatiquement les lectures tracées.
      if (current()) await show(view, {}, 'Modification enregistrée.');
    },
    action(text, fn, style = '') {
      return '<button type="button" data-action="' + bind(fn) + '" class="' + esc(style) + '">' +
        esc(text) + '</button>';
    },
    form(text, fields, fn, style = 'primary') {
      return '<form class="stack" autocomplete="off" data-form="' + bind(fn) + '">' + fields +
        '<button type="submit" class="' + esc(style) + '">' + esc(text) + '</button></form>';
    }
  };

  setBusy(true);
  try {
    title.textContent = heading;
    context.textContent = description;
    nav.innerHTML = tabs.map(key => '<button type="button" data-view="' + key +
      '" data-action="' + bind(() => show(key)) + '"' +
      (key === view ? ' aria-current="page"' : '') + '>' + esc(sections[key][0]) + '</button>').join('');
    const html = await render(ui);
    if (!current()) return;
    root.setAttribute('aria-label', label);
    root.innerHTML = html;
    for (const choice of root.querySelectorAll('.tabs button')) {
      choice.setAttribute('aria-pressed', String(choice.classList.contains('active')));
    }
    setBusy(false);
    if (success) notify(success);
    root.focus({preventScroll:true});
    window.scrollTo(0, 0);
  } catch (error) {
    if (current()) fail(error, true);
  }
}

for (const container of [nav, root]) container.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button) execute(button.dataset.action);
});
root.addEventListener('submit', event => {
  event.preventDefault();
  execute(event.target.dataset.form, new FormData(event.target));
});
role.addEventListener('change', () => show());
document.addEventListener('visibilitychange', () => document.hidden ? clear() : show());
window.addEventListener('pagehide', clear);
window.addEventListener('pageshow', event => {
  if (event.persisted && !nav.childElementCount) show();
});
show();
