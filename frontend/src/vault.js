// LABBAYK, essai A4. Une clé d’appareil pour cette origine et ce navigateur.
// Internet Identity utilise son propre stockage. Aucun code secret ne quitte ce module.
import { SignIdentity } from '@icp-sdk/core/agent';
import { Ed25519PublicKey } from '@icp-sdk/core/identity';

const DB = 'labbayk-essai-appareil-v1';
const STORE = 'coffre';
const ENTRY = 'appareil';
const PENDING = 'en-attente';
const utf8 = new TextEncoder();
const errors = {
  invalid: 'Vérifiez la longueur et les chiffres du code secret.',
  pin: 'Code secret incorrect ou coffre illisible. Si vous avez oublié le code, utilisez le secours personnel configuré ou demandez un code de rattachement au chef de votre agence d’origine.',
  pendingPin: 'Code secret incorrect. Utilisez celui choisi au début de cette tentative ou choisissez « J’ai oublié ce nouveau code secret ».',
  busyPending: 'Une opération est en cours dans un autre onglet. Attendez sa fin avant de reprendre.',
  stalePending: 'La tentative a changé. Fermez cet écran et vérifiez votre accès. Aucune clé effacée.',
  delay: 'Trop d’essais. Attendez avant de réessayer.',
  exists: 'Une clé est déjà enregistrée dans ce navigateur.',
  empty: 'Aucune clé enregistrée dans ce navigateur.',
  storage: 'Stockage indisponible ou coffre illisible. La clé existante ne sera pas remplacée.',
  unsupported: 'Ce navigateur ne permet pas de protéger ou d’utiliser la clé de cet appareil.',
  changed: 'Le coffre a changé ou a été verrouillé. Rouvrez votre espace.',
  profile: 'Les informations du compte sont incorrectes.'
};
const fail = code => Object.assign(new Error(errors[code]), { code });
const need = (ok, code) => { if (!ok) throw fail(code); };
const random = n => crypto.getRandomValues(new Uint8Array(n));
const tag = row => row ? row.pub + '/' + row.rev : null;
const remaining = () => Math.max(0, until - Date.now());

let dbPromise, channel, timer;
let unavailable = 'unsupported', revision = null, until = 0;
let pendingRevision = null;
let opened = null, epoch = 0, working = false;
let idleMs = 300000, lastTime = 0, lastTick = 0;
const subscribers = new Set();

function signal(type) {
  try { channel?.postMessage(type); } catch {}
}
function closeSession(reason) {
  ++epoch;
  clearTimeout(timer);
  const notify = !!opened;
  opened = null;
  if (notify) {
    for (const cb of subscribers) {
      try { cb(reason); } catch { console.warn('Écran à actualiser après verrouillage.'); }
    }
  }
}
function lock() {
  closeSession('manual');
  signal('lock');
}
function left() {
  return idleMs - Math.max(Date.now() - lastTime, performance.now() - lastTick);
}
function checkTime() {
  if (opened && left() <= 0) closeSession('idle');
  return !!opened;
}
function schedule() {
  clearTimeout(timer);
  if (checkTime()) timer = setTimeout(schedule, Math.max(1, Math.ceil(left())));
}
function touch() {
  if (!checkTime()) return;
  lastTime = Date.now();
  lastTick = performance.now();
  schedule();
}
function setIdle(seconds) {
  need(Number.isSafeInteger(seconds) && seconds >= 1 && seconds <= 86400, 'profile');
  idleMs = seconds * 1000;
  schedule();
}
function onLock(cb) {
  need(typeof cb === 'function', 'profile');
  subscribers.add(cb);
  return () => subscribers.delete(cb);
}
function status() {
  const unlocked = checkTime();
  return { exists: revision !== null, pending: pendingRevision !== null,
    provisional: unlocked && opened.slot === PENDING, unlocked, remainingMs: remaining(), available: !unavailable };
}
function profile() {
  return checkTime() ? structuredClone(opened.data) : null;
}
function identity() {
  need(checkTime(), 'changed');
  return opened.identity;
}

// L’agent conserve uniquement la clé publique et le numéro d’ouverture.
// Un ancien agent reste inutilisable même après un nouveau déverrouillage.
class DeviceIdentity extends SignIdentity {
  #epoch;
  #pub;
  constructor(pub, e) {
    super();
    this.#epoch = e;
    this.#pub = Ed25519PublicKey.fromRaw(Uint8Array.from(atob(pub), c => c.charCodeAt(0)));
  }
  getPublicKey() {
    return this.#pub;
  }
  #requireSession() {
    need(checkTime() && epoch === this.#epoch && opened.identity === this, 'changed');
  }
  async sign(bytes) {
    this.#requireSession();
    const signature = new Uint8Array(await crypto.subtle.sign('Ed25519', opened.device, bytes));
    this.#requireSession();
    Object.defineProperty(signature, '__signature__', { value: undefined });
    return signature;
  }
}

