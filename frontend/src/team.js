import { Principal } from '@icp-sdk/core/principal';

const roles = {
  readOnly: 'Lecture seule', sales: 'Commercial', logistics: 'Logistique',
  files: 'Dossiers', accounting: 'Comptabilité'
};
const changed = 'Vos accès ont changé. Actualisez votre espace avant de continuer.';

function check(ok, message = changed) {
  if (!ok) throw Object.assign(new Error(message), {code:'team'});
}

function recoveryId(text, account) {
  let id;
  try { id = Principal.fromText(text); } catch {}
  const bytes = id?.toUint8Array();
  check(bytes?.length === 29 && bytes[28] === 2 && id.toText() === text,
    'Vérifiez le principal de votre identité de secours dans Labbayk.');
  check(![...account.keys, ...account.recovery].some(key => key.toText() === text),
    'Cette identité est déjà associée à votre compte. Choisissez votre autre identité.');
  return id;
}

export function team({read, write, dialog, close, say, refresh, esc, mainBtn, row, group, note, kind, dict}) {
  const hidden = (key, v) => '<input type="hidden" name="'+esc(key)+'" value="'+esc(v)+'">';
  const label = m => m.name+' · Agence nº '+m.agency;
  const title = m => '<b>'+esc(label(m))+'</b>'+hidden('agency',m.agency);
  const chief = m => kind(m.role) === 'chief';
  const permits = (m, key) => m.permissions.some(v => kind(v) === key);
  const canLead = (m,p) => p.ii && chief(m) && m.active && kind(m.agencyState) !== 'closed' && permits(m,'readProfile');
  const canInvite = m => kind(m.agencyState) === 'active' && permits(m, 'manageTeam');
  const canConfirm = (m,p) => kind(m.agencyState) === 'active' && permits(m,'supportReply') && p.settings['phone.agencyConfirm'] === 1;
  const canAddDevice = p => !p.ii && !p.admin && !p.memberships.some(chief) && p.account.keys.length < 5;

  function menu(p) {
    if (!p?.account) return '';
    let html = '';
    for (const m of p.memberships.filter(m => canLead(m,p))) {
      html += group(label(m));
      if (canInvite(m)) html += row('team-invite','plus','Inviter un membre','Choisir un rôle pour cette agence',m.agency);
      html += row('team-relink','restore','Rattacher un téléphone','Personnel actif parrainé par cette agence',m.agency);
      if (canConfirm(m,p)) html += row('team-confirm','checks','Confirmer un numéro','Sur demande du titulaire du compte',m.agency);
    }
    if (canAddDevice(p)) html += row('team-device','mobile','Ajouter un appareil','Créer un code pour mon autre appareil');
    if (!p.account.recoveryReady) html += row('team-recovery','key','Ajouter mon moyen de secours','Avec une deuxième identité personnelle');
    else html += note('Votre compte dispose d’un moyen de secours personnel.');
    return html;
  }

  // Rattachement sous suspension simple autorisé par le registre.
  // La suspension du chef retire toutes ses permissions, y compris la lecture.
  async function agency(p, id, action) {
    check(p.ii && /^[1-9][0-9]*$/.test(id));
    const members = await read('myMemberships');
    const m = members.find(m => String(m.agency) === id);
    check(m && canLead(m,p));
    if (action === 'team-invite') check(canInvite(m));
    if (action === 'team-confirm') {
      check(canConfirm(m,p));
      check((await read('settings')).some(s => s.key === 'phone.agencyConfirm' && s.value === 1n));
    }
    return m;
  }

  async function eligible(a) {
    const ids = new Set(await read('sponsored',a));
    const available = new Map();
    if (!ids.size) return available;
    let seq, offset = 0n;
    do {
      const page = await read('members', a, {role:[], activeOnly:true, offset, limit:100n});
      check((seq === undefined || seq === page.changeSeq) && page.total <= 200n);
      seq = page.changeSeq;
      for (const m of page.items) {
        const role = kind(m.role);
        if (m.active && ids.has(m.account) && Object.hasOwn(roles,role)) {
          available.set(String(m.account), 'Compte nº '+m.account+' · '+roles[role]);
        }
      }
      offset += BigInt(page.items.length);
      if (offset >= page.total) break;
      check(page.items.length > 0);
    } while (offset < 200n);
    return available;
  }

  async function current(p) {
    check(p?.account);
    const a = await read('myAccount');
    check(a.id === p.account.id && a.version === p.account.version &&
      a.keys.some(k => k.toText() === p.principal));
    return a;
  }

  async function action(k,v,p) {
    const a = await current(p);
    if (k === 'team-device') {
      check(canAddDevice(p) && !(await read('myMemberships')).some(chief));
      return dialog('Ajouter un appareil',
        '<b>Compte nº '+esc(a.id)+'</b><p>Entrez le code sur votre deuxième appareil. Vos accès actuels resteront valables.</p>'+
        note('Toute personne disposant du code peut accéder à ce compte. Gardez-le pour vous. Ce nouveau code annulera le précédent.','warn'),
        k,'Créer mon code');
    }
    if (k === 'team-recovery') {
      check(!a.recoveryReady);
      return dialog('Secours personnel',
        '<p>Sur cette même adresse Labbayk, connectez-vous avec votre autre Internet Identity dans un navigateur distinct. Copiez son principal sans créer de compte.</p>'+
        '<label>Principal de secours<input name="principal" spellcheck="false" autocapitalize="none" maxlength="63" autocomplete="off" required></label>'+
        note('Utilisez uniquement une identité que vous contrôlez. N’entrez jamais votre phrase de récupération.','warn'),
        k,'Vérifier le principal');
    }
    check(['team-invite','team-relink','team-confirm'].includes(k));
    const m = await agency(p,String(v),k);
    if (k === 'team-invite') {
      return dialog('Inviter un membre',title(m)+
        '<label>Rôle dans l’agence<select name="role" required>'+dict(roles,'readOnly')+'</select></label>'+
        note('Remettez le code uniquement à la personne choisie. Ce code lui accordera le rôle sélectionné.'),
        k,'Créer l’invitation');
    }
    if (k === 'team-relink') {
      const options = await eligible(m.agency);
      if (!options.size) return dialog('Rattacher un téléphone',title(m)+
        note('Aucun membre actif ne dépend de cette agence pour son rattachement.')+mainBtn('close','Fermer'));
      return dialog('Rattacher un téléphone',title(m)+
        '<label>Compte du membre<select name="account" required><option value="">Choisir un membre</option>'+
        dict(Object.fromEntries(options))+'</select></label>'+
        note('Vérifiez l’identité du membre auprès de lui avant toute remise du code. Une simple demande ne suffit pas.','warn'),
        k,'Vérifier le compte');
    }
    return dialog('Confirmer un numéro',title(m)+
      '<label>Compte du demandeur<input name="account" type="text" inputmode="numeric" pattern="[1-9][0-9]{0,4}" maxlength="5" required></label>'+
      '<label>Numéro fictif communiqué par le demandeur<input name="phone" type="tel" maxlength="18" placeholder="+23600000001" required></label>'+
      note('Le registre comparera ces informations sans révéler le numéro enregistré. Cette confirmation ne donne aucun accès au compte.'),
      k,'Vérifier les informations');
  }

  function showCode(issued, detail, device = false) {
    check(/^[A-HJ-NP-Z2-9]{8}$/.test(issued.code) && typeof issued.expiresAt === 'bigint',
      'Réponse inattendue. Vérifiez l’état du compte avant toute nouvelle demande.');
    const end = new Date(Number(issued.expiresAt / 1_000_000n));
    const expiry = end.toLocaleString('fr-FR',{dateStyle:'long',timeStyle:'medium'});
    dialog('Code à usage unique',
      '<b>'+esc(detail)+'</b><label>Code<input class="digits" dir="ltr" readonly autocomplete="off" value="'+esc(issued.code)+'"></label>'+
      '<small>Expiration le '+esc(expiry)+' (heure de cet appareil).</small>'+
      note(device ? 'Saisissez ce code sur votre autre appareil avant de fermer cet écran. Gardez-le secret.'
        : 'Remettez ce code en privé au seul destinataire. Il ne sera plus affiché après fermeture.')+
      mainBtn('close','Terminer'));
  }

  // Le formulaire de confirmation est retiré avant l’appel. Une réponse
  // perdue n’autorise jamais le renvoi automatique de l’opération.
  async function submit(id,fd,p) {
    const a = await current(p);
    const field = k => String(fd.get(k) ?? '').trim();
    if (id === 'team-device') {
      check(canAddDevice(p) && !(await read('myMemberships')).some(chief));
      close();
      return showCode(await write('issueDeviceCode'),'Mon appareil · Compte nº '+a.id,true);
    }
    if (id === 'team-recovery' || id === 'team-recovery-ok') {
      check(!a.recoveryReady);
      const key = recoveryId(field('principal'),a);
      if (id === 'team-recovery') {
        return dialog('Autoriser la récupération',
          '<p>Vérifiez ce principal en entier dans votre deuxième session Labbayk.</p><b>'+esc(key.toText())+'</b>'+
          hidden('principal',key.toText())+
          note('Cette identité pourra reprendre votre compte et couper vos accès actuels. L’agence ne pourra plus vous rattacher. Les codes que vous avez déjà émis seront annulés.','warn'),
          'team-recovery-ok','Confirmer mon moyen de secours');
      }
      close();
      await write('setRecovery',key);
      say('Votre moyen de secours a été enregistré.');
      return refresh();
    }
    const type = id.replace(/-ok$/,'');
    check(['team-invite','team-relink','team-confirm'].includes(type));
    const m = await agency(p,field('agency'),type);
    if (type === 'team-invite') {
      const role = field('role');
      check(Object.hasOwn(roles,role));
      close();
      return showCode(await write('inviteMember',m.agency,{[role]:null}), label(m)+' · '+roles[role]);
    }
    const who = field('account');
    check(/^[1-9][0-9]{0,4}$/.test(who) && BigInt(who) <= 20000n, 'Vérifiez le numéro de compte.');
    if (type === 'team-relink') {
      const target = (await eligible(m.agency)).get(who);
      check(target && BigInt(who) !== a.id);
      if (id === type) return dialog('Confirmer le rattachement',
        title(m)+hidden('account',who)+'<b>'+esc(target)+'</b>'+
        note('Ce code annulera tout ancien code de rattachement. Son utilisation coupera immédiatement tous les anciens appareils du membre. L’opération sera journalisée.','warn'),
        'team-relink-ok','Identité contrôlée, créer le code');
      close();
      return showCode(await write('issueRelink',m.agency,BigInt(who)),'Rattachement · '+label(m)+' · '+target);
    }
    const phone = field('phone').replace(/\s/g,'');
    check(/^(?:\+2360{5}\d{3}|\+2370{6}\d{3})$/.test(phone), 'Utilisez uniquement un numéro fictif d’essai.');
    check(BigInt(who) !== a.id, 'Vous ne pouvez pas confirmer votre propre numéro.');
    if (id === type) return dialog('Confirmer la demande',title(m)+
      hidden('account',who)+hidden('phone',phone)+
      '<p>Compte nº '+esc(who)+'</p><b>'+esc(phone)+'</b>'+
      note('Confirmez seulement si vous avez vérifié cette demande avec le titulaire du compte.','warn'),
      'team-confirm-ok','Confirmer le numéro');
    close();
    const changedNumber = await write('confirmPhone',m.agency,BigInt(who),phone);
    say(changedNumber ? 'Numéro confirmé.' : 'Ce numéro était déjà confirmé ou vérifié.');
  }

  return {menu,action,submit};
}
