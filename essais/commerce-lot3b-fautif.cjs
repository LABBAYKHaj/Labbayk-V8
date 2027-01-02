'use strict';
// LOT 3b : essais qui DOIVENT echouer sur un code fautif (methode de la tranche 2). Chaque faute est introduite dans une copie du service
// Commerce, compilee a part, puis la suite indiquee (avis et moderation, dossiers et agrement, journal plein, ou attentes du registre) est rejouee dessus : elle doit sortir en erreur
// ET les controles attendus doivent etre ceux qui tombent. Aucune copie fautive n'est conservee. node essais/commerce-lot3b-fautif.cjs [--part=i/N]
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const racine=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(racine,'backend/Commerce/src/Commerce.mo'),'utf8');
const FAUTES=[
 ["commerce-lot3b.cjs", "un avis sur une demande jamais vendue", "        if (r.soldAt == null) return ({review = null; post = ?#notSold; until = null}, null);   // jamais vendue\n", "", ["V-1", "V-2"]],
 ["commerce-lot3b.cjs", "un avis depose ou lu sur la reservation d un autre", "let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound); if (r.account == acc) #ok(r) else #err(#notFound) };\n  func myReviewView", "let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound); #ok(r) };\n  func myReviewView", ["V-1", "V-2"]],
 ["commerce-lot3b.cjs", "une note hors de 1 a 5 acceptee", "    if (input.rating < 1 or input.rating > 5) return #err(#invalid(\"rating\"));\n", "", ["V-3"]],
 ["commerce-lot3b.cjs", "un commentaire plus long que le reglage accepte", "    if (input.comment.size() > setting(\"review.commentMax\")) return #err(#invalid(\"comment\"));\n", "", ["V-3"]],
 ["commerce-lot3b.cjs", "un prenom d affichage vide ou trop long accepte", "    if (not okText(input.displayName, 40)) return #err(#invalid(\"displayName\"));\n", "", ["V-3"]],
 ["commerce-lot3b.cjs", "un premier depot sans la version attendue 0", "        if (expected != 0) return #err(#stale);\n        let id = nextReview", "        let id = nextReview", ["V-4"]],
 ["commerce-lot3b.cjs", "un second « premier depot » non signale comme conflit", "        if (expected == 0) return #err(#conflict);           // premier depot alors qu'un avis existe\n", "", ["V-4"]],
 ["commerce-lot3b.cjs", "une modification sans controle de version", "        if (w.version != expected) return #err(#stale);\n        // Repetition identique", "        // Repetition identique", ["V-6"]],
 ["commerce-lot3b.cjs", "un avis modifiable apres son delai", "        if (st.post != null) return #err(#tooLate);\n", "", ["V-31"]],
 ["commerce-lot3b.cjs", "un premier avis sans limite apres l annulation d une vente", "post = if (now > until) ?#tooLate else null; until = ?until}, null) };", "post = null; until = ?until}, null) };", ["V-30"]],
 ["commerce-lot3b.cjs", "le delai de modification compte depuis la derniere modification", "let until = w.at + daysNs(\"review.editDays\");", "let until = (switch (w.editedAt) { case (?t) t; case null w.at }) + daysNs(\"review.editDays\");", ["V-31"]],
 ["commerce-lot3b.cjs", "les avis d une agence lus sans droit", "switch (await* asSeller(caller, seller, #readRequests)) { case (?e) return #err(e); case null {} };\n    let all = reviewsWhere(", "if (anon(caller)) return #err(#unauthenticated);\n    let all = reviewsWhere(", ["V-7"]],
 ["commerce-lot3b.cjs", "repondre a un avis ouvert a tout role qui lit les demandes", "switch (await* asSeller(caller, w0.seller, #decideRequest))", "switch (await* asSeller(caller, w0.seller, #readRequests))", ["V-8"]],
 ["commerce-lot3b.cjs", "une seconde reponse de l agence acceptee", "if (w.version != expected) return #err(#stale); if (w.reply != null) return #err(#conflict);", "if (w.version != expected) return #err(#stale);", ["V-9"]],
 ["commerce-lot3b.cjs", "une reponse sans controle de version", "if (w.version != expected) return #err(#stale); if (w.reply != null) return #err(#conflict);", "if (w.reply != null) return #err(#conflict);", ["V-8"]],
 ["commerce-lot3b.cjs", "le meme inscrit signale deux fois le meme avis", " if (Map.get(reportMarks, Text.compare, mark) != null) return #err(#conflict);", "", ["V-15"]],
 ["commerce-lot3b.cjs", "des signalements sans limite par jour", "    if (today >= setting(\"reports.perDay\")) return #err(#limit);\n", "", ["V-16"]],
 ["commerce-lot3b.cjs", "un avis masque encore signalable", "    if (w.hidden) return #err(#notFound); ", "    ", ["V-19"]],
 ["commerce-lot3b.cjs", "un signalement qui perime la version de l avis", "{w with reports = w.reports + 1; lastReason", "{w with version = w.version + 1; reports = w.reports + 1; lastReason", ["V-15"]],
 ["commerce-lot3b.cjs", "les listes de moderation lues par une agence", "switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    let all = reviewsWhere(func(w : ReviewRow) : Bool { if hidden", "if (anon(caller)) return #err(#unauthenticated);\n    let all = reviewsWhere(func(w : ReviewRow) : Bool { if hidden", ["V-9"]],
 ["commerce-lot3b.cjs", "le contenu d un avis masque jamais signale rendu au proprietaire", "let bare = w.hidden and w.reports == 0;", "let bare = false;", ["V-21"]],
 ["commerce-lot3b.cjs", "la liste des avis signales contient des avis jamais signales", "(not w.hidden and w.reports > 0)", "(not w.hidden)", ["V-17"]],
 ["commerce-lot3b.cjs", "masquer un avis ouvert a une agence", "switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    let ?w = Map.get(reviewRows, Nat.compare, review) else return #err(#notFound);\n    if (w.version != expected and not (hidden and expected == 0)) return #err(#stale); if (w.hidden == hidden)", "if (anon(caller)) return #err(#unauthenticated);\n    let ?w = Map.get(reviewRows, Nat.compare, review) else return #err(#notFound);\n    if (w.version != expected and not (hidden and expected == 0)) return #err(#stale); if (w.hidden == hidden)", ["V-9"]],
 ["commerce-lot3b.cjs", "masquer ou retablir sans motif", "    if (not okText(reason, 300)) return #err(#invalid(\"reason\"));\n    switch (await* asAdmin(caller))", "    switch (await* asAdmin(caller))", ["V-18"]],
 ["commerce-lot3b.cjs", "masquer sans controle de version", "if (w.version != expected and not (hidden and expected == 0)) return #err(#stale); if (w.hidden == hidden) return #err(#conflict);", "if (w.hidden == hidden) return #err(#conflict);", ["V-18"]],
 ["commerce-lot3b.cjs", "un avis masque encore dans la liste publique", "Bool { not w.hidden and sellerShown(w.seller)\n", "Bool { sellerShown(w.seller)\n", ["V-19"]],
 ["commerce-lot3b.cjs", "un avis masque encore compte dans la moyenne", "if (not w.hidden and pred(w)) { count += 1;", "if (pred(w)) { count += 1;", ["V-19"]],
 ["commerce-lot3b.cjs", "une note affichee sous le seuil regle", "if (count == 0 or count < setting(\"review.ratingMin\")) null else", "if (count == 0) null else", ["V-11"]],
 ["commerce-lot3b.cjs", "les avis lus par un visiteur quand la visite libre est fermee", "    switch (gate(caller)) { case (#err e) return #err(e); case (#ok _) {} };\n    let all = reviewsWhere(", "    let all = reviewsWhere(", ["V-24"]],
 ["commerce-lot3b.cjs", "les avis d une agence suspendue encore publics", "Bool { not w.hidden and sellerShown(w.seller)\n", "Bool { not w.hidden\n", ["V-25"]],
 ["commerce-lot3b.cjs", "la note d une agence suspendue encore publique", "    if (not sellerShown(seller)) return #ok(null);\n", "", ["V-25"]],
 ["commerce-lot3b.cjs", "un retablissement qui laisse l avis masque", "else ({w with hidden = false; version = w.version + 1});", "else ({w with version = w.version + 1});", ["V-22"]],
 ["commerce-lot3b-dossiers.cjs", "la reservation d un autre lue par les methodes du pelerin", "let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound); if (r.account == acc) #ok(r) else #err(#notFound) };\n  func myReviewView", "let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound); #ok(r) };\n  func myReviewView", ["R-1", "R-7", "K-3"]],
 ["commerce-lot3b-dossiers.cjs", "une reclamation close par une agence", "switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    // Pas de reclamation ouverte", "if (anon(caller)) return #err(#unauthenticated);\n    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    // Pas de reclamation ouverte", ["R-2"]],
 ["commerce-lot3b-dossiers.cjs", "une cloture sans controle de version", "    if (r.version != expected) return #err(#stale);\n    // La cloture exige sa trace", "    // La cloture exige sa trace", ["R-4"]],
 ["commerce-lot3b-dossiers.cjs", "une cloture sans conclusion", "    if (not okText(conclusion, 1000)) return #err(#invalid(\"conclusion\"));\n    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    let ?r = Map.get", "    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    let ?r = Map.get", ["R-2"]],
 ["commerce-lot3b-dossiers.cjs", "la lecture du proprietaire continue apres la cloture", "let n : Reservation = {r with claim = null; version = r.version + 1; updatedAt = now};", "let n : Reservation = {r with version = r.version + 1; updatedAt = now};", ["R-5"]],
 ["commerce-lot3b-dossiers.cjs", "les dossiers clos d une agence lus sans droit", "switch (await* asSeller(caller, seller, #readRequests)) { case (?e) return #err(e); case null {} };\n    let all = closedWhere(", "if (anon(caller)) return #err(#unauthenticated);\n    let all = closedWhere(", ["R-7"]],
 ["commerce-lot3b-dossiers.cjs", "la liste des dossiers clos du proprietaire lue par une agence", "switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    let all = closedWhere(", "if (anon(caller)) return #err(#unauthenticated);\n    let all = closedWhere(", ["R-7"]],
 ["commerce-lot3b-dossiers.cjs", "les versements lus par le proprietaire sans reclamation ouverte", "    if (r.claim == null) return #err(#noClaim);\n    if (not ensureAtSale", "    if (not ensureAtSale", ["R-2", "K-6"]],
 ["commerce-lot3b-dossiers.cjs", "les versements sous reclamation lus par une agence", "switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    if (r.claim == null) return #err(#noClaim);", "if (anon(caller)) return #err(#unauthenticated);\n    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    if (r.claim == null) return #err(#noClaim);", ["R-2"]],
 ["commerce-lot3b-dossiers.cjs", "une nouvelle reclamation acceptee apres le delai", "    if (claimRightOf(r).open != null) return #err(#forbidden);", "    if (false) return #err(#forbidden);", ["R-11"]],
 ["commerce-lot3b-dossiers.cjs", "le droit de reclamer ne dit jamais « trop tard »", "{open = if (Time.now() > until) ?#tooLate else null; until = ?until}", "{open = null; until = ?until}", ["R-11"]],
 ["commerce-lot3b-dossiers.cjs", "le droit de reclamer cache une reclamation deja ouverte", "    if (r.claim != null) return {open = ?#alreadyOpen; until = null};\n", "", ["R-3"]],
 ["commerce-lot3b-dossiers.cjs", "un dossier du vendeur ouvert par un Commercial", "switch (await* asChief(caller, r0.seller))", "switch (await* asSeller(caller, r0.seller, #readRequests))", ["K-1"]],
 ["commerce-lot3b-dossiers.cjs", "le rejeu d une ouverture de dossier non reconnu", "    switch (replay(r.seller, \"sellerCase\", key, content)) { case (#same id) return #ok(id); case (#conflict) return #err(#conflict); case (#fresh) {} };\n", "", ["K-2"]],
 ["commerce-lot3b-dossiers.cjs", "des dossiers du vendeur sans limite", "    if (open >= setting(\"sellerCases.openPerSeller\")) return #err(#limit);\n", "", ["K-9"]],
 ["commerce-lot3b-dossiers.cjs", "le pelerin averti des dossiers d une autre reservation", "if (x.reservation == r.id) ?{at = x.at} else null", "?{at = x.at}", ["K-3"]],
 ["commerce-lot3b-dossiers.cjs", "la vue du pelerin change a la cloture du dossier vendeur", "if (x.reservation == r.id) ?{at = x.at} else null", "if (x.reservation == r.id) ?{at = switch (x.closedAt) { case (?t) t; case null x.at }} else null", ["K-8"]],
 ["commerce-lot3b-dossiers.cjs", "les dossiers du vendeur relus par un Commercial", "switch (await* asChief(caller, seller)) { case (?e) return #err(e); case null {} };\n    let all = casesWhere(", "switch (await* asSeller(caller, seller, #readRequests)) { case (?e) return #err(e); case null {} };\n    let all = casesWhere(", ["K-4"]],
 ["commerce-lot3b-dossiers.cjs", "les dossiers des vendeurs lus par une agence dans la liste du proprietaire", "switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    let all = casesWhere(", "if (anon(caller)) return #err(#unauthenticated);\n    let all = casesWhere(", ["K-5"]],
 ["commerce-lot3b-dossiers.cjs", "un dossier du vendeur clos par une agence", "switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    let ?x = Map.get(caseRows, Nat.compare, id) else return #err(#notFound);", "if (anon(caller)) return #err(#unauthenticated);\n    let ?x = Map.get(caseRows, Nat.compare, id) else return #err(#notFound);", ["K-7"]],
 ["commerce-lot3b-dossiers.cjs", "un dossier du vendeur clos deux fois", "if (x.closedAt != null) return #err(#closed); ", "", ["K-7"]],
 ["commerce-lot3b-dossiers.cjs", "un dossier du vendeur clos sans controle de version", "if (x.closedAt != null) return #err(#closed); if (x.version != expected) return #err(#stale);", "if (x.closedAt != null) return #err(#closed);", ["K-7"]],
 ["commerce-lot3b-dossiers.cjs", "l ancienne voie d octroi encore ouverte", "    if (approved) return #err(#invalid(\"approval\"));\n", "", ["H-1"]],
 ["commerce-lot3b-dossiers.cjs", "un pays d agrement non controle", "    if (not countryOk(input.country)) return #err(#invalid(\"country\"));\n", "", ["H-2"]],
 ["commerce-lot3b-dossiers.cjs", "une saison d agrement non controlee", "    if (input.season < 1400 or input.season > 1600) return #err(#invalid(\"season\"));\n", "", ["H-2"]],
 ["commerce-lot3b-dossiers.cjs", "un agrement deja echu enregistre", ["if (not validDay(input.validUntil) or hajjPast(input.validUntil)) return #err(#invalid(\"validUntil\"));", "    if (hajjPast(input.validUntil)) return #err(#invalid(\"validUntil\"));   // relu apres l'attente : le jour a pu changer\n"], ["if (not validDay(input.validUntil)) return #err(#invalid(\"validUntil\"));", ""], ["H-2"]],
 ["commerce-lot3b-dossiers.cjs", "un agrement enregistre par une agence", "return #err(#registry) };\n      switch ra { case (#ok true) {}; case (#ok false) return #err(#forbidden);", "return #err(#registry) };\n      switch ra { case (#ok true) {}; case (#ok false) {};", ["H-3"]],
 ["commerce-lot3b-dossiers.cjs", "un agrement pose sur une agence qui n existe pas", "    if (not found) return #err(#notFound);   // jamais d'agrement pose d'avance sur un numero d'agence qui n'existe pas\n    let s = #agency agency; let r = sellerRow(s); if (r.hajjVersion != expected) return #err(#stale);\n    if (hajjPast", "    let s = #agency agency; let r = sellerRow(s); if (r.hajjVersion != expected) return #err(#stale);\n    if (hajjPast", ["H-3"]],
 ["commerce-lot3b-dossiers.cjs", "un agrement enregistre sans controle de version", "if (r.hajjVersion != expected) return #err(#stale);\n    if (hajjPast", "\n    if (hajjPast", ["H-3"]],
 ["commerce-lot3b-dossiers.cjs", "un agrement echu vaut encore agrement", "case (?h) not hajjPast(h.validUntil); case null false } };", "case (?h) true; case null false } };", ["H-11", "H-12"]],
 ["commerce-lot3b-dossiers.cjs", "« Vendu » accepte, ou mal refuse, sur une offre Hajj sans agrement en cours", "    if ((o.kind == #hajj or r.snapshot.kind == #hajj) and not hajjOk(o.seller)) return #err(#hajjNotApproved);\n", "", ["H-7"]],
 ["commerce-lot3b-dossiers.cjs", "l agrement d une agence lu par une autre", "case _ { switch (await* asSeller(caller, #agency agency, #readOffers)) { case (?e) return #err(e); case null {} } } };", "case _ {} };", ["H-4"]],
 ["commerce-lot3b-dossiers.cjs", "un agrement echu encore affiche au public", "if (not sellerShown(#agency agency) or not hajjOk(#agency agency)) return #ok(null);", "if (not sellerShown(#agency agency)) return #ok(null);", ["H-11"]],
 ["commerce-lot3b-dossiers.cjs", "le profil dit « agreee » sur le seul indicateur", "hajjApproved = hajjOk(seller); rubrics; active = true}; paymentInfo", "hajjApproved = r.hajjApproved; rubrics; active = true}; paymentInfo", ["H-11"]],
 ["commerce-lot3b-dossiers.cjs", "une offre Hajj au catalogue apres l echeance de l agrement", "if (r.kind == #hajj and not hajjOk(r.seller)) return null; ?s.name", "if (r.kind == #hajj and not sellerRow(r.seller).hajjApproved) return null; ?s.name", ["H-11"]],
 ["commerce-lot3b-dossiers.cjs", "les compteurs du proprietaire lus par une agence", "switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    var hiddenReviews = 0;", "if (anon(caller)) return #err(#unauthenticated);\n    var hiddenReviews = 0;", ["Z-1"]],
 ["commerce-lot3b-dossiers.cjs", "une demande Hajj vendue apres changement du genre de l offre", "if ((o.kind == #hajj or r.snapshot.kind == #hajj) and not hajjOk(o.seller))", "if (o.kind == #hajj and not hajjOk(o.seller))", ["H-7b"]],
 ["commerce-lot3b-journal.cjs", "une omission de trace du lot 3b non comptee pour l alerte", "if (careOrd >= MAX_CARE_ORD) { careUnlogged += 1; unlogged += 1; return };", "if (careOrd >= MAX_CARE_ORD) { return };", ["Y-1"]],
 ["commerce-lot3b-journal.cjs", "un avis empeche par le journal plein", "Map.add(reviewOfRes, Nat.compare, r.id, id); careSeq += 1; clog(caller, \"review.posted\", id); #ok(1) };", "if (careOrd >= MAX_CARE_ORD) return #err(#unavailable); Map.add(reviewOfRes, Nat.compare, r.id, id); careSeq += 1; clog(caller, \"review.posted\", id); #ok(1) };", ["Y-1"]],
 ["commerce-lot3b-journal.cjs", "masquer un avis empeche par le journal plein", "if (hidden) { logSensitive(caller, \"review.hidden\", review) } else {", "if (hidden) { if (not logMust(caller, \"review.hidden\", review, false)) return #err(#unavailable) } else {", ["Y-4"]],
 ["commerce-lot3b-journal.cjs", "retablir un avis sans trace quand le journal est plein", "else { if (not logMust(caller, \"review.restored\", review, false)) return #err(#unavailable) };", "else { ignore logMust(caller, \"review.restored\", review, false) };", ["Y-5"]],
 ["commerce-lot3b-journal.cjs", "clore une reclamation sans trace quand le journal est plein", "if (not logMust(caller, \"claim.closed\", reservation, false)) return #err(#unavailable);", "ignore logMust(caller, \"claim.closed\", reservation, false);", ["Y-6"]],
 ["commerce-lot3b-journal.cjs", "clore un dossier vendeur sans trace quand le journal est plein", "if (not logMust(caller, \"sellerCase.closed\", id, false)) return #err(#unavailable);", "ignore logMust(caller, \"sellerCase.closed\", id, false);", ["Y-7"]],
 ["commerce-lot3b-journal.cjs", "enregistrer un agrement sans trace quand le journal est plein", "if (not logMust(caller, \"hajj.approved\", agency, false)) return #err(#unavailable);   // accorder exige sa trace", "ignore logMust(caller, \"hajj.approved\", agency, false);", ["Y-8"]],
 ["commerce-lot3b-journal.cjs", "les versements lus par le proprietaire sans trace", "if (not logRead(caller, \"ledger.readByAdmin\", reservation)) return #err(#unavailable);", "ignore logRead(caller, \"ledger.readByAdmin\", reservation);", ["Y-9"]],
 ["commerce-lot3b.cjs", "les avis d un prestataire sans offre publiee encore publics", "case (?x) x.active and Map.any(offers, func(_ : Nat, r : OfferRow) : Bool { r.status == #published and r.seller == s }); case null false } } } };", "case (?x) x.active; case null false } } } };", ["V-25b"]],
 ["commerce-lot2-attente.cjs", "un agrement Hajj enregistre sur un droit du proprietaire lu depuis plus de 60 secondes", "      if (late(t0)) { registryFailures += 1; return #err(#registry) };\n      switch ra { case (#ok true) {}; case (#ok false) return #err(#forbidden);", "      switch ra { case (#ok true) {}; case (#ok false) return #err(#forbidden);", ["W-29"]],
 ["commerce-lot3b.cjs", "masquer sans version lue refuse au proprietaire", "if (w.version != expected and not (hidden and expected == 0)) return #err(#stale);", "if (w.version != expected) return #err(#stale);", ["V-22b"]],
 ["commerce-lot3b.cjs", "retablir un avis sans version lue", "not (hidden and expected == 0)", "not (expected == 0)", ["V-22b"]]
];
// Chaque ouvrier compile une copie fautive puis rejoue aussitot sa suite, avec son propre serveur PocketIC et ses propres dossiers
// temporaires : plusieurs fautes avancent en meme temps (autant que de processeurs, 4 au plus). Aucun cas n'est retire ; les
// resultats sont affiches dans l'ordre des fautes. Mesure : la duree totale est donnee a la fin.
// Une suite peut aussi s'arreter sur une preparation impossible (code 2) : la faute est detectee si les controles attendus sont tombes avant.
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'commerce-lot3b-fautif-'));let ko=0;
const compiler=n=>new Promise(res=>{const av=[].concat(FAUTES[n][2]),ap=[].concat(FAUTES[n][3]);let fautif=src;
 for(let i=0;i<av.length;i++){if(src.split(av[i]).length!==2)return res('texte a remplacer introuvable ou multiple');fautif=fautif.replace(av[i],ap[i])}
 const d=path.join(tmp,String(n+1));fs.mkdirSync(d);fs.writeFileSync(path.join(d,'Commerce.mo'),fautif);
 cp.execFile(process.execPath,[path.join(racine,'backend/build.cjs'),'Commerce',path.join(d,'Commerce.mo'),d],{encoding:'utf8'},(e,o,se)=>res(e?'la copie fautive ne compile pas\n'+se:null))});