function validate(row) {
  if (row === undefined) return;
  const bytes = (b, n) => b instanceof Uint8Array && b.length === n;
  const packet = p => bytes(p?.iv, 12) && p.value instanceof Uint8Array && p.value.length > 16;
  need(row?.v === 1 && Number.isSafeInteger(row.rev) && row.rev > 0 &&
    typeof row.pub === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(row.pub) &&
    bytes(row.salt, 16) && packet(row.device) && packet(row.info) &&
    Number.isSafeInteger(row.errors) && row.errors >= 0 &&
    Number.isSafeInteger(row.until) && row.until >= 0, 'storage');
}
function db() {
  if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
    let request, aborted = false;
    try { request = indexedDB.open(DB, 1); } catch { reject(fail('storage')); return; }
    request.onblocked = () => { aborted = true; reject(fail('storage')); };
    request.onerror = () => reject(fail('storage'));
    request.onupgradeneeded = event => {
      if (aborted || event.oldVersion !== 0) { request.transaction.abort(); return; }
      request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      const connection = request.result;
      if (aborted || !connection.objectStoreNames.contains(STORE)) {
        connection.close();
        reject(fail('storage'));
        return;
      }
      connection.onversionchange = () => {
        connection.close();
        dbPromise = null;
        unavailable = 'storage';
        closeSession('changed');
      };
      resolve(connection);
    };
  });
  return dbPromise;
}
// Deux entrées dans le même magasin v1. Chaque mutation relit les deux
// sous le même verrou IndexedDB, y compris entre onglets. Le format du
// coffre principal et ses compteurs ne changent pas pendant la reprise.
async function transaction(change, slot = ENTRY) {
  const connection = await db();
  return new Promise((resolve, reject) => {
    let rows, problem, tx;
    try {
      tx = connection.transaction(STORE, change ? 'readwrite' : 'readonly');
      const store = tx.objectStore(STORE);
      const active = store.get(ENTRY);
      const pending = store.get(PENDING);
      pending.onsuccess = () => {
        try {
          rows = { [ENTRY]: active.result, [PENDING]: pending.result };
          validate(rows[ENTRY]);
          if (slot === PENDING) validate(rows[PENDING]);
          if (!change) return;
          const changes = change(rows[slot], rows);
          for (const [name, next] of Object.entries(changes)) {
            if (name === PENDING && next === undefined) store.delete(PENDING);
            else {
              need(next, 'storage');
              validate(next);
              store.put(next, name);
            }
            rows[name] = next;
          }
        } catch (err) { problem = err; tx.abort(); }
      };
      tx.oncomplete = () => {
        revision = tag(rows[ENTRY]);
        pendingRevision = tag(rows[PENDING]);
        until = rows[ENTRY]?.until || 0;
        resolve(rows[slot]);
      };
      tx.onabort = () => reject(problem || fail('storage'));
    } catch { reject(fail('storage')); }
  });
}
const currentTag = slot => slot === ENTRY ? revision : pendingRevision;
async function init() {
  if (!globalThis.crypto?.subtle || typeof globalThis.structuredClone !== 'function') {
    unavailable = 'unsupported';
    closeSession('unavailable');
    return status();
  }
  try {
    await transaction();
    unavailable = '';
    if (opened && currentTag(opened.slot) !== opened.tag) closeSession('changed');
  } catch {
    unavailable = 'storage';
    closeSession('unavailable');
    dbPromise = null;
  }
  return status();
}
async function exclusive(operation) {
  need(!working, 'changed');
  const e = epoch;
  working = true;
  try {
    await init();
    need(!unavailable, unavailable);
    need(e === epoch, 'changed');
    return await operation(e);
  } catch (err) {
    if (Object.hasOwn(errors, err?.code)) throw err;
    throw fail(err?.name === 'NotSupportedError' ? 'unsupported' : 'storage');
  } finally { working = false; }
}
function checkPin(pin) {
  need(typeof pin === 'string' && /^[0-9]{6,12}$/.test(pin), 'invalid');
}
async function derive(pin, salt) {
  const input = utf8.encode(pin);
  let seed;
  try { seed = await crypto.subtle.importKey('raw', input, 'PBKDF2', false, ['deriveKey']); }
  finally { input.fill(0); }
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    seed, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
function params(iv, pub, role) {
  return { name: 'AES-GCM', iv, tagLength: 128, additionalData: utf8.encode(DB + '/' + pub + '/' + role) };
}
async function seal(key, pub, role, data) {
  const iv = random(12);
  try { return { iv, value: new Uint8Array(await crypto.subtle.encrypt(params(iv, pub, role), key, data)) }; }
  finally { data.fill(0); }
}
async function plain(key, pub, role, body) {
  return new Uint8Array(await crypto.subtle.decrypt(params(body.iv, pub, role), key, body.value));
}
function packed(data) {
  let encoded;
  try { encoded = JSON.stringify(data); } catch { throw fail('profile'); }
  need(data != null && !!encoded && encoded.length <= 65536, 'profile');
  return utf8.encode(encoded);
}
async function newDevice(key) {
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))));
  const bytes = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  return { pub, device: await seal(key, pub, 'device', bytes) };
}
async function openDevice(key, row) {
  const bytes = await plain(key, row.pub, 'device', row.device);
  try { return await crypto.subtle.importKey('pkcs8', bytes, 'Ed25519', false, ['sign']); }
  finally { bytes.fill(0); }
}
function session(row, key, device, data, e, slot, signer = new DeviceIdentity(row.pub, e)) {
  need(e === epoch && currentTag(slot) === tag(row), 'changed');
  opened = { slot, pub: row.pub, revision: row.rev, tag: tag(row), key, device, data, identity: signer };
  lastTime = Date.now();
  lastTick = performance.now();
  schedule();
  return profile();
}
const create = (pin, data, digits = 6) => createEntry(pin, data, digits, ENTRY);
const prepare = (pin, expected, digits) => createEntry(pin, {expected, phase:'ready'}, digits, PENDING);
async function createEntry(pin, data, digits, slot) {
  checkPin(pin);
  need(Number.isInteger(digits) && pin.length === digits, 'invalid');
  return exclusive(async e => {
    need(!opened && !pendingRevision, 'exists');
    const base = revision;
    if (slot === ENTRY) need(!base, 'exists');
    else {
      need(base ? /^[1-9][0-9]{0,4}$/.test(data.expected) : data.expected === '', 'changed');
      data.base = base;
    }
    const salt = random(16);
    const key = await derive(pin, salt);
    pin = null;
    const { pub, device } = await newDevice(key);
    const bytes = packed(data);
    const snap = JSON.parse(new TextDecoder().decode(bytes));
    const info = await seal(key, pub, 'profile/1', bytes);
    const row = { v: 1, rev: 1, salt, pub, device, info, errors: 0, until: 0 };
    const signingKey = await openDevice(key, row);
    await transaction((current, rows) => {
      need(e === epoch && tag(rows[ENTRY]) === base, 'changed');
      need(!current && !rows[PENDING], 'exists');
      return { [slot]: row };
    }, slot);
    signal('changed');
    return session(row, key, signingKey, snap, e, slot);
  });
}
const unlock = pin => unlockEntry(pin, ENTRY);
const resume = pin => unlockEntry(pin, PENDING);
async function unlockEntry(pin, slot) {
  checkPin(pin);
  return exclusive(async e => {
    need(!opened, 'changed');
    const row = await transaction(null, slot);
    need(row, 'empty');
    need(row.until <= Date.now(), 'delay');
    need(e === epoch, 'changed');
    const key = await derive(pin, row.salt);
    pin = null;
    let data, device, ok = false;
    try {
      device = await openDevice(key, row);
      const bytes = await plain(key, row.pub, 'profile/' + row.rev, row.info);
      try { data = JSON.parse(new TextDecoder().decode(bytes)); } finally { bytes.fill(0); }
      ok = true;
    } catch (err) {
      if (err.name === 'NotSupportedError') throw fail('unsupported');
      if (err.name !== 'OperationError') throw fail('storage');
    }
    const fresh = await transaction(current => {
      need(tag(row) === tag(current), 'changed');
      const now = Date.now();
      need(current.until <= now, 'delay');
      const count = ok ? 0 : current.errors + 1;
      const wait = count < 3 ? 0 : Math.min(900000, 30000 * 2 ** Math.min(count - 3, 5));
      return { [slot]: { ...current, errors: count, until: wait ? now + wait : 0 } };
    }, slot);
    signal('attempt');
    if (!ok) throw fail(fresh.until ? 'delay' : slot === PENDING ? 'pendingPin' : 'pin');
    return session(fresh, key, device, data, e, slot);
  });
}
const update = data => updateEntry(data, ENTRY);
const savePending = data => updateEntry(data, PENDING);
async function updateEntry(data, slot) {
  return exclusive(async e => {
    need(checkTime(), 'changed');
    const entry = opened;
    need(entry.slot === slot, 'changed');
    if (slot === PENDING) need(data.base === entry.data.base && data.expected === entry.data.expected, 'changed');
    const row = await transaction(null, slot);
    need(tag(row) === entry.tag, 'changed');
    const bytes = packed(data);
    const snap = JSON.parse(new TextDecoder().decode(bytes));
    const info = await seal(entry.key, row.pub, 'profile/' + (row.rev + 1), bytes);
    const next = await transaction(current => {
      need(checkTime() && e === epoch && tag(current) === entry.tag, 'changed');
      return { [slot]: { ...current, info, rev: current.rev + 1 } };
    }, slot);
    signal('changed');
    return session(next, entry.key, entry.device, snap, e, slot, entry.identity);
  });
}

