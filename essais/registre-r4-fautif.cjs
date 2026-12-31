'use strict';
// Essais qui DOIVENT echouer sur un code fautif (methode de la tranche 2). Chaque faute est introduite dans une copie du
// registre, compilee a part, puis `essais/registre-r4.cjs` est rejoue dessus : il doit sortir en erreur ET les controles
// attendus doivent etre ceux qui tombent. Aucune copie fautive n'est conservee. node essais/registre-r4-fautif.cjs
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const racine=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(racine,'backend/Entreprise/src/Entreprise.mo'),'utf8');
const FAUTES=[
 ['les lectures des services ouvertes a tout appelant identifie',
  'if (caller != admin and not hasP(services, caller)) return ?#forbidden; if (restoring) return ?#unavailable; null };','if (restoring) return ?#unavailable; null };',['R4-4','R4-9','R4-12','R4-13']],
 ['les lectures des services servies pendant une reprise',
  'if (caller != admin and not hasP(services, caller)) return ?#forbidden; if (restoring) return ?#unavailable; null };','if (caller != admin and not hasP(services, caller)) return ?#forbidden; null };',['R4-16']],
 ['une cle de recuperation prise pour une cle d appareil',
  '#ok(switch (acct(who)) { case (?a) ?a.id; case null null }) };','#ok(switch (acct(who)) { case (?a) ?a.id; case null { switch (recOf(who)) { case (?a) ?a.id; case null null } } }) };',['R4-3']],
 ['un administrateur seulement propose deja reconnu',
  '#ok(not anon(who) and who == admin) };','#ok(not anon(who) and (who == admin or pendingAdmin == ?who)) };',['R4-8']],
 ['l etat d une agence lu sans tenir compte de la suspension',
  '?{id = x.id; name = x.name; state = stateOf(x); seq = x.seq}','?{id = x.id; name = x.name; state = if (x.closed) #closed else if (x.activated) #active else #pending; seq = x.seq}',['R4-10']],
 ['un compte inexistant declare existant',
  'func(i : AccountId) : Bool { account(i) != null })) };','func(i : AccountId) : Bool { true })) };',['R4-18']],
 ['la lecture d existence sans plafond','if (ids.size() > 200) return #err(#limit);\n    #ok(Array.map<AccountId, Bool>','#ok(Array.map<AccountId, Bool>',['R4-19']],
 ['la lecture groupee sans plafond','if (ids.size() > 200) return #err(#limit);\n    #ok({changeSeq;','#ok({changeSeq;',['R4-11']],
 ['la visite libre fermee non appliquee par le registre',
  'func mayBrowse(p : Principal) : Bool { setting("public.browse") == 1 or p == admin or hasP(services, p) or acct(p) != null };','func mayBrowse(p : Principal) : Bool { true };',['VL-5','VL-6','VL-7','VL-7c','VL-5b']],
 ['la visite libre fermee ouverte a une cle de recuperation',
  'or p == admin or hasP(services, p) or acct(p) != null };','or p == admin or hasP(services, p) or linked(p) };',['VL-7c']],
 ['la sequence du registre laissee dans une reponse refusee',
  'return {total = 0; items = []; changeSeq = 0};','return {total = 0; items = []; changeSeq};',['VL-5b']],   // R4-17 ne tombe pas : une instance en reprise est vierge, sa sequence vaut deja 0
];
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'registre-r4-fautif-'));let ko=0,n=0;
for(const [nom,avant,apres,attendus] of FAUTES){n++;
 if(src.split(avant).length!==2){console.log('FAIL faute '+n+' : texte a remplacer introuvable ou multiple — '+nom);ko++;continue}
 const d=path.join(tmp,String(n));fs.mkdirSync(d);fs.writeFileSync(path.join(d,'Entreprise.mo'),src.replace(avant,apres));
 const c=cp.spawnSync(process.execPath,[path.join(racine,'backend/build.cjs'),'Entreprise',path.join(d,'Entreprise.mo'),d],{encoding:'utf8'});
 if(c.status!==0){console.log('FAIL faute '+n+' : la copie fautive ne compile pas — '+nom+'\n'+c.stderr);ko++;continue}
 const r=cp.spawnSync(process.execPath,[path.join(__dirname,'registre-r4.cjs'),'--wasm='+path.join(d,'Entreprise.wasm')],{encoding:'utf8'});
 const tombes=(r.stdout.match(/^FAIL (\S+)/gm)||[]).map(x=>x.slice(5));
 const bon=r.status===1&&attendus.every(a=>tombes.includes(a));if(!bon)ko++;
 console.log((bon?'PASS ':'FAIL ')+'faute '+n+' — '+nom+' : code de sortie '+r.status+', controles tombes '+(tombes.join(', ')||'aucun')+' (attendus au moins '+attendus.join(', ')+')')}
fs.rmSync(tmp,{recursive:true,force:true});
console.log(ko?ko+' faute(s) non detectee(s)':'Les '+FAUTES.length+' fautes introduites sont toutes detectees.');process.exitCode=ko?1:0;
