'use strict';
// Essais qui DOIVENT echouer sur un code fautif (methode de la tranche 2). Chaque faute est introduite dans une copie du
// service Commerce, compilee a part, puis la suite indiquee est rejouee dessus : elle doit sortir en erreur ET les controles
// attendus doivent etre ceux qui tombent. Aucune copie fautive n'est conservee. node essais/commerce-lot1-fautif.cjs
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const racine=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(racine,'backend/Commerce/src/Commerce.mo'),'utf8');
const E1='commerce-lot1.cjs',E2='commerce-lot1-offres.cjs',E3='commerce-lot1-attente.cjs',E4='commerce-lot1-journal.cjs';
const FAUTES=[
 // ----- etape 1 : vendeurs, hotels -----
 [E1,'les moyens de paiement ouverts au commercial','asSeller(caller, seller, #manageTeam)','asSeller(caller, seller, #editOffer)',['C-24']],
 [E1,'le compte du prestataire non compare a celui de l appelant','if (acc != p) return ?#forbidden; ','',['C-39']],
 [E1,'la version d un hotel non reverifiee apres l attente','if (h.version != expected) return #err(#stale);   // relu apres l\'attente\n    if (input.city','if (input.city',['C-13']],
 [E1,'le rejeu sans comparaison du contenu','if (k.content == content) #same(k.id) else #conflict','#same(k.id)',['C-4']],
 [E1,'une decision du registre acceptee a l instant exact de son expiration','if (d.allowed) { if (d.validUntil > Time.now()) null','if (d.allowed) { if (d.validUntil >= Time.now()) null',['C-15f']],
 [E1,'un agrement Hajj pose sur une agence qui n existe pas','if (not exists) return #err(#notFound);','',['C-29b']],
 [E1,'des rubriques en double acceptees pour un prestataire','if (rubrics[rj] == rubrics[ri]) return #err(#invalid("rubrics"));','',['C-37']],
 [E1,'un prestataire sans agrement d hebergement qui prepare des hotels','if (not Array.any(x.rubrics, func(q : Rubric) : Bool { q == #lodging })) return #err(#forbidden) }; case _ {} };',' }; case _ {} };',['C-37b']],
 [E1,'le type d une photo cru sur parole','if (not looksLike(mime, data)) return #err(#invalid("mime"));','',['C-20b']],
 [E1,'le plafond de poids des photos non applique','if (photoBytesOf(h.seller) + data.size() > setting("photoBytes.perSeller") or photoBytes + data.size() > setting("photoBytes.total")) return #err(#limit);','',['C-44b','C-44c']],
 [E1,'un numero d hotel inconnu distingue de l hotel d un autre',"let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(if (anon(caller)) #unauthenticated else #forbidden);\n    switch (await* asSeller(caller, h.seller, #readOffers))","let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound);\n    switch (await* asSeller(caller, h.seller, #readOffers))",['C-9b']],
 // ----- etape 2 : offres et places -----
 [E2,'l hotel d un autre vendeur accepte dans une offre','if (x.seller != seller) return #err(#invalid("hotel"));','',['D-6']],
 [E2,'le detail par rubrique different du prix accepte','if (pr.breakdown.size() > 0 and sum != pr.priceXaf) return ?#invalid("breakdown");','',['D-7']],
 [E2,'une modification du descriptif qui remet les places a zero','if (c == l.cited) l else if (c)','if (c == l.cited) ({l with places = 0}) else if (c)',['D-18']],
 [E2,'un numero d option qui ressert','var next : Nat = switch old { case (?r) r.nextOption; case null 1 };','var next : Nat = 1;',['D-18']],
 [E2,'la version d une offre non reverifiee apres l attente','if (r.version != expected) return #err(#stale);   // relu apres l\'attente\n    if (r.status == #blocked)','if (r.status == #blocked)',['D-17']],
 [E2,'la version d une ligne de places non verifiee','else return #err(#notFound); if (l.version != expected) return #err(#stale);','else return #err(#notFound);',['D-10']],
 [E2,'une offre publiee modifiable sans rester publiable','if (n.status == #published) { switch (publishable(n)) { case (?e) return #err(e); case null {} } };','',['D-22','D-23']],
 [E2,'un hotel cite par une offre publiee desactivable','if (not active and cites(hotel, func(r : OfferRow) : Bool { r.status == #published })) return #err(#invalid("inUse"));','',['D-24']],
 // ----- publication -----
 [E2,'le Hajj publiable par une agence non agreee','case (#agency _) { if (r.kind == #hajj and not sellerRow(r.seller).hajjApproved) return ?#hajjNotApproved };','case (#agency _) {};',['D-28','D-38']],
 [E2,'le Hajj publiable sans paire d hotels','if (r.kind == #hajj and o.hotels.size() != 2) return ?#invalid("hotels");','',['D-29']],
 [E2,'un prestataire publiant hors de ses rubriques agreees','if (not Array.any(x.rubrics, func(q : Rubric) : Bool { q == r.rubric })) return ?#forbidden } };',' } };',['D-39']],
 [E2,'le blocage d une offre ouvert a tout appelant','if (not okText(reason, 500)) return #err(#invalid("reason"));\n    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };','if (not okText(reason, 500)) return #err(#invalid("reason"));',['D-32']],
 [E2,'un deblocage qui remet l offre au catalogue au lieu du brouillon','Map.add(offers, Nat.compare, offer, {r with status = #draft; blockedReason = null;','Map.add(offers, Nat.compare, offer, {r with status = #published; blockedReason = null;',['D-36']],
 [E2,'une offre bloquee encore modifiable par le vendeur','if (r.status == #blocked) return #err(#invalid("status"));   // bloquee','//',['D-34']],
 [E2,'un forfait Omra publiable sans detail par rubrique',' if (r.kind == #omra and r.rubric == #package and pr.breakdown.size() == 0) return ?#invalid("breakdown")','',['D-13b']],
 [E2,'un numero d offre inconnu distingue de l offre d un autre',"let ?r0 = Map.get(offers, Nat.compare, offer) else return #err(if (anon(caller)) #unauthenticated else #forbidden);\n    switch (await* asSeller(caller, r0.seller, #editOffer)) { case (?e) return #err(e); case null {} };\n    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound); if (r.version != expected) return #err(#stale);   // relu","let ?r0 = Map.get(offers, Nat.compare, offer) else return #err(#notFound);\n    switch (await* asSeller(caller, r0.seller, #editOffer)) { case (?e) return #err(e); case null {} };\n    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound); if (r.version != expected) return #err(#stale);   // relu",['D-13c']],
 // ----- catalogue public -----
 [E2,'une offre bloquee encore au catalogue','func visible(r : OfferRow) : ?Text {\n    if (r.status != #published) return null;','func visible(r : OfferRow) : ?Text {\n    if (r.status != #published and r.status != #blocked) return null;',['D-34']],
 [E2,'une offre Hajj encore au catalogue apres le retrait de l agrement','if (r.kind == #hajj and not sellerRow(r.seller).hajjApproved) return null; ?s.name','?s.name',['D-31']],
 [E2,'les offres d une agence suspendue encore au catalogue','if (s.state != #active) return null; if (r.kind == #hajj','if (r.kind == #hajj',['D-51']],
 [E2,'un hotel non cite lisible par tous','if (not hotelPublic(hotel)) return #err(#notFound); #ok(h) };','#ok(h) };',['D-25']],
 [E2,'les prix non masques quand le reglage est ferme','prices = if shown ?o.prices else null;','prices = ?o.prices;',['D-42']],
 [E2,'l acompte non masque quand le reglage est ferme','depositXaf = if shown r.depositXaf else null;','depositXaf = r.depositXaf;',['D-42']],
 [E2,'la visite fermee non appliquee','if (not s.browseOpen and not rec) return #err(#browseClosed);','',['D-44','D-45','D-46','D-48']],
 // Deux gardes se couvrent l'une l'autre (une cle sans compte n'est ni retenue, ni reconnue) : la faute retire les deux.
 [E2,'une cle sans compte retenue puis reconnue apres hello()',['k.until > Time.now() and (k.account != null or k.admin); case null false','if (account != null or admin) { if (Map.size(known)'],['k.until > Time.now(); case null false','if (true) { if (Map.size(known)'],['D-45']],
 [E2,'la limite de 60 secondes non appliquee','if (Time.now() - s.seenAt < FRESH_NS) ?s else null','?s',['D-60','D-62','D-64']],
 [E2,'une limite de 61 secondes au lieu de 60','FRESH_NS : Int = 60_000_000_000;','FRESH_NS : Int = 61_000_000_000;',['D-60']],
 [E2,'un echec de relecture qui garde l etat pour frais (date d arrivee au lieu de date d observation)','case (#err _) { registryFailures += 1; return } };','case (#err _) { registryFailures += 1; switch snap { case (?c) snap := ?{c with seenAt = Time.now()}; case null {} }; return } };',['D-64']],
 [E2,'le compteur d echecs de relecture jamais remis a zero','if (changed) snapGen += 1; registryFailures := 0;','if (changed) snapGen += 1;',['D-58']],
 // ----- contre-relecture de ChatGPT du 31 decembre, 19 h 12 -----
 [E1,'un prestataire sans la rubrique hebergement qui modifie, reactive et illustre encore ses hotels','Array.any(x.rubrics, func(q : Rubric) : Bool { q == #lodging }); case null false','true; case null false',['C-41c']],
 [E2,'les places d une offre bloquee encore reglables','if (r.status == #blocked) return #err(#invalid("status"));   // offre bloquee','// offre bloquee',['D-35b']],
 [E3,'le plafond des places non relu apres l attente du registre','if (places > setting("places.max")) return #err(#invalid("places"));   // le reglage a pu changer','// le reglage a pu changer',['F-15']],
 [E3,'la fiche privee comme avant la correction : droit lu d abord, etat de l agence ensuite, sans refus si elle est inactive',["let brief = await* briefOf(seller);   // 1. nom et etat de l'agence\n    switch (await* asSeller(caller, seller, #readOffers)) { case (?e) return #err(e); case null {} };   // 2. le droit, en dernier\n",'if (st != #active) return #err(if (st == #suspended) #suspended else #notOperational); '],["switch (await* asSeller(caller, seller, #readOffers)) { case (?e) return #err(e); case null {} };\n    let brief = await* briefOf(seller);\n",''],['F-1']],
 [E3,'la fiche privee rendue pour une agence vue inactive par la premiere lecture','if (st != #active) return #err(if (st == #suspended) #suspended else #notOperational); ','',['F-2']],
 [E3,'une reponse du registre arrivee dans le desordre acceptee','switch snap { case (?cur) { if (at <= cur.seenAt) return }; case null {} };','',['F-6']],
 // ----- existence du compte d'un prestataire (contre-relecture de ChatGPT, point 2 ; lecture accountsExist du registre) -----
 [E1,'un prestataire agree sur un numero de compte qui n existe pas','if (x.size() != 1 or not x[0]) return #err(#notFound)','if (false) return #err(#notFound)',['C-36b']],
 [E1,'l existence du compte revelee a un appelant qui n est pas le proprietaire',"    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };   // le droit, en dernier : un autre appelant n'apprend rien\n","    switch seen { case (#ok x) { if (x.size() != 1 or not x[0]) return #err(#notFound) }; case (#err _) {} };\n    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n",['C-36c']],
 [E1,'une ligne inactive posee d avance sans lecture d existence','let check = active or Map.get(providerRows, Nat.compare, account) == null;','let check = active;',['C-36b']],
 [E3,'le droit du proprietaire lu avant l attente de la lecture d existence, et non apres',["    let seen : RResult<[Bool]> = if (not check)","    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };   // le droit, en dernier : un autre appelant n'apprend rien\n"],["    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    let seen : RResult<[Bool]> = if (not check)",""],['F-11']],
 [E3,'la desactivation d une ligne en place soumise a la lecture d existence','let check = active or Map.get(providerRows, Nat.compare, account) == null;','let check = true;',['F-12']],
 // ----- contre-relecture de ChatGPT du 31 decembre, 20 h 43 : profil public et ecritures concurrentes -----
 [E2,'le profil public d une agence rendu sans relire sa publication courante','if (s.state != #active) return #err(#notFound);\n        if (not Map.any(offers, func(_ : Nat, r : OfferRow) : Bool { r.status == #published and r.seller == seller })) return #err(#notFound);\n','if (s.state != #active) return #err(#notFound);\n',['D-27c','D-27d']],
 [E2,'le profil public d une agence qui compte aussi ses offres retirees','if (s.state != #active) return #err(#notFound);\n        if (not Map.any(offers, func(_ : Nat, r : OfferRow) : Bool { r.status == #published and','if (s.state != #active) return #err(#notFound);\n        if (not Map.any(offers, func(_ : Nat, r : OfferRow) : Bool { (r.status == #published or r.status == #suspended) and',['D-27c']],
 [E3,'la version d une ligne de prestataire verifiee avant l attente du registre, et non apres',['    let check = active or Map.get(providerRows, Nat.compare, account) == null;',"let cur : Version = switch (Map.get(providerRows, Nat.compare, account)) { case (?p) p.version; case null 0 }; if (cur != expected) return #err(#stale);   // relu apres l'attente"],['    let cur0 : Version = switch (Map.get(providerRows, Nat.compare, account)) { case (?p) p.version; case null 0 }; if (cur0 != expected) return #err(#stale);\n    let check = active or Map.get(providerRows, Nat.compare, account) == null;','let cur : Version = expected;'],['F-13','F-14']],
 // ----- lecture d'existence en erreur pendant setProvider (point laisse « lu » le 31 decembre, prouve ensuite) -----
 [E3,'une erreur du registre a la lecture d existence prise pour une existence','case (#err e) return #err(mapErr(e)) };   // une reponse positive, sinon rien','case (#err _) {} };',['F-16']],
 [E3,'une erreur du registre a la lecture d existence rendue comme un compte absent','case (#err e) return #err(mapErr(e)) };   // une reponse positive, sinon rien','case (#err _) return #err(#notFound) };',['F-16']],
 [E3,'une panne du registre a la lecture d existence prise pour une existence','try { await reg.accountsExist([account]) } catch (_) { registryFailures += 1; return #err(#registry) }','try { await reg.accountsExist([account]) } catch (_) { #ok([true]) }',['F-17']],
 // ----- revue de securite du 31 decembre : filtre d'entree -----
 [E1,'un anonyme admis a l entree sur une ecriture','case _ not anon(caller) and arg.size() <= ARG_SMALL } };','case _ arg.size() <= ARG_SMALL } };',['C-11','C-53']],
 [E1,'la taille d une offre non plafonnee a l entree','case (#createOffer _ or #updateOffer _) not anon(caller) and arg.size() <= ARG_OFFER;','case (#createOffer _ or #updateOffer _) true;',['C-50']],
 [E1,'la taille d une photo non plafonnee a l entree','not anon(caller) and arg.size() <= setting("photo.maxBytes") + ARG_PHOTO_EXTRA;','not anon(caller);',['C-52']],
 // ----- revue croisee de ChatGPT du 31 decembre, 21 h 42 : journal (S2) et compteur de pannes -----
 [E3,'une panne du registre a la lecture d existence non comptee','try { await reg.accountsExist([account]) } catch (_) { registryFailures += 1; return #err(#registry) }','try { await reg.accountsExist([account]) } catch (_) { return #err(#registry) }',['F-17']],
 [E4,'le journal comme avant la correction : un seul quota, sans reserve pour les evenements sensibles','if (if sensitive sensitiveEvents >= MAX_SENSITIVE else ordinaryEvents >= MAX_EVENTS)','if (Map.size(journal) >= MAX_EVENTS)',['J-4']],
 [E4,'les evenements ordinaires qui entament la reserve','if (if sensitive sensitiveEvents >= MAX_SENSITIVE else ordinaryEvents >= MAX_EVENTS)','if (if sensitive sensitiveEvents >= MAX_SENSITIVE else Map.size(journal) >= MAX_EVENTS + MAX_SENSITIVE)',['J-2']],
 [E4,'le changement des moyens de paiement journalise comme un evenement ordinaire','if (not logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true)) return #err(#unavailable);','log(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1);',['J-3']],
 [E4,'le texte des moyens de paiement ecrit au journal','logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true)','logMust(caller, "seller.paymentInfo." # sellerKey(seller) # paymentInfo, r.version + 1, true)',['J-3']],
 [E4,'une omission du journal non comptee','{ unlogged += 1; return };','{ return };',['J-2']],
 [E4,'l auteur de la valeur en vigueur non garde avec la fiche','version = r.version + 1; paymentBy = ?caller; paymentAt = Time.now()};','version = r.version + 1};',['J-3','J-6b']],
 [E4,'le blocage d une offre journalise comme un evenement ordinaire','#ok(putSensitive({r with status = #blocked;','#ok(put({r with status = #blocked;',['J-4']],
 [E4,'les moyens de paiement modifies meme quand la trace est impossible (ancien comportement)','if (not logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true)) return #err(#unavailable);','ignore logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true);',['J-6','K-2']],
 [E4,'la trace des moyens de paiement ecrite APRES la modification','if (not logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true)) return #err(#unavailable);\n    let n = {r with paymentInfo; version = r.version + 1; paymentBy = ?caller; paymentAt = Time.now()}; Map.add(sellers, Text.compare, sellerKey(seller), n); changeSeq += 1;','let n = {r with paymentInfo; version = r.version + 1; paymentBy = ?caller; paymentAt = Time.now()}; Map.add(sellers, Text.compare, sellerKey(seller), n); changeSeq += 1;\n    if (not logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true)) return #err(#unavailable);',['J-6b']],
 [E4,'un refus faute de trace qui change pourtant la DATE de la valeur en vigueur','if (not logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true)) return #err(#unavailable);','if (not logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true)) { Map.add(sellers, Text.compare, sellerKey(seller), {r with paymentAt = Time.now()}); return #err(#unavailable) };',['J-6c','K-3b']],
 [E4,'un refus faute de trace qui consomme pourtant le plafond du jour','if (not logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true)) return #err(#unavailable);','if (not logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true)) { Map.add(payDays, Text.compare, sellerKey(seller), (day, used + 1)); return #err(#unavailable) };',['J-6c','K-3b']],
 [E4,'les moyens de paiement et l administration sur le meme budget','if (if payment paymentEvents >= MAX_PAYMENT else sensitiveEvents >= MAX_SENSITIVE) { unlogged += 1; return false };','if (if payment paymentEvents + sensitiveEvents >= MAX_SENSITIVE else sensitiveEvents >= MAX_SENSITIVE) { unlogged += 1; return false };',['J-5c']],
 [E4,'un refus faute de trace non compte pour l alerte','{ unlogged += 1; return false };','{ return false };',['J-5b']],
 [E4,'le plafond de changements par vendeur non applique','if (used >= setting("payment.changesPerDay")) return #err(#limit);','',['K-1']],
 [E4,'le plafond par vendeur jamais rouvert le lendemain','switch (Map.get(payDays, Text.compare, sellerKey(seller))) { case (?d) { if (d.0 == day) d.1 else 0 }; case null 0 };','switch (Map.get(payDays, Text.compare, sellerKey(seller))) { case (?d) d.1; case null 0 };',['K-2']],
 [E4,'un reglage change sans trace quand le journal est plein','if (not logMust(caller, "setting." # key, value, false)) return #err(#unavailable);','ignore logMust(caller, "setting." # key, value, false);',['J-5']],
 [E4,'un agrement Hajj accorde sans trace quand le journal est plein','if (approved and not logMust(caller, "hajj.approved", agency, false)) return #err(#unavailable);','if (approved) ignore logMust(caller, "hajj.approved", agency, false);',['J-5']],
 [E4,'un prestataire renomme sous couvert d une desactivation, sans trace','case (?p) not active and p.name == name and p.rubrics == rubrics; case null false };','case (?p) not active; case null false };',['J-5']],
 [E4,'une desactivation de prestataire empechee par le journal plein','if (not withdrawal and not logMust(caller, "provider.set", account, false)) return #err(#unavailable);','if (not logMust(caller, "provider.set", account, false)) return #err(#unavailable);',['J-7']],
 [E4,'un retrait d agrement Hajj empeche par le journal plein','if (approved and not logMust(caller, "hajj.approved", agency, false)) return #err(#unavailable);','if (not logMust(caller, "hajj.approved", agency, false)) return #err(#unavailable);',['J-7']],
 [E4,'une offre debloquee sans trace quand le journal est plein','if (not logMust(caller, "offer.unblocked", offer, false)) return #err(#unavailable);   // remettre une offre en circulation exige une trace','ignore logMust(caller, "offer.unblocked", offer, false);',['J-7c']],
 [E2,'le profil public d un prestataire sans offre publiee','if (not x.active) return #err(#notFound);\n        if (not Map.any(offers, func(_ : Nat, r : OfferRow) : Bool { r.status == #published and r.seller == seller })) return #err(#notFound);','if (not x.active) return #err(#notFound);',['D-39a','D-40d']],
];
// Chaque ouvrier compile une copie fautive puis rejoue aussitot sa suite, avec son propre serveur PocketIC et ses propres dossiers
// temporaires : plusieurs fautes avancent en meme temps (autant que de processeurs, 4 au plus). Aucun cas n'est retire ; les
// resultats sont affiches dans l'ordre des fautes. Mesure : la duree totale est donnee a la fin.
// Une suite peut aussi s'arreter sur une preparation impossible (code 2) : la faute est detectee si les controles attendus sont tombes avant.
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'commerce-lot1-fautif-'));let ko=0;
const compiler=n=>new Promise(res=>{const av=[].concat(FAUTES[n][2]),ap=[].concat(FAUTES[n][3]);let fautif=src;
 for(let i=0;i<av.length;i++){if(src.split(av[i]).length!==2)return res('texte a remplacer introuvable ou multiple');fautif=fautif.replace(av[i],ap[i])}
 const d=path.join(tmp,String(n+1));fs.mkdirSync(d);fs.writeFileSync(path.join(d,'Commerce.mo'),fautif);
 cp.execFile(process.execPath,[path.join(racine,'backend/build.cjs'),'Commerce',path.join(d,'Commerce.mo'),d],{encoding:'utf8'},(e,o,se)=>res(e?'la copie fautive ne compile pas\n'+se:null))});
