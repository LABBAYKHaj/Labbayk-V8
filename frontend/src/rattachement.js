// Règles de lecture T1-R2. redeem accepte les trois genres de code et ne
// renvoie que l'identifiant. Ces contrôles n'annulent jamais une écriture.
export function checkAccess(pending, account, principal, access, memberships) {
  const id = String(account.id);
  if (!principal || !/^[1-9][0-9]*$/.test(id) || !account.keys.some(k => k.toText() === principal) ||
      (pending.receipt && pending.receipt !== id)) return {status:'inconsistent'};
  if (!pending.base) return pending.expected ? {status:'inconsistent'} : {status:'first', id};
  if (account.version === 1n) return {status:'invitation'};
  if (account.keys.length > 1) return {status:'device'};
  if (id !== pending.expected) return {status:'mismatch'};
  if (typeof access?.sponsored !== 'bigint') return {status:'inconsistent'};
  const member = memberships.find(m => m.agency === access.sponsored && m.active && !('closed' in m.agencyState));
  if (typeof account.version !== 'bigint' || account.version < 2n || account.keys.length !== 1 ||
      account.recoveryReady !== false || !member || 'chief' in member.role) return {status:'inconsistent'};
  return {status:'relink', id, agency:member.agency, name:member.name, role:Object.keys(member.role)[0]};
}

export const browserHint = 'Votre clé d’accès est liée à ce navigateur. Chrome et Samsung Internet peuvent ouvrir des comptes différents sur le même téléphone.';
export const codeHint = 'Ce code exclut les chiffres zéro et un ainsi que les lettres O et I.';
export const codeField = '<label>Code à usage unique<input name="code" class="digits" aria-describedby="code-hint" spellcheck="false" autocomplete="off" autocapitalize="characters" required maxlength="11" placeholder="ABCD EFGH"></label>' +
  '<small id="code-hint">'+codeHint+'</small>';
export const warning = 'Utilisez uniquement le code de rattachement donné par votre chef. Une invitation utilisée ici créerait un autre compte et serait consommée. Un rattachement accepté coupe les anciens accès dès l’envoi.';
const blocked = {
  invitation:'Une invitation a créé un nouveau compte et a été consommée. Signalez-le au chef pour qu’il vérifie ce nouveau membre.',
  device:'Ce code a ajouté un appareil. Il n’a pas retiré les anciens accès. Contactez votre chef avant de continuer.',
  mismatch:'Le compte retrouvé diffère du numéro demandé. Contactez votre chef pour vérifier le rattachement.',
  inconsistent:'Impossible de confirmer le rattachement. Vérifiez le compte et le rôle avec votre chef.'
};

