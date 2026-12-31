// LABBAYK V8 — service Commerce, tranche 2, lot 1. Contrat gele : contrat/Commerce-lot1.did (version 3).
// ETAPE 1 du lot : plateforme, vendeurs, hotels, photos. Offres, places et lectures publiques : etape suivante (non construites).
import Runtime "mo:core/Runtime";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Text "mo:core/Text";
import Array "mo:core/Array";
import Iter "mo:core/Iter";
import Time "mo:core/Time";
import Float "mo:core/Float";
import Principal "mo:core/Principal";
persistent actor class Commerce(registry : Principal) {
  public type AgencyId = Nat; public type AccountId = Nat; public type OfferId = Nat; public type HotelId = Nat; public type OptionId = Nat;
  public type Time = Int; public type Version = Nat;
  public type Day = Nat32; // date civile AAAAMMJJ, sans heure ni fuseau ; calendrier et ordre aller-retour controles par le service
  public type Error = {
    #unauthenticated; #forbidden; #notFound; #invalid : Text; #stale; #conflict; #limit;
    #suspended; #notOperational; #unavailable;
    #registry;        // le registre n'a pas repondu : rien n'a ete ecrit, l'appel peut etre rejoue avec la meme cle
    #browseClosed;    // visite libre fermee par le proprietaire : il faut un compte (« Inscrivez-vous »)
    #hajjNotApproved; // offre Hajj par une agence non agreee
  };
  public type Result<T> = {#ok : T; #err : Error};
  // anchor : repere stable de la liste. S'il change entre deux pages, l'ecran reprend la liste au debut.
  public type Page<T> = {items : [T]; total : Nat; anchor : Nat};
  // Qui vend : une agence du registre, ou un prestataire agree (un compte, sans equipe).
  public type Seller = {#agency : AgencyId; #provider : AccountId};
  public type Kind = {#hajj; #omra};
  public type Tier = {#ordinary; #vip};
  public type Rubric = {#package; #ticket; #lodging; #visa; #transport};
  public type City = {#makkah; #madinah};
  public type OfferStatus = {#draft; #published; #suspended; #blocked}; // suspended : par le vendeur ; blocked : par la plateforme
  // ---------- Hotels ----------
  public type Gps = {latE6 : Int; lonE6 : Int}; // degres x 1 000 000
  public type HotelInput = {name : Text; city : City; gps : ?Gps; declaredDistanceM : ?Nat; about : Text};
  public type Hotel = {
    id : HotelId; seller : Seller; version : Version; name : Text; city : City; gps : ?Gps;
    distanceM : ?Nat;          // calculee par la plateforme depuis le GPS ; sinon la distance declaree
    distanceComputed : Bool;   // vrai : calculee ; faux : declaree par le vendeur
    about : Text; photos : Nat; active : Bool; updatedAt : Time };
  // ---------- Prix ----------
  // Prix par personne. beds = null : prix unique. Omra : un prix par type de chambre (2 a 8 lits).
  // Detail du forfait : montant par rubrique (billet, hebergement, visa, transport). Il appartient a UN prix : deux types de
  // chambre peuvent ne differer que par l'hebergement. S'il est fourni, la somme de ses lignes doit egaler priceXaf.
  public type BreakdownLine = {rubric : Rubric; amountXaf : Nat};
  public type RoomPrice = {beds : ?Nat8; priceXaf : Nat; breakdown : [BreakdownLine]};
  // ---------- Places : UNE ligne par (offre, hotel), partagee par toutes les options de l'offre qui citent cet hotel ----------
  // Le vendeur la regle lui-meme (il vend aussi hors plateforme). Modifier le descriptif de l'offre ne touche jamais ces nombres.
  public type HotelPlaces = {hotel : HotelId; places : Nat; version : Version; updatedAt : Time};
  // ---------- Offres ----------
  // Une option = un choix d'hebergement. Hajj : une paire La Mecque + Medine. Omra : un hotel, ou aucun. Sans hotel : aucun compteur.
  public type OptionInput = {
    id : ?OptionId;                    // null : nouvelle option ; sinon l'option existante, dont le numero ne change jamais
    optionLabel : Text; hotels : [HotelId];  // 0, 1 ou 2 hotels
    prices : [RoomPrice];
    bedsMax : ?Nat8 };                 // information, Hajj : lits au plus par chambre
  public type Option = {id : OptionId; optionLabel : Text; hotels : [HotelId]; prices : [RoomPrice]; bedsMax : ?Nat8};
  public type OfferInput = {
    kind : Kind; rubric : Rubric; tier : ?Tier; title : Text; about : Text;
    departure : ?Day; return_ : ?Day;
    depositXaf : ?Nat;                 // acompte demande par personne
    options : [OptionInput] };
  public type Offer = {
    id : OfferId; seller : Seller; version : Version; status : OfferStatus; kind : Kind; rubric : Rubric; tier : ?Tier;
    title : Text; about : Text; departure : ?Day; return_ : ?Day; depositXaf : ?Nat;
    options : [Option]; places : [HotelPlaces];
    blockedReason : ?Text; createdAt : Time; updatedAt : Time };
  // ---------- Vue publique : les prix peuvent etre masques par le reglage public.prices du registre ----------
  public type PublicOption = {
    id : OptionId; optionLabel : Text; hotels : [HotelId]; bedsMax : ?Nat8;
    prices : ?[RoomPrice];             // null : prix et detail masques ensemble (jamais zero)
    available : ?Nat;                  // le plus petit nombre de places parmi ses hotels ; null : option sans hotel, pas de compteur
    full : Bool };                     // vrai si l'un de ses hotels est a zero
  public type PublicOffer = {
    id : OfferId; version : Version; seller : Seller; sellerName : Text; kind : Kind; rubric : Rubric; tier : ?Tier;
    title : Text; about : Text; departure : ?Day; return_ : ?Day;
    pricesShown : Bool; depositXaf : ?Nat;
    options : [PublicOption];
    full : Bool;                       // vrai si toutes les options a compteur sont completes
    updatedAt : Time };
  public type OfferFilter = {kind : ?Kind; rubric : ?Rubric; seller : ?Seller; city : ?City};
  public type AdminOfferFilter = {status : ?OfferStatus; seller : ?Seller};
  // ---------- Vendeurs ----------
  // Profil public : jamais les moyens de paiement. Ils ne sont montres qu'au pelerin qui reserve (bon de reservation, lot 2).
  public type SellerProfile = {seller : Seller; name : Text; hajjApproved : Bool; rubrics : [Rubric]; active : Bool};
  public type SellerSheet = {profile : SellerProfile; paymentInfo : Text; version : Version; hajjVersion : Version};
  // Liste minimale pour retirer une offre quand l'agence est suspendue : ni prix, ni places, ni descriptif.
  public type OfferBrief = {id : OfferId; title : Text; status : OfferStatus; version : Version};
  public type Provider = {account : AccountId; name : Text; rubrics : [Rubric]; active : Bool; version : Version};
  public type Setting = {key : Text; value : Nat; min : Nat; max : Nat; default : Nat; version : Version};
  public type Status = {offers : Nat; hotels : Nat; providers : Nat; photoBytes : Nat; events : Nat; eventsMax : Nat; unlogged : Nat;
    registryFailures : Nat; registrySeenAt : Time; registryFresh : Bool; browseOpen : Bool; pricesShown : Bool};
  public type Hello = {account : ?AccountId; admin : Bool; browseOpen : Bool; validUntil : Time};


  // ======================= Registre : seule source des comptes, des droits et de l'administrateur =======================
  type RError = {#recoveryRequired; #conflict; #expired; #notOperational; #invalid : Text; #forbidden; #limit; #alreadyLinked; #stale; #notFound; #unauthenticated; #policyRequired; #suspended; #unavailable};
  type RResult<T> = {#ok : T; #err : RError};
  type ROperation = {#createDraft; #editOffer; #publishOffer; #suspendOffer; #resumeOffer; #readOffers; #safetyRead; #manageTeam};
  type RDecision = {allowed : Bool; blockedBy : ?RError; decidedAt : Int; stateSeq : Nat; validUntil : Int};
  type RAgencyState = {#active; #closed; #expired; #pending; #suspended};
  type RBrief = {id : Nat; name : Text; state : RAgencyState; seq : Nat};
  type RSetting = {key : Text; value : Nat; min : Nat; max : Nat; default : Nat};
  type Registry = actor {
    decide : shared query (Nat, Principal, ROperation) -> async RResult<RDecision>;
    accountOf : shared query Principal -> async RResult<?Nat>;
    isAdmin : shared query Principal -> async RResult<Bool>;
    agenciesBrief : shared query [Nat] -> async RResult<{changeSeq : Nat; at : Int; items : [RBrief]}>;
    settings : shared query () -> async [RSetting];
  };
  transient let reg : Registry = actor (Principal.toText(registry));

  // ======================= Etat =======================
  type Photo = {mime : Text; data : Blob};
  type SellerRow = {name : Text; paymentInfo : Text; version : Version; hajjApproved : Bool; hajjVersion : Version; active : Bool};
  type KeyRow = {digest : Blob; id : Nat};
  type Event = {at : Time; who : Principal; what : Text; subject : Nat};
  var nextHotel : Nat = 1; var changeSeq : Nat = 0;
  let hotels = Map.empty<Nat, Hotel>();
  let photos = Map.empty<Nat, [Photo]>();
  let sellers = Map.empty<Text, SellerRow>();
  let providerRows = Map.empty<Nat, Provider>();
  let keys = Map.empty<Text, KeyRow>();
  let settingRows = Map.empty<Text, {value : Nat; version : Version}>();
  var events : [Event] = []; var unlogged : Nat = 0; var registryFailures : Nat = 0; var photoBytes : Nat = 0;
  transient let MAX_EVENTS : Nat = 20_000; transient let PAGE_MAX : Nat = 50;
  // Table des reglages du proprietaire : cle, minimum, maximum, valeur de depart.
  transient let SETTINGS : [(Text, Nat, Nat, Nat)] = [
    ("photos.max", 0, 10, 5),                    // photos par hotel
    ("photo.maxBytes", 10_000, 1_000_000, 300_000),
    ("options.max", 1, 20, 8),                   // options par offre
    ("offers.perSeller", 1, 5_000, 200),
    ("hotels.perSeller", 1, 2_000, 100),
  ];
  func settingDef(k : Text) : ?(Text, Nat, Nat, Nat) { Array.find(SETTINGS, func(s : (Text, Nat, Nat, Nat)) : Bool { s.0 == k }) };
  func setting(k : Text) : Nat { switch (Map.get(settingRows, Text.compare, k)) { case (?r) r.value; case null { switch (settingDef(k)) { case (?d) d.3; case null 0 } } } };
  func log(who : Principal, what : Text, subject : Nat) { if (events.size() >= MAX_EVENTS) { unlogged += 1 } else { events := Array.concat(events, [{at = Time.now(); who; what; subject}]) } };
  func anon(p : Principal) : Bool { Principal.isAnonymous(p) };
  func okText(t : Text, max : Nat) : Bool { t.size() > 0 and t.size() <= max };
  func sellerKey(s : Seller) : Text { switch s { case (#agency a) "a" # Nat.toText(a); case (#provider p) "p" # Nat.toText(p) } };
  func sellerRow(s : Seller) : SellerRow { switch (Map.get(sellers, Text.compare, sellerKey(s))) { case (?r) r; case null ({name = ""; paymentInfo = ""; version = 0; hajjApproved = false; hajjVersion = 0; active = true}) } };
  func page<T>(xs : [T], offset : Nat, limit : Nat) : [T] { let n = xs.size(); if (offset >= n) return []; let l = if (limit == 0 or limit > PAGE_MAX) PAGE_MAX else limit; let end = if (offset + l > n) n else offset + l; Array.tabulate<T>(end - offset, func(i : Nat) : T { xs[offset + i] }) };

  // ======================= Controles aupres du registre : jamais d'identite recue en argument =======================
  func mapErr(e : RError) : Error { switch e { case (#suspended) #suspended; case (#notOperational) #notOperational; case (#expired) #notOperational; case (#notFound) #notFound; case (#unauthenticated) #unauthenticated; case (#unavailable) #unavailable; case _ #forbidden } };
  func asAdmin(caller : Principal) : async* ?Error {
    if (anon(caller)) return ?#unauthenticated;
    try { switch (await reg.isAdmin(caller)) { case (#ok true) null; case (#ok false) ?#forbidden; case (#err e) ?mapErr(e) } } catch (_) { registryFailures += 1; ?#registry } };
  // Droit d'un vendeur : pour une agence, decision du registre ; pour un prestataire, le compte de l'appelant doit etre le prestataire agree.
  func asSeller(caller : Principal, s : Seller, op : ROperation) : async* ?Error {
    if (anon(caller)) return ?#unauthenticated;
    try {
      switch s {
        case (#agency a) { switch (await reg.decide(a, caller, op)) {
            case (#ok d) { if (d.allowed and d.validUntil >= Time.now()) null else { switch (d.blockedBy) { case (?e) ?mapErr(e); case null ?#forbidden } } };
            case (#err e) ?mapErr(e) } };
        case (#provider p) { switch (await reg.accountOf(caller)) {
            case (#ok (?acc)) { if (acc != p) return ?#forbidden; switch (Map.get(providerRows, Nat.compare, p)) { case (?row) { if (row.active) null else ?#suspended }; case null ?#forbidden } };
            case (#ok null) ?#forbidden; case (#err e) ?mapErr(e) } } }
    } catch (_) { registryFailures += 1; ?#registry } };
  // Rejeu : meme vendeur, meme operation, meme cle, meme contenu -> meme numero ; contenu different -> conflit.
  func replay(s : Seller, op : Text, key : Text, digest : Blob) : {#fresh; #same : Nat; #conflict} {
    switch (Map.get(keys, Text.compare, sellerKey(s) # "/" # op # "/" # key)) { case (?k) { if (k.digest == digest) #same(k.id) else #conflict }; case null #fresh } };
  func remember(s : Seller, op : Text, key : Text, digest : Blob, id : Nat) { Map.add(keys, Text.compare, sellerKey(s) # "/" # op # "/" # key, {digest; id}) };

  // ======================= Distance jusqu'a la mosquee de la ville =======================
  transient let PI : Float = 3.141592653589793;
  func rad(e6 : Int) : Float { Float.fromInt(e6) / 1_000_000.0 * PI / 180.0 };
  func distanceTo(city : City, g : Gps) : Nat {
    let (lat0, lon0) : (Int, Int) = switch city { case (#makkah) (21_422_487, 39_826_206); case (#madinah) (24_467_200, 39_611_100) };
    let dLat = rad(g.latE6 - lat0); let dLon = rad(g.lonE6 - lon0);
    let a = Float.sin(dLat / 2.0) ** 2.0 + Float.cos(rad(lat0)) * Float.cos(rad(g.latE6)) * Float.sin(dLon / 2.0) ** 2.0;
    let m = 6_371_000.0 * 2.0 * Float.arctan2(Float.sqrt(a), Float.sqrt(1.0 - a));
    Int.abs(Float.toInt(Float.nearest(m))) };
  func checkHotel(i : HotelInput) : ?Error {
    if (not okText(i.name, 120)) return ?#invalid("name"); if (i.about.size() > 1000) return ?#invalid("about");
    switch (i.gps) { case (?g) { if (g.latE6 < -90_000_000 or g.latE6 > 90_000_000 or g.lonE6 < -180_000_000 or g.lonE6 > 180_000_000) return ?#invalid("gps") }; case null {} };
    switch (i.declaredDistanceM) { case (?d) { if (d > 100_000) return ?#invalid("distance") }; case null {} }; null };
  func shape(id : Nat, seller : Seller, version : Version, i : HotelInput, nPhotos : Nat, active : Bool) : Hotel {
    let (distanceM, distanceComputed) : (?Nat, Bool) = switch (i.gps) { case (?g) (?distanceTo(i.city, g), true); case null (i.declaredDistanceM, false) };
    {id; seller; version; name = i.name; city = i.city; gps = i.gps; distanceM; distanceComputed; about = i.about; photos = nPhotos; active; updatedAt = Time.now()} };
  func hotelsOf(s : Seller) : [Hotel] { Array.filter(Iter.toArray(Map.values(hotels)), func(h : Hotel) : Bool { h.seller == s }) };

  func todo<T>() : T { Runtime.trap("non construit : etape suivante du lot 1") };
  // ======================= Plateforme =======================
  public shared ({caller}) func setHajjApproved(agency : AgencyId, expected : Version, approved : Bool) : async Result<Version> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let s = #agency agency; let r = sellerRow(s); if (r.hajjVersion != expected) return #err(#stale);
    let n = {r with hajjApproved = approved; hajjVersion = r.hajjVersion + 1}; Map.add(sellers, Text.compare, sellerKey(s), n); changeSeq += 1;
    log(caller, if (approved) "hajj.approved" else "hajj.withdrawn", agency); #ok(n.hajjVersion) };
  public shared ({caller}) func setProvider(account : AccountId, expected : Version, name : Text, rubrics : [Rubric], active : Bool) : async Result<Version> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    if (not okText(name, 120)) return #err(#invalid("name")); if (rubrics.size() == 0 or rubrics.size() > 3) return #err(#invalid("rubrics"));
    // Decision du proprietaire : visa, hebergement, billet ; ni forfait ni transport par un prestataire.
    if (Array.any(rubrics, func(r : Rubric) : Bool { r == #transport or r == #package })) return #err(#invalid("rubrics"));
    let cur : Version = switch (Map.get(providerRows, Nat.compare, account)) { case (?p) p.version; case null 0 }; if (cur != expected) return #err(#stale);
    let n : Provider = {account; name; rubrics; active; version = cur + 1}; Map.add(providerRows, Nat.compare, account, n); changeSeq += 1;
    log(caller, "provider.set", account); #ok(n.version) };
  public shared func blockOffer(offer : OfferId, expected : Version, reason : Text) : async Result<Version> { ignore (offer, expected, reason); todo() };
  public shared func unblockOffer(offer : OfferId, expected : Version) : async Result<Version> { ignore (offer, expected); todo() };
  public shared ({caller}) func setSetting(key : Text, expected : Version, value : Nat) : async Result<Version> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?d = settingDef(key) else return #err(#notFound); if (value < d.1 or value > d.2) return #err(#invalid("value"));
    let cur : Version = switch (Map.get(settingRows, Text.compare, key)) { case (?r) r.version; case null 0 }; if (cur != expected) return #err(#stale);
    Map.add(settingRows, Text.compare, key, {value; version = cur + 1}); changeSeq += 1; log(caller, "setting." # key, value); #ok(cur + 1) };
  public shared func adminOffers(filter : AdminOfferFilter, offset : Nat, limit : Nat) : async Result<Page<Offer>> { ignore (filter, offset, limit); todo() };
  public shared ({caller}) func providers(offset : Nat, limit : Nat) : async Result<Page<Provider>> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let all = Iter.toArray(Map.values(providerRows)); #ok({items = page(all, offset, limit); total = all.size(); anchor = changeSeq}) };
  public shared ({caller}) func status() : async Result<Status> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    #ok({offers = 0; hotels = Map.size(hotels); providers = Map.size(providerRows); photoBytes; events = events.size(); eventsMax = MAX_EVENTS; unlogged; registryFailures; registrySeenAt = 0; registryFresh = false; browseOpen = false; pricesShown = false}) };
  // ======================= Vendeur =======================
  // Moyens de paiement : la direction de l'agence seule (droit manageTeam du registre), ou le prestataire lui-meme. La valeur n'entre pas au journal.
  public shared ({caller}) func setPaymentInfo(seller : Seller, expected : Version, paymentInfo : Text) : async Result<Version> {
    switch (await* asSeller(caller, seller, #manageTeam)) { case (?e) return #err(e); case null {} };
    if (paymentInfo.size() > 500) return #err(#invalid("paymentInfo")); let r = sellerRow(seller); if (r.version != expected) return #err(#stale);
    let n = {r with paymentInfo; version = r.version + 1}; Map.add(sellers, Text.compare, sellerKey(seller), n); changeSeq += 1;
    log(caller, "seller.paymentInfo", n.version); #ok(n.version) };
  public shared ({caller}) func createHotel(seller : Seller, key : Text, input : HotelInput) : async Result<HotelId> {
    if (not okText(key, 64)) return #err(#invalid("key")); switch (checkHotel(input)) { case (?e) return #err(e); case null {} };
    switch (await* asSeller(caller, seller, #createDraft)) { case (?e) return #err(e); case null {} };
    let digest = to_candid (input);
    switch (replay(seller, "hotel", key, digest)) { case (#same id) return #ok(id); case (#conflict) return #err(#conflict); case (#fresh) {} };
    if (hotelsOf(seller).size() >= setting("hotels.perSeller")) return #err(#limit);
    let id = nextHotel; nextHotel += 1; Map.add(hotels, Nat.compare, id, shape(id, seller, 1, input, 0, true)); remember(seller, "hotel", key, digest, id); changeSeq += 1;
    log(caller, "hotel.created", id); #ok(id) };
  public shared ({caller}) func updateHotel(hotel : HotelId, expected : Version, input : HotelInput) : async Result<Version> {
    switch (checkHotel(input)) { case (?e) return #err(e); case null {} };
    let ?h0 = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound);
    switch (await* asSeller(caller, h0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound); if (h.version != expected) return #err(#stale);   // relu apres l'attente
    let n = shape(h.id, h.seller, h.version + 1, input, h.photos, h.active); Map.add(hotels, Nat.compare, hotel, n); changeSeq += 1; log(caller, "hotel.updated", hotel); #ok(n.version) };
  public shared ({caller}) func setHotelActive(hotel : HotelId, expected : Version, active : Bool) : async Result<Version> {
    let ?h0 = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound);
    switch (await* asSeller(caller, h0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound); if (h.version != expected) return #err(#stale);
    let n = {h with active; version = h.version + 1; updatedAt = Time.now()}; Map.add(hotels, Nat.compare, hotel, n); changeSeq += 1; log(caller, if (active) "hotel.activated" else "hotel.deactivated", hotel); #ok(n.version) };
  public shared ({caller}) func addHotelPhoto(hotel : HotelId, expected : Version, mime : Text, data : Blob) : async Result<Version> {
    if (mime != "image/jpeg" and mime != "image/png" and mime != "image/webp") return #err(#invalid("mime"));
    if (data.size() == 0 or data.size() > setting("photo.maxBytes")) return #err(#invalid("size"));
    let ?h0 = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound);
    switch (await* asSeller(caller, h0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound); if (h.version != expected) return #err(#stale);
    let cur : [Photo] = switch (Map.get(photos, Nat.compare, hotel)) { case (?p) p; case null [] }; if (cur.size() >= setting("photos.max")) return #err(#limit);
    Map.add(photos, Nat.compare, hotel, Array.concat(cur, [{mime; data}])); photoBytes += data.size();
    let n = {h with photos = cur.size() + 1; version = h.version + 1; updatedAt = Time.now()}; Map.add(hotels, Nat.compare, hotel, n); changeSeq += 1; log(caller, "hotel.photoAdded", hotel); #ok(n.version) };
  public shared ({caller}) func removeHotelPhoto(hotel : HotelId, expected : Version, index : Nat) : async Result<Version> {
    let ?h0 = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound);
    switch (await* asSeller(caller, h0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound); if (h.version != expected) return #err(#stale);
    let cur : [Photo] = switch (Map.get(photos, Nat.compare, hotel)) { case (?p) p; case null [] }; if (index >= cur.size()) return #err(#notFound);
    photoBytes -= cur[index].data.size(); let rest = Array.tabulate<Photo>(cur.size() - 1 : Nat, func(i : Nat) : Photo { if (i < index) cur[i] else cur[i + 1] }); Map.add(photos, Nat.compare, hotel, rest);
    let n = {h with photos = rest.size(); version = h.version + 1; updatedAt = Time.now()}; Map.add(hotels, Nat.compare, hotel, n); changeSeq += 1; log(caller, "hotel.photoRemoved", hotel); #ok(n.version) };
  public shared func createOffer(seller : Seller, key : Text, input : OfferInput) : async Result<OfferId> { ignore (seller, key, input); todo() };
  public shared func updateOffer(offer : OfferId, expected : Version, input : OfferInput) : async Result<Version> { ignore (offer, expected, input); todo() };
  public shared func publishOffer(offer : OfferId, expected : Version) : async Result<Version> { ignore (offer, expected); todo() };
  public shared func suspendOffer(offer : OfferId, expected : Version) : async Result<Version> { ignore (offer, expected); todo() };
  public shared func resumeOffer(offer : OfferId, expected : Version) : async Result<Version> { ignore (offer, expected); todo() };
  public shared func setPlaces(offer : OfferId, hotel : HotelId, expected : Version, places : Nat) : async Result<Version> { ignore (offer, hotel, expected, places); todo() };
  // Lectures du vendeur : droit verifie au registre a chaque appel.
  public shared ({caller}) func sellerSheet(seller : Seller) : async Result<SellerSheet> {
    switch (await* asSeller(caller, seller, #readOffers)) { case (?e) return #err(e); case null {} }; let r = sellerRow(seller);
    let rubrics : [Rubric] = switch seller { case (#provider p) { switch (Map.get(providerRows, Nat.compare, p)) { case (?x) x.rubrics; case null [] } }; case (#agency _) [#package, #ticket, #lodging, #visa, #transport] };
    #ok({profile = {seller; name = r.name; hajjApproved = r.hajjApproved; rubrics; active = r.active}; paymentInfo = r.paymentInfo; version = r.version; hajjVersion = r.hajjVersion}) };
  public shared func sellerOffers(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<Offer>> { ignore (seller, offset, limit); todo() };
  public shared ({caller}) func sellerHotels(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<Hotel>> {
    switch (await* asSeller(caller, seller, #readOffers)) { case (?e) return #err(e); case null {} };
    let all = hotelsOf(seller); #ok({items = page(all, offset, limit); total = all.size(); anchor = changeSeq}) };
  public shared func sellerOffersBrief(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<OfferBrief>> { ignore (seller, offset, limit); todo() };
  public shared ({caller}) func sellerHotelPhoto(hotel : HotelId, index : Nat) : async Result<{mime : Text; data : Blob}> {
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound);
    switch (await* asSeller(caller, h.seller, #readOffers)) { case (?e) return #err(e); case null {} };
    let cur : [Photo] = switch (Map.get(photos, Nat.compare, hotel)) { case (?p) p; case null [] }; if (index >= cur.size()) return #err(#notFound); #ok(cur[index]) };
  public shared func hello() : async Result<Hello> { todo() };
  // ======================= Lectures publiques : etape suivante =======================
  public query func publicOffers(filter : OfferFilter, offset : Nat, limit : Nat) : async Result<Page<PublicOffer>> { ignore (filter, offset, limit); todo() };
  public query func publicOffer(offer : OfferId) : async Result<PublicOffer> { ignore offer; todo() };
  public query func publicHotel(hotel : HotelId) : async Result<Hotel> { ignore hotel; todo() };
  public query func hotelPhoto(hotel : HotelId, index : Nat) : async Result<{mime : Text; data : Blob}> { ignore (hotel, index); todo() };
  public query func sellerProfile(seller : Seller) : async Result<SellerProfile> { ignore seller; todo() };
  // Reglages et limites de Commerce seulement : aucune donnee d'agence, de compte ni d'etat du registre.
  public query func settings() : async [Setting] {
    Array.map<(Text, Nat, Nat, Nat), Setting>(SETTINGS, func(d : (Text, Nat, Nat, Nat)) : Setting {
      let (value, version) : (Nat, Version) = switch (Map.get(settingRows, Text.compare, d.0)) { case (?r) (r.value, r.version); case null (d.3, 0) };
      {key = d.0; value; min = d.1; max = d.2; default = d.3; version} }) };
};