// L'identité provisoire ne devient l'accès courant qu'après la relecture
// du registre et, si un coffre existe, la confirmation explicite du membre.
async function promote(account, confirmed) {
  return exclusive(async e => {
    need(checkTime() && opened.slot === PENDING, 'changed');
    const entry = opened, {base, expected, phase, receipt} = entry.data;
    need(phase === 'verified' && account === receipt && !!account, 'profile');
    need(base ? confirmed === true && expected === account : base === null && expected === '', 'changed');
    const data = {account};
    const rev = entry.revision + 1;
    const info = await seal(entry.key, entry.pub, 'profile/' + rev, packed(data));
    const active = await transaction((current, rows) => {
      need(checkTime() && e === epoch && tag(current) === base &&
        tag(rows[PENDING]) === entry.tag, 'changed');
      return { [ENTRY]: { ...rows[PENDING], info, rev }, [PENDING]: undefined };
    });
    signal('changed');
    return session(active, entry.key, entry.device, data, e, ENTRY, entry.identity);
  });
}
// Quand le navigateur le permet, empêcher l'abandon pendant l'envoi du
// code dans un autre onglet, y compris entre l'appel et sa réponse.
function withPendingLock(operation) {
  if (!navigator.locks?.request) return operation();
  return navigator.locks.request(DB + '/' + PENDING, {ifAvailable:true}, lock => {
    need(lock, 'busyPending');
    return operation();
  });
}

