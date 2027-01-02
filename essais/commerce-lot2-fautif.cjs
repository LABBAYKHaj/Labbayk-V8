'use strict';
// Essais qui DOIVENT echouer sur un code fautif (methode de la tranche 2). Chaque faute est introduite dans une copie du
// service Commerce, compilee a part, puis la suite indiquee est rejouee dessus : elle doit sortir en erreur ET les controles
// attendus doivent etre ceux qui tombent. Aucune copie fautive n'est conservee. node essais/commerce-lot2-fautif.cjs
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const racine=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(racine,'backend/Commerce/src/Commerce.mo'),'utf8');
const E='commerce-lot2.cjs',W='commerce-lot2-attente.cjs',JL='commerce-lot2-journal.cjs';
const FAUTES=[
 [E,'« Vendu » sans verification des places','if (not enough(o, hs, n)) { if (r.placeAlertAt == null)','if (false) { if (r.placeAlertAt == null)',['L-22']],
 [E,'« Vendu » qui debite les hotels actuels de l option au lieu de ceux du bon','if (not sameHotels(cur, r.hotels)) return #err(#invalid("option"));   // l\'option ne cite plus les hotels du bon : on ne debite jamais un autre hotel\n    let hs = r.hotels;','let hs = cur;',['L-45']],
 [E,'une vente annulee qui rend les places a l option actuelle','let back = Array.filterMap<(HotelId, Nat), HotelId>(ds, func(d : (HotelId, Nat)) : ?HotelId { if (genOf(o.id, d.0) == d.1 and Array.any(o.lines, func(l : Line) : Bool { l.cited and l.hotel == d.0 })) ?d.0 else null });','let back : [HotelId] = switch (optionHotels(o, r.option)) { case (?now) now; case null [] };',['L-46']],
 [E,'une vente annulee recreditee sur une ligne remise a neuf par le vendeur','if (genOf(o.id, d.0) == d.1 and Array.any(','if (Array.any(',['L-50']],
 [E,'le texte de la reclamation rendu au vendeur','({r with claim = ?{at = c.at; text = ""}})','r',['L-39c2']],
 [E,'la verification complete servie a un inconnu quand la visite est fermee','let full : Bool = recognized(caller) or (switch (freshSnap()) { case (?sn) sn.browseOpen; case null false });','let full : Bool = true;',['L-38b']],
 [E,'l heure de vente rendue dans la verification reduite','soldAt = if (full) r.soldAt else null;','soldAt = r.soldAt;',['L-38b2','L-38d']],
 [E,'la liste des reclamations lue par le proprietaire sans laisser de trace','if (not logRead(caller, "claims.readByAdmin", 0)) return #err(#unavailable);','',['L-39g']],
 [E,'le signal de place double a chaque repetition','if (r.placeAlertAt == null) { ignore putRes(','if (true) { ignore putRes(',['L-23b']],
 [E,'une demande acceptee sur une offre modifiee depuis l affichage','if (o.version != input.offerVersion) return #err(#stale);','',['L-29b']],
 [E,'le proprietaire lit une reservation sans reclamation','let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound); if (r.claim == null) return #err(#forbidden);\n    if (not logRead(caller, "reservation.readByAdmin", reservation))','let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    if (not logRead(caller, "reservation.readByAdmin", reservation))',['L-39']],
 [E,'le proprietaire lit une preuve sans reclamation','if (r1.claim == null) return #err(#forbidden);\n        let ?pa = Map.get(proofs','let ?pa = Map.get(proofs',['L-14']],
 [E,'une seconde reclamation acceptee sur la meme reservation','if (r.version != expected) return #err(#stale); if (r.claim != null) return #err(#conflict);','if (r.version != expected) return #err(#stale);',['L-39c']],
 [E,'« Vendu » qui ne retire les places que du premier hotel','if (hs.size() > 0) { ignore put(shift(o, hs, n, false), caller, "offer.placesSold") }; Map.add','if (hs.size() > 0) { ignore put(shift(o, [hs[0]], n, false), caller, "offer.placesSold") }; Map.add',['L-18']],
 [E,'« Vendu » ouvert au role qui lit seulement les demandes','switch (await* asSeller(caller, r0.seller, #decideRequest))','switch (await* asSeller(caller, r0.seller, #readRequests))',['L-15']],
 [E,'« Vendu » sans reverifier la version apres l attente','if (r.version != expected) return #err(#stale); if (r.status != #reserved) return #err(#invalid("status"));\n    if (paidXaf > r.snapshot.totalXaf)','if (r.status != #reserved) return #err(#invalid("status"));\n    if (paidXaf > r.snapshot.totalXaf)',['L-16']],
 [E,'« Vendu » accepte sur une offre retiree','if (o.status != #published or publishable(o) != null) return #err(#invalid("offer"));','',['L-32']],
 [E,'une vente annulee qui ne rend pas ses places','if (r.status == #sold) { switch (Map.get(debits, Nat.compare, r.id))','if (false) { switch (Map.get(debits, Nat.compare, r.id))',['L-26']],
 [E,'une seconde annulation acceptee','if (r.version != expected) return #err(#stale); if (r.status == #cancelled) return #err(#invalid("status"));\n    // Une vente','if (r.version != expected) return #err(#stale);\n    // Une vente',['L-28']],
 [E,'une annulation ouverte a tout inscrit','if (not asOwner) { switch (await* asSeller(caller, r0.seller, #cancelRequest)) { case (?e) return #err(e); case null {} } };','',['L-25']],
 [E,'la reservation d un autre pelerin lisible','if (r.account != acc) return #err(#notFound); #ok(r) };','#ok(r) };',['L-9']],
 [E,'la preuve de paiement lisible par tout inscrit','switch (await* asSeller(caller, r0.seller, #readRequests)) { case (?e) return #err(e); case null {} } } };\n    let ?p = Map.get(proofs','} };\n    let ?p = Map.get(proofs',['L-14']],
 [E,'une reservation acceptee sur une option complete','if (not enough(o, opt.hotels, n)) return #err(#full);','',['L-7']],
 [E,'le plafond de demandes ouvertes non applique','>= setting("reservations.openPerAccount")) return #err(#limit);','>= 1_000_000) return #err(#limit);',['L-34']],
 [E,'le rejeu d une reservation sans comparaison du contenu','return if (k.content == content) #ok(k.id) else #err(#conflict)','return #ok(k.id)',['L-4']],
 [E,'le prix relu dans l offre au lieu d etre fige','unitPriceXaf = price.priceXaf; totalXaf = price.priceXaf * n;','unitPriceXaf = 0; totalXaf = price.priceXaf * n;',['L-2']],
 [E,'les dossiers de reclamation ouverts a tout inscrit','public shared ({caller}) func claims(offset : Nat, limit : Nat) : async BookingResult<Page<ClaimBrief>> {\n    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };','public shared ({caller}) func claims(offset : Nat, limit : Nat) : async BookingResult<Page<ClaimBrief>> {\n    if (anon(caller)) return #err(#unauthenticated);',['L-39e']],
 [E,'un type de photo de preuve cru sur parole','if (data.size() == 0 or data.size() > setting("photo.maxBytes")) return #err(#invalid("size")); if (looksLike(mime, data) == false) return #err(#invalid("mime"));\n    let r = switch (await* mine(caller, reservation))','if (data.size() == 0 or data.size() > setting("photo.maxBytes")) return #err(#invalid("size"));\n    let r = switch (await* mine(caller, reservation))',['L-12']],
 [W,'« Vendu » qui se fie a la demande lue AVANT l attente du registre','let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    if (r.version != expected) return #err(#stale); if (r.status != #reserved) return #err(#invalid("status"));\n    if (paidXaf > r.snapshot.totalXaf)','let r = r0;\n    if (r.version != expected) return #err(#stale); if (r.status != #reserved) return #err(#invalid("status"));\n    if (paidXaf > r.snapshot.totalXaf)',['W-1','W-14']],
 [W,'une annulation qui se fie a la demande lue AVANT l attente du registre','let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    if (r.version != expected) return #err(#stale); if (r.status == #cancelled) return #err(#invalid("status"));','let r = r0;\n    if (r.version != expected) return #err(#stale); if (r.status == #cancelled) return #err(#invalid("status"));',['W-3','W-11']],
 [W,'un reglage de places sans verification de la version apres l attente','let ?l = Array.find(r.lines, func(x : Line) : Bool { x.cited and x.hotel == hotel }) else return #err(#notFound); if (l.version != expected) return #err(#stale);','let ?l = Array.find(r.lines, func(x : Line) : Bool { x.cited and x.hotel == hotel }) else return #err(#notFound);',['W-8']],
 [W,'« Vendu » qui retire les places hotel par hotel et s arrete au premier manque','if (not enough(o, hs, n)) {','if (not enough(o, [hs[0]], n)) {',['W-5']],
 [JL,'le dossier de reclamation servi au proprietaire sans trace quand le journal est plein','if (not logRead(caller, "reservation.readByAdmin", reservation)) return #err(#unavailable); #ok(r) };','ignore logRead(caller, "reservation.readByAdmin", reservation); #ok(r) };',['J-3']],
 [JL,'la preuve servie au proprietaire sans trace quand le journal est plein','if (not logRead(caller, "proof.readByAdmin", reservation)) return #err(#unavailable); return #ok(pa) }','ignore logRead(caller, "proof.readByAdmin", reservation); return #ok(pa) }',['J-4']],
 [JL,'la liste des reclamations servie au proprietaire sans trace quand le journal est plein','if (not logRead(caller, "claims.readByAdmin", 0)) return #err(#unavailable);','ignore logRead(caller, "claims.readByAdmin", 0);',['J-4b']],
 // ----- Corrections de la revue de securite du lot 2 (R2 partie interne, R5, R7, R8) -----
 [E,'reserve qui tire le numero au hasard avant de lire le compte','let acc = switch (await* accountRaw(caller)) { case (#ok a) a; case (#err e) return #err(e) };\n    let ?code = await* mintCode() else return #err(#unavailable);','let ?code = await* mintCode() else return #err(#unavailable);\n    let acc = switch (await* accountRaw(caller)) { case (#ok a) a; case (#err e) return #err(e) };',['L-54']],
 [E,'le filtre d entree de reserve garde la borne commune de 8 192 octets','case (#reserve _) not anon(caller) and arg.size() <= ARG_RESERVE;','case (#reserve _) not anon(caller) and arg.size() <= ARG_SMALL;',['L-53']],
 [E,'le filtre d entree de reserve sans borne','case (#reserve _) not anon(caller) and arg.size() <= ARG_RESERVE;','case (#reserve _) not anon(caller);',['L-53d']],
 [E,'la borne de reserve appliquee a toutes les methodes','case _ not anon(caller) and arg.size() <= ARG_SMALL } };','case _ not anon(caller) and arg.size() <= ARG_RESERVE } };',['L-53e']],
 [W,'reserve qui se fie a l offre lue AVANT l attente du registre',['    // Les deux attentes d\'abord ; ensuite tout est verifie','let ?o = Map.get(offers, Nat.compare, input.offer) else return #err(#notFound); let ?sellerName = visible(o) else return #err(#notFound);'],['    let o0 = Map.get(offers, Nat.compare, input.offer); let vis0 : ?Text = switch o0 { case (?x) visible(x); case null null };\n    // Les deux attentes d\'abord ; ensuite tout est verifie','let ?o = o0 else return #err(#notFound); let ?sellerName = vis0 else return #err(#notFound);'],['W-20']],
 [JL,'une vente qui ne garde pas son auteur','Map.add(acts, Nat.compare, r.id, {actsOf(r.id) with soldBy = ?caller});','',['J-11']],
 [JL,'une annulation qui ne garde pas son auteur','Map.add(acts, Nat.compare, r.id, {actsOf(r.id) with cancelledBy = ?caller});','',['J-12']],
 [JL,'une annulation qui efface l auteur de la vente','{actsOf(r.id) with cancelledBy = ?caller}','{soldBy = null; cancelledBy = ?caller}',['J-12']],
 [JL,'la liste des reclamations tracee sur le budget de l administration','if (not logRead(caller, "claims.readByAdmin", 0)) return #err(#unavailable);','if (not logMust(caller, "claims.readByAdmin", 0, false)) return #err(#unavailable);',['J-14']],
 [JL,'la preuve tracee pour le proprietaire avant de savoir si la piece existe','let ?pa = Map.get(proofs, Nat.compare, reservation) else return #err(#notFound);\n        if (not logRead(caller, "proof.readByAdmin", reservation)) return #err(#unavailable); return #ok(pa) }','if (not logRead(caller, "proof.readByAdmin", reservation)) return #err(#unavailable) }',['J-15']],
 [JL,'un budget des lectures sans limite','if (readEvents < MAX_READS) { Map.add(journal','if (true) { Map.add(journal',['J-3','J-4','J-4b']],
 // ----- Contre-lecture de ChatGPT du 1er janvier 2027, 04 h 43 UTC : fraicheur de l'autorisation individuelle (A1, A2), Candid genere -----
 [W,'reserve qui cree ou rejoue sur un compte lu depuis plus de 60 secondes','let ?code = await* mintCode() else return #err(#unavailable);\n    if (late(t0)) { registryFailures += 1; return #err(#registry) };','let ?code = await* mintCode() else return #err(#unavailable);',['W-22','W-24']],
 [W,'une lecture du pelerin servie sur un compte lu depuis plus de 60 secondes','switch r { case (#ok _) { if (late(t0)) { registryFailures += 1; return #err(#registry) } }; case _ {} }; r };','r };',['W-26']],
 [W,'une lecture du proprietaire servie sur un droit lu depuis plus de 60 secondes','let r = await reg.isAdmin(caller); if (late(t0)) { registryFailures += 1; return ?#registry };','let r = await reg.isAdmin(caller);',['W-27']],
 [W,'un agrement Hajj retire sur un droit du proprietaire lu depuis plus de 60 secondes','      if (late(t0)) { registryFailures += 1; return #err(#registry) };   // droit du proprietaire lu depuis 60 secondes ou plus : rien n\'est ecrit\n','',['W-29b']],
 [W,'une lecture du prestataire servie sur un compte lu depuis plus de 60 secondes','let ra = await reg.accountOf(caller); if (late(t0)) { registryFailures += 1; return ?#registry };','let ra = await reg.accountOf(caller);',['W-30']],
 [W,'aucune limite de fraicheur sur les autorisations individuelles','func late(t0 : Time) : Bool { Time.now() - t0 >= FRESH_NS };','func late(t0 : Time) : Bool { false and Time.now() - t0 >= FRESH_NS };',['W-22','W-26','W-27','W-29','W-30']],
 [W,'une limite de fraicheur de 60 secondes non stricte, portee a 120','func late(t0 : Time) : Bool { Time.now() - t0 >= FRESH_NS };','func late(t0 : Time) : Bool { Time.now() - t0 >= 2 * FRESH_NS };',['W-22']],
 // ----- Contre-lecture de ChatGPT du 1er janvier 2027, 06 h 45 UTC, point 3 : hello() -----
 [W,'hello qui retient et rend une reponse du registre arrivee apres 60 secondes','      if (late(now)) { leave(null); return back(#registry) };   // reponse arrivee 60 secondes ou plus apres le depart : deja echue, ni retenue ni rendue\n','',['W-31']],
 [W,'hello qui rend et retient une reponse partie avant une reponse deja traitee','      if (stale) return back(#registry);\n','',['W-34','W-35','W-36']],
 [W,'hello : a depart egal ou anterieur, seule la date compte, pas le suivi des appels en vol','let stale = switch (Map.get(flights, Principal.compare, caller)) { case (?f) now < f.doneStart or (now == f.doneStart and positive and not f.donePositive); case null false };','let stale = false;',['W-35']],
 // ----- Renouvellement anticipe de hello() (anomalie n° 1 de l'essai sur telephone, ticket n° 19) -----
 [W,'hello sans renouvellement anticipe : la reconnaissance en place est rendue jusqu a son echeance, meme dans ses 20 dernieres secondes','if (k.until - now > RENEW_NS) return #ok(','if (true) return #ok(',['W-32','W-42','W-43']],
 [W,'hello qui PROLONGE la reconnaissance en place sans redemander le registre','renewing := true } }; case null {} };','let e : Known = {k with until = now + FRESH_NS}; Map.add(known, Principal.compare, caller, e); return #ok({account = e.account; admin = e.admin; browseOpen = e.browseOpen; validUntil = e.until}) } }; case null {} };',['W-43']],
 [W,'un renouvellement non abouti rendu comme une erreur alors que la reconnaissance en place est encore valable','if (renewing) { switch (Map.get(known, Principal.compare, caller))','if (false) { switch (Map.get(known, Principal.compare, caller))',['W-44','W-46']],
 [W,'un renouvellement non abouti qui rend une reconnaissance deja echue','if (k.until > Time.now()) return #ok({account = k.account; admin = k.admin; browseOpen = k.browseOpen; validUntil = k.until}) }; case null {} } };\n      #err(e) };','if (true) return #ok({account = k.account; admin = k.admin; browseOpen = k.browseOpen; validUntil = k.until}) }; case null {} } };\n      #err(e) };',['W-47']],
 [W,'un accord du registre deja echu accepte pour un vendeur','if (d.allowed) { if (d.validUntil > Time.now()) null else { registryFailures += 1; ?#registry } }','if (d.allowed) { null }',['W-39']],
 [W,'un accord du registre echu classe comme un refus (forbidden)','else { registryFailures += 1; ?#registry } }','else { ?#forbidden } }',['W-39']],
 [JL,'une methode du service qui rend l auteur d une vente',['#updateOffer : Any}})','  // ----- Vendeur -----\n'],['#updateOffer : Any; #auteurVente : Any}})','  public query func auteurVente(id : Nat) : async ?Principal { actsOf(id).soldBy };\n  // ----- Vendeur -----\n'],['J-13c']],
 // ----- Six regles du proprietaire, 1er janvier 2027, 09 h 15 (annexe A16) -----
 [E,'R1 : aucun plafond de demandes creees par jour','if (made >= setting("reservations.perDay")) return #err(#limit);','',['L-73']],
 [E,'R1 : le compteur du jour ne repart jamais','switch (Map.get(resDays, Nat.compare, acc)) { case (?d) { if (d.0 == day) d.1 else 0 }','switch (Map.get(resDays, Nat.compare, acc)) { case (?d) { d.1 }',['L-75']],
 [E,'R1 : une creation reussie non comptee','Map.add(resDays, Nat.compare, acc, (day, made + 1)); ','',['L-73']],
 [E,'R2 : un appui identique sur « J ai paye » ecrit et prend une ligne','if (r.paymentRef == paymentRef) return #ok(r.version);','',['L-60']],
 [E,'R2 : aucun plafond aux corrections de reference','if (editsOf(r.id) >= setting("reservation.paymentEdits")) return #err(#limit);\n        Map.add(payEdits','Map.add(payEdits',['L-63']],
 [E,'R2 : le meme fichier redepose ecrit et prend une ligne','switch cur { case (?p) { if (p.mime == mime and p.data == data) return #ok(r.version) }; case null {} };','',['L-62']],
 [E,'R2 : aucun plafond aux depots de photo','if (editsOf(r.id) >= setting("reservation.paymentEdits")) return #err(#limit);\n    let old','let old',['L-63']],
 [E,'R4 : une preuve deposee ou remplacee apres « Vendu »','if (r.status != #reserved) return #err(#invalid("status"));\n    if (data.size() > setting("photo.maxBytes"))','if (r.status == #cancelled) return #err(#invalid("status"));\n    if (data.size() > setting("photo.maxBytes"))',['L-64']],
 [E,'R4 : une preuve retiree apres l annulation d une vente','if (r.soldAt != null or r.claim != null) return #err(#invalid("status"));','if (r.status == #sold or r.claim != null) return #err(#invalid("status"));',['L-65']],
 [E,'R4 : une preuve retiree apres « Vendu »','if (r.soldAt != null or r.claim != null) return #err(#invalid("status"));','if (r.claim != null) return #err(#invalid("status"));',['L-64']],
 [E,'R3 : une preuve retiree alors qu une reclamation est ouverte','if (r.soldAt != null or r.claim != null) return #err(#invalid("status"));','if (r.soldAt != null) return #err(#invalid("status"));',['L-66']],
 [E,'R3 : aucune part de stockage par personne','if (proofOf(r.account) - old + data.size() > setting("proofBytes.perAccount")) return #err(#limit);','',['L-67']],
 [E,'R3 : un remplacement compte le poids entier au lieu de la difference','if (proofOf(r.account) - old + data.size() > setting("proofBytes.perAccount"))','if (proofOf(r.account) + data.size() > setting("proofBytes.perAccount"))',['L-68']],
 [E,'R3 : un retrait qui ne libere pas la part du pelerin','proofBytes -= p.data.size(); Map.add(proofByAccount, Nat.compare, r.account, proofOf(r.account) - p.data.size());','proofBytes -= p.data.size();',['L-69']],
 [E,'R6 : le retour de places depasse le maximum','places = if (l.places >= cap) l.places else (if (l.places + n > cap) cap else l.places + n);','places = l.places + n;',['L-70']],
 [E,'R6 : le retour reduit un chiffre saisi au-dessus du maximum','places = if (l.places >= cap) l.places else (if (l.places + n > cap) cap else l.places + n);','places = if (l.places + n > cap) cap else l.places + n;',['L-71']],
 [E,'R6 : aucun signal « places a verifier » pour la part non rendue','if (Array.any(o.lines, func(l : Line) : Bool { l.cited and l.places + n > cap and Array.any(back, func(h : HotelId) : Bool { h == l.hotel }) })) { check := ?Time.now() };','',['L-70']],
 [E,'reclamation ouverte : la piece se remplace encore','if (r.claim != null and cur != null) return #err(#invalid("status"));','',['L-76','L-76b']],
 [E,'reclamation ouverte : meme le premier depot est refuse','if (r.claim != null and cur != null) return #err(#invalid("status"));','if (r.claim != null) return #err(#invalid("status"));',['L-78']],
 [JL,'R2 : « Vendu » accepte sans trace possible','if (ordinaryEvents + (if (hs.size() > 0) 2 else 1) > MAX_EVENTS) { unlogged += 1; return #err(#unavailable) };','',['J-16','J-18']],
 [JL,'R2 : « Vendu » avec hotels ne reserve qu une ligne (trace partielle)','if (ordinaryEvents + (if (hs.size() > 0) 2 else 1) > MAX_EVENTS)','if (ordinaryEvents + 1 > MAX_EVENTS)',['J-16']],
 [JL,'R2 : un refus de vente faute de trace non compte pour l alerte','if (ordinaryEvents + (if (hs.size() > 0) 2 else 1) > MAX_EVENTS) { unlogged += 1; return #err(#unavailable) };','if (ordinaryEvents + (if (hs.size() > 0) 2 else 1) > MAX_EVENTS) { return #err(#unavailable) };',['J-16']],
];
// Chaque ouvrier compile une copie fautive puis rejoue aussitot sa suite, avec son propre serveur PocketIC et ses propres dossiers
// temporaires : plusieurs fautes avancent en meme temps (autant que de processeurs, 4 au plus). Aucun cas n'est retire ; les
// resultats sont affiches dans l'ordre des fautes. Mesure : la duree totale est donnee a la fin.
// Une suite peut aussi s'arreter sur une preparation impossible (code 2) : la faute est detectee si les controles attendus sont tombes avant.
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'commerce-lot2-fautif-'));let ko=0;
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
