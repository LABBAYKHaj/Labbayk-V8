'use strict';
// Essais qui DOIVENT echouer sur un code fautif (methode de la tranche 2). Chaque faute est introduite dans une copie du
// service Commerce, compilee a part, puis la suite indiquee est rejouee dessus : elle doit sortir en erreur ET les controles
// attendus doivent etre ceux qui tombent. Aucune copie fautive n'est conservee. node essais/commerce-lot2-fautif.cjs
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const racine=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(racine,'backend/Commerce/src/Commerce.mo'),'utf8');
const E='commerce-lot2.cjs';
const FAUTES=[
 [E,'« Vendu » sans verification des places','let n = r.travelers.size(); if (not enough(o, hs, n)) return #err(#full);','let n = r.travelers.size();',['L-22']],
 [E,'« Vendu » qui ne retire les places que du premier hotel','if (hs.size() > 0) { ignore put(shift(o, hs, n, false), caller, "offer.placesSold") };','if (hs.size() > 0) { ignore put(shift(o, [hs[0]], n, false), caller, "offer.placesSold") };',['L-18']],
 [E,'« Vendu » ouvert au role qui lit seulement les demandes','switch (await* asSeller(caller, r0.seller, #decideRequest))','switch (await* asSeller(caller, r0.seller, #readRequests))',['L-15']],
 [E,'« Vendu » sans reverifier la version apres l attente','if (r.version != expected) return #err(#stale); if (r.status != #reserved) return #err(#invalid("status"));\n    if (paidXaf > r.snapshot.totalXaf)','if (r.status != #reserved) return #err(#invalid("status"));\n    if (paidXaf > r.snapshot.totalXaf)',['L-16']],
 [E,'« Vendu » accepte sur une offre retiree','if (o.status != #published or publishable(o) != null) return #err(#invalid("offer"));','',['L-32']],
 [E,'une vente annulee qui ne rend pas ses places','if (r.status == #sold) { switch (Map.get(offers, Nat.compare, r.offer))','if (false) { switch (Map.get(offers, Nat.compare, r.offer))',['L-26']],
 [E,'une simple demande annulee qui rend des places','if (r.status == #sold) { switch (Map.get(offers, Nat.compare, r.offer))','if (true) { switch (Map.get(offers, Nat.compare, r.offer))',['L-29']],
 [E,'une seconde annulation acceptee','if (r.version != expected) return #err(#stale); if (r.status == #cancelled) return #err(#invalid("status"));\n    if (r.status == #sold)','if (r.version != expected) return #err(#stale);\n    if (r.status == #sold)',['L-28']],
 [E,'une annulation ouverte a tout inscrit','if (not asOwner) { switch (await* asSeller(caller, r0.seller, #cancelRequest)) { case (?e) return #err(e); case null {} } };','',['L-25']],
 [E,'la reservation d un autre pelerin lisible','if (r.account != acc) return #err(#notFound); #ok(r) };','#ok(r) };',['L-9']],
 [E,'la preuve de paiement lisible par tout inscrit','if (isAdmin) { log(caller, "proof.readByAdmin", reservation) } else { switch (await* asSeller(caller, r0.seller, #readRequests)) { case (?e) return #err(e); case null {} } } };','if (isAdmin) { log(caller, "proof.readByAdmin", reservation) } };',['L-14']],
 [E,'une reservation acceptee sur une option complete','if (not enough(o, opt.hotels, n)) return #err(#full);','',['L-7']],
 [E,'le plafond de demandes ouvertes non applique','>= setting("reservations.openPerAccount")) return #err(#limit);','>= 1_000_000) return #err(#limit);',['L-34']],
 [E,'le rejeu d une reservation sans comparaison du contenu','return if (k.content == content) #ok(k.id) else #err(#conflict)','return #ok(k.id)',['L-4']],
 [E,'le prix relu dans l offre au lieu d etre fige','unitPriceXaf = price.priceXaf; totalXaf = price.priceXaf * n;','unitPriceXaf = 0; totalXaf = price.priceXaf * n;',['L-2']],
 [E,'la reclamation ouverte a un chef d agence','public shared ({caller}) func adminReservation(code : Text) : async Result<Reservation> {\n    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };','public shared ({caller}) func adminReservation(code : Text) : async Result<Reservation> {\n    if (anon(caller)) return #err(#unauthenticated);',['L-39']],
 [E,'un type de photo de preuve cru sur parole','if (data.size() == 0 or data.size() > setting("photo.maxBytes")) return #err(#invalid("size")); if (looksLike(mime, data) == false) return #err(#invalid("mime"));\n    let r = switch (await* mine(caller, reservation))','if (data.size() == 0 or data.size() > setting("photo.maxBytes")) return #err(#invalid("size"));\n    let r = switch (await* mine(caller, reservation))',['L-12']],
];
// Les copies fautives sont compilees en parallele ; les suites sont rejouees l'une apres l'autre (un seul serveur PocketIC a la fois).
// Une suite peut aussi s'arreter sur une preparation impossible (code 2) : la faute est detectee si les controles attendus sont tombes avant.
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'commerce-lot2-fautif-'));let ko=0;
const compiler=n=>new Promise(res=>{const av=[].concat(FAUTES[n][2]),ap=[].concat(FAUTES[n][3]);let fautif=src;
 for(let i=0;i<av.length;i++){if(src.split(av[i]).length!==2)return res('texte a remplacer introuvable ou multiple');fautif=fautif.replace(av[i],ap[i])}
 const d=path.join(tmp,String(n+1));fs.mkdirSync(d);fs.writeFileSync(path.join(d,'Commerce.mo'),fautif);
 cp.execFile(process.execPath,[path.join(racine,'backend/build.cjs'),'Commerce',path.join(d,'Commerce.mo'),d],{encoding:'utf8'},(e,o,se)=>res(e?'la copie fautive ne compile pas\n'+se:null))});
(async()=>{
 const erreurs=new Array(FAUTES.length);let suivant=0;
 const ouvrier=async()=>{while(suivant<FAUTES.length){const n=suivant++;erreurs[n]=await compiler(n)}};
 await Promise.all(Array.from({length:Math.max(1,Math.min(4,os.cpus().length))},ouvrier));
 for(let n=0;n<FAUTES.length;n++){const [suite,nom,,,attendus]=FAUTES[n];const tete='faute '+(n+1)+' ('+suite.replace('.cjs','')+') — '+nom+' : ';
  if(erreurs[n]){ko++;console.log('FAIL '+tete+erreurs[n]);continue}
  const r=cp.spawnSync(process.execPath,[path.join(__dirname,suite),'--wasm='+path.join(tmp,String(n+1),'Commerce.wasm')],{encoding:'utf8',maxBuffer:1<<26});
  const tombes=(r.stdout.match(/^FAIL (\S+)/gm)||[]).map(x=>x.slice(5));
  const bon=(r.status===1||r.status===2)&&attendus.every(a=>tombes.includes(a));if(!bon)ko++;
  console.log((bon?'PASS ':'FAIL ')+tete+'code de sortie '+r.status+', controles tombes '+(tombes.join(', ')||'aucun')+' (attendus au moins '+attendus.join(', ')+')')}
 fs.rmSync(tmp,{recursive:true,force:true});
 console.log(ko?ko+' faute(s) non detectee(s)':'Les '+FAUTES.length+' fautes introduites sont toutes detectees.');process.exitCode=ko?1:0;
})();