// Le consentement vaut uniquement pour la tentative affichée. Aucun secret
// n'est lu et la seule mutation permise ici est la suppression de PENDING.
function prepareAbandonment() {
  need(!opened && pendingRevision, 'stalePending');
  const active = revision, pending = pendingRevision, generation = epoch;
  return confirmed => withPendingLock(() => exclusive(async e => {
    need(confirmed === true && !opened && e === generation, 'stalePending');
    await transaction((row, rows) => {
      need(!opened && e === epoch && tag(row) === pending &&
        tag(rows[ENTRY]) === active, 'stalePending');
      return { [PENDING]: undefined };
    }, PENDING);
    closeSession('discard');
    signal('changed');
  }));
}

async function discardPending() {
  return exclusive(async e => {
    need(checkTime() && opened.slot === PENDING, 'changed');
    const entry = opened;
    need(['ready', 'refused', 'blocked'].includes(entry.data.phase), 'changed');
    await transaction(row => {
      need(checkTime() && e === epoch && tag(row) === entry.tag, 'changed');
      return { [PENDING]: undefined };
    }, PENDING);
    closeSession('discard');
    signal('changed');
  });
}

try {
  channel = new BroadcastChannel(DB);
  channel.onmessage = event => {
    if (event.data === 'lock') closeSession('remote');
    if (event.data === 'attempt' || event.data === 'changed') void init();
  };
} catch {}
addEventListener('pagehide', () => closeSession('pagehide'));
addEventListener('pageshow', event => {
  if (event.persisted) { closeSession('pageshow'); void init(); }
});
addEventListener('focus', () => { if (checkTime()) void init(); });
document.addEventListener('visibilitychange', () => { if (checkTime() && !document.hidden) void init(); });
for (const event of ['pointerdown', 'keydown', 'touchstart', 'wheel', 'input']) {
  addEventListener(event, e => { if (e.isTrusted) touch(); }, { capture: true, passive: true });
}

function release() { if (opened?.slot === PENDING) closeSession('release'); }
export const vault = Object.freeze({ release, init, create, unlock, update, prepare, resume, savePending, promote, discardPending, prepareAbandonment, withPendingLock, lock, status, touch, setIdle, onLock, profile, identity });