// La bibliotheque PocketIC partage un serveur entre les processus qui ont le meme parent : chaque suite est donc lancee par un
// processus relais qui lui est propre, pour avoir son serveur a elle et ne pas arreter celui d'une autre.
const RELAIS="const r=require('node:child_process').spawnSync(process.execPath,process.argv.slice(1),{stdio:'inherit'});process.exit(r.status==null?3:r.status)";
const rejouer=n=>new Promise(res=>{const d=path.join(tmp,String(n+1));
 cp.execFile(process.execPath,['-e',RELAIS,path.join(__dirname,FAUTES[n][0]),'--wasm='+path.join(d,'Commerce.wasm'),'--src='+path.join(d,'Commerce.mo')],{encoding:'utf8',maxBuffer:1<<26},(e,o)=>res({status:e?(typeof e.code==='number'?e.code:-1):0,stdout:o||''}))});
// --part=i/N : ne rejouer que les fautes dont le rang (a partir de 0) vaut i-1 modulo N. Les N parts, ensemble, rejouent chaque faute
// exactement une fois : c'est ce que fait la verification GitHub (trois travaux), pour rester loin de la limite de duree d'un travail.
// Sans l'option, toutes les fautes sont rejouees. Les numeros affiches restent ceux de la liste complete.
const part=(a=>{if(!a)return null;const m=/^--part=(\d+)\/(\d+)$/.exec(a);if(!m||+m[2]<1||+m[1]<1||+m[1]>+m[2]){console.error('option --part invalide : '+a);process.exit(3)}return [+m[1],+m[2]]})(process.argv.find(x=>x.startsWith('--part')));
const choisies=FAUTES.map((_,n)=>n).filter(n=>!part||n%part[1]===part[0]-1);
(async()=>{
 const debut=Date.now(),erreurs=new Array(FAUTES.length),rendus=new Array(FAUTES.length);let suivant=0;
 const ouvrier=async()=>{while(suivant<choisies.length){const n=choisies[suivant++];erreurs[n]=await compiler(n);if(!erreurs[n])rendus[n]=await rejouer(n)}};
 await Promise.all(Array.from({length:Math.max(1,Math.min(4,os.cpus().length))},ouvrier));
 for(const n of choisies){const [suite,nom,,,attendus]=FAUTES[n];const tete='faute '+(n+1)+' ('+suite.replace('.cjs','')+') — '+nom+' : ';
  if(erreurs[n]){ko++;console.log('FAIL '+tete+erreurs[n]);continue}
  const r=rendus[n];
  const tombes=(r.stdout.match(/^FAIL (\S+)/gm)||[]).map(x=>x.slice(5));
  const bon=(r.status===1||r.status===2)&&attendus.every(a=>tombes.includes(a));if(!bon)ko++;
  console.log((bon?'PASS ':'FAIL ')+tete+'code de sortie '+r.status+', controles tombes '+(tombes.join(', ')||'aucun')+' (attendus au moins '+attendus.join(', ')+')')}
 fs.rmSync(tmp,{recursive:true,force:true});
 console.log('Duree : '+Math.round((Date.now()-debut)/1000)+' s.');
 if(part)console.log('Part '+part[0]+'/'+part[1]+' : '+choisies.length+' fautes rejouees sur '+FAUTES.length+' (numeros '+choisies.map(n=>n+1).join(', ')+').');
 console.log(ko?ko+' faute(s) non detectee(s)':'Les '+choisies.length+' fautes introduites'+(part?' de cette part':'')+' sont toutes detectees.');process.exitCode=ko?1:0;
})();