// La bibliotheque PocketIC partage un serveur entre les processus qui ont le meme parent : chaque suite est donc lancee par un
// processus relais qui lui est propre, pour avoir son serveur a elle et ne pas arreter celui d'une autre.
const RELAIS="const r=require('node:child_process').spawnSync(process.execPath,process.argv.slice(1),{stdio:'inherit'});process.exit(r.status==null?3:r.status)";
// La suite du journal recompile elle-meme sa copie d'essai (capacites reduites) : elle lit la source fautive (--src) ; les autres lisent le module (--wasm).
const rejouer=n=>new Promise(res=>{const d=path.join(tmp,String(n+1));
 cp.execFile(process.execPath,['-e',RELAIS,path.join(__dirname,FAUTES[n][0]),'--wasm='+path.join(d,'Commerce.wasm'),'--src='+path.join(d,'Commerce.mo')],{encoding:'utf8',maxBuffer:1<<26},(e,o)=>res({status:e?(typeof e.code==='number'?e.code:-1):0,stdout:o||''}))});
(async()=>{
 const debut=Date.now(),erreurs=new Array(FAUTES.length),rendus=new Array(FAUTES.length);let suivant=0;
 const ouvrier=async()=>{while(suivant<FAUTES.length){const n=suivant++;erreurs[n]=await compiler(n);if(!erreurs[n])rendus[n]=await rejouer(n)}};
 await Promise.all(Array.from({length:Math.max(1,Math.min(4,os.cpus().length))},ouvrier));
 for(let n=0;n<FAUTES.length;n++){const [suite,nom,,,attendus]=FAUTES[n];const tete='faute '+(n+1)+' ('+suite.replace('.cjs','')+') — '+nom+' : ';
  if(erreurs[n]){ko++;console.log('FAIL '+tete+erreurs[n]);continue}
  const r=rendus[n];
  const tombes=(r.stdout.match(/^FAIL (\S+)/gm)||[]).map(x=>x.slice(5));
  const bon=(r.status===1||r.status===2)&&attendus.every(a=>tombes.includes(a));if(!bon)ko++;
  console.log((bon?'PASS ':'FAIL ')+tete+'code de sortie '+r.status+', controles tombes '+(tombes.join(', ')||'aucun')+' (attendus au moins '+attendus.join(', ')+')')}
 fs.rmSync(tmp,{recursive:true,force:true});
 console.log('Duree : '+Math.round((Date.now()-debut)/1000)+' s.');
 console.log(ko?ko+' faute(s) non detectee(s)':'Les '+FAUTES.length+' fautes introduites sont toutes detectees.');process.exitCode=ko?1:0;
})();