export function deviceCodes({read, write, dialog, note, row, link, esc, refresh, say,
                             vault, connectDevice, logout, roles}) {
  const resumeButton = () => row('resume','restore','Reprendre la vérification','Avec le nouveau code secret');
  let abandonAttempt = null;
  const end = () => {
    abandonAttempt = null;
    if (vault.status().provisional) {
      logout();
      vault.release();
    }
  };
  function paused(message) {
    end();
    dialog('Accès en attente', note(message, 'warn') +
      '<p>La clé provisoire est protégée dans ce navigateur. Reprenez avec le nouveau code secret, sans effacer les données.</p>' + resumeButton());
  }
  function resume() {
    abandonAttempt = vault.prepareAbandonment();
    dialog('Reprendre la vérification',
      '<p>La clé provisoire de cet essai est enregistrée dans ce navigateur.</p>' +
      '<label>Nouveau code secret choisi lors de cet essai<input name="pin" type="password" class="digits" inputmode="numeric" pattern="[0-9]{6,12}" maxlength="12" autocomplete="off" required></label>' +
      '<small>Le compte sera vérifié avant tout autre envoi.</small>' +
      link('forgot-pending','J’ai oublié ce nouveau code secret'), 'resume', 'Vérifier mon accès');
  }
  function abandonPrompt() {
    dialog('Abandonner cette tentative ?',
      '<p>La clé provisoire sera définitivement effacée de ce navigateur. Votre coffre principal, s’il existe, restera intact.</p>' +
      note('Si le rattachement a déjà réussi, les anciens accès sont coupés. Vous risquez de perdre votre seul accès au compte. Vérifiez avec votre chef avant de continuer.','warn') +
      '<label class="toggle">Je comprends que je peux avoir besoin d’un nouveau rattachement.<input type="checkbox" name="understood" value="yes" required></label>',
      'abandon','Effacer la clé provisoire','resume');
  }
  async function abandon(fd) {
    if (!abandonAttempt || fd.get('understood') !== 'yes') return;
    await abandonAttempt(true);
    end();
    dialog('Tentative abandonnée',
      '<p>Seule la clé provisoire a été effacée. Si le code à usage unique a déjà servi, demandez un nouveau code à votre chef.</p>' +
      (vault.status().exists ?
        row('forgot','restore','Recommencer le rattachement','Avec le numéro du compte et un nouveau code') +
        row('unlock','lock','Ouvrir mon espace','Si votre ancien accès est encore valable') :
        row('code','key','J’ai un code','Invitation, nouvel appareil ou rattachement')));
  }
  function forgot() {
    if (vault.status().pending) return resume();
    dialog('J’ai oublié mon code secret',
      note(browserHint) +
      '<p>Demandez au chef de votre agence d’origine votre numéro de compte et un code de rattachement valable 24 heures.</p>' +
      '<label>Numéro du compte à retrouver<input name="expected" inputmode="numeric" pattern="[1-9][0-9]{0,4}" maxlength="5" required placeholder="Ex. 3"></label>' +
      codeField + note('Si vous avez déjà enregistré un secours personnel Internet Identity, l’agence ne peut plus vous rattacher. La reprise par cette identité n’est pas disponible dans cette interface d’essai.'),
      'relink', 'Vérifier ma saisie', 'unlock');
  }
  function refuse(reason) {
    dialog('Accès non remplacé',note(blocked[reason], 'warn') +
      '<p>Le coffre précédent est conservé. Le registre a pu modifier les accès. Fermez pour reprendre plus tard.</p>' +
      link('discard','Abandonner cette tentative'));
  }
  function retry(pending, different = false) {
    if (pending.phase === 'sent') {
      return dialog('Vérifier avant de renvoyer',
        note('Aucun compte retrouvé pour le moment. Si vous avez encore le code, saisissez le même. Un nouveau contrôle précédera l’envoi.','warn') +
        (different ? note('Le code saisi est différent. Aucun envoi effectué.','warn') : '') +
        codeField, 'retry', 'Vérifier puis renvoyer le même code');
    }
    dialog('Utiliser un autre code',
      (pending.expected ? note('Compte nº '+pending.expected+' · '+warning,'warn') : note('Demandez un nouveau code à la personne qui l’a émis.')) +
      codeField + link('discard','Abandonner cette tentative'), 'retry', 'Confirmer et utiliser le code');
  }
  const current = () => {
    const s = vault.status();
    if (!s.provisional) throw new Error('Session terminée');
    return vault.profile();
  };
  async function lookup() {
    try { return await read('myAccount'); }
    catch (e) {
      if (e.code === 'notFound') return null;
      throw e;
    }
  }
  async function verify(account, confirmation) {
    const pending = current();
    if (pending.phase === 'blocked') return refuse(pending.reason);
    if (!account) {
      if (['ready','refused','sent'].includes(pending.phase)) return retry(pending);
      return paused('La réponse du registre reste incertaine. Attendez puis vérifiez à nouveau. Aucun code ne sera renvoyé automatiquement.');
    }
    const principal = vault.identity().getPrincipal().toText();
    const [access, memberships] = pending.base ? await Promise.all([read('myAccess'),read('myMemberships')]) : [];
    current();
    const result = checkAccess(pending,account,principal,access,memberships);
    if (result.status === 'inconsistent') return paused(blocked.inconsistent);
    if (result.status !== 'first' && result.status !== 'relink') {
      await vault.savePending({...pending,phase:'blocked',reason:result.status});
      return refuse(result.status);
    }
    const {id,agency,name,role} = result;
    if (pending.base && !Object.hasOwn(roles,role)) return paused(blocked.inconsistent);
    const proof = pending.base ? [id,String(account.version),String(agency),name,role] : [];
    if (confirmation && proof.some((field,i) => field !== pending.proof?.[i]))
      return paused('Les informations du compte ont changé. Vérifiez-les à nouveau.');
    if (!confirmation) {
      await vault.savePending({...pending,phase:'verified',receipt:id,proof});
      if (pending.base) {
        return dialog('Vérifiez votre compte',
          '<h3>Compte nº '+esc(id)+'</h3><p>'+esc(name)+' · '+esc(roles[role])+'</p>' +
          note('Le registre a accepté le code. Les anciens accès peuvent déjà être coupés. Confirmez uniquement si vous reconnaissez ce compte.','warn') +
          '<small>Fermer conserve la clé provisoire pour reprendre plus tard.</small>', 'replace', 'Remplacer l’accès de ce navigateur');
      }
    }
    await vault.promote(id,confirmation);
    await refresh('account');
    say('Accès enregistré.');
  }
  async function send(value) {
    const pending = current();
    // La phase est scellée avant l'appel. Une fermeture au mauvais moment
    // ne transforme jamais une écriture incertaine en refus explicite.
    if (!['ready','refused','sent'].includes(pending.phase)) return verify(await lookup(),false);
    // Empreinte conservée uniquement dans le profil chiffré. Ni le code à
    // usage unique ni le code secret ne sont enregistrés dans le profil.
    const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
    const digest = btoa(String.fromCharCode(...new Uint8Array(bytes)));
    if (pending.phase === 'sent' && digest !== pending.digest) return retry(pending,true);
    const {base,expected} = pending;
    await vault.savePending({base,expected,phase:'sent',digest});
    let id;
    try { id = await write('redeem',value); }
    catch (e) {
      if (!['notFound','expired','forbidden','limit','unavailable','notOperational','suspended','conflict','unauthenticated','invalid','recoveryRequired'].includes(e.code))
        return paused('Résultat incertain. Vérifiez le compte avant de recommencer.');
      if (pending.phase === 'sent') {
        const account = await lookup();
        if (account) return verify(account,false);
      }
      await vault.savePending({base,expected,phase:'refused'});
      return paused(e.code === 'notFound' || e.code === 'expired' ?
        'Code introuvable, expiré ou déjà utilisé. Demandez un nouveau code.' :
        'Le registre a refusé ce code. Vérifiez votre situation avec la personne qui l’a émis.');
    }
    await vault.savePending({base,expected,phase:'accepted',receipt:String(id)});
    return verify(await lookup(),false);
  }
  // Ne jamais laisser la clé de travail servir de session applicative.
  async function safely(operation) {
    try { await operation(); }
    catch (e) {
      if (!vault.status().provisional) throw e;
      paused('Vérification interrompue. L’accès en attente a été conservé.');
    }
  }
  async function start(pin, request) {
    await vault.prepare(pin,request.expected || '',request.n);
    return safely(async () => {
      await connectDevice(vault.identity());
      await vault.withPendingLock(() => send(request.value));
    });
  }
  async function continueWith(pin) {
    await vault.resume(pin);
    return safely(async () => {
      await connectDevice(vault.identity());
      await verify(await lookup(),false);
    });
  }
  const resend = value => safely(() => vault.withPendingLock(async () => {
    const account = await lookup();
    return account ? verify(account,false) : send(value);
  }));
  const replace = () => safely(async () => {
    if (current().phase !== 'verified') throw new Error('Reprise requise');
    await verify(await lookup(),true);
  });
  function discardPrompt() {
    dialog('Abandonner la tentative ?', note('Seule la clé provisoire sera effacée de ce navigateur. Les opérations déjà acceptées par le registre resteront en vigueur. Vérifiez avec votre chef avant de continuer.','warn'),
      'discard','Effacer la clé provisoire');
  }
  async function discard() {
    await vault.discardPending();
    logout();
    await refresh('home');
    say('Tentative abandonnée.');
  }
  return {forgot,resume,resumeButton,abandonPrompt,abandon,start,continueWith,resend,replace,discardPrompt,discard,end};
}
