// LABBAYK V8 — service Commerce, tranche 2, lot 1. Contrat gele : contrat/Commerce-lot1.did (version 3).
// Lot 1 complet : plateforme, vendeurs, hotels, photos (etape 1) ; offres, places, hello, relecture du registre et lectures publiques (etape 2).
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Text "mo:core/Text";
import Array "mo:core/Array";
import Iter "mo:core/Iter";
import Time "mo:core/Time";
import Float "mo:core/Float";
import Principal "mo:core/Principal";
import Timer "mo:core/Timer";
import Nat32 "mo:core/Nat32";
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
  // Ligne de places par (offre, hotel). cited = faux : l'hotel n'est plus cite par l'offre ; la ligne est gardee pour que sa version ne recule jamais.
  type Line = {hotel : HotelId; places : Nat; version : Version; updatedAt : Time; cited : Bool};
  type OfferRow = {id : OfferId; seller : Seller; version : Version; status : OfferStatus; before : ?OfferStatus; kind : Kind; rubric : Rubric; tier : ?Tier;
    title : Text; about : Text; departure : ?Day; return_ : ?Day; depositXaf : ?Nat; options : [Option]; lines : [Line]; nextOption : Nat;
    blockedReason : ?Text; createdAt : Time; updatedAt : Time};
  var nextOffer : Nat = 1;
  let offers = Map.empty<Nat, OfferRow>();
  // Observation du registre, datee du moment ou le registre l'a vue (jamais du moment ou la reponse est arrivee).
  type Seen = {name : Text; state : RAgencyState};
  type Snap = {seenAt : Time; browseOpen : Bool; pricesShown : Bool};
  var snap : ?Snap = null; var snapGen : Nat = 0;
  let seen = Map.empty<Nat, Seen>();
  // Resultat de hello(), lie a l'appelant, avec sa propre duree.
  type Known = {account : ?AccountId; admin : Bool; browseOpen : Bool; until : Time};
  let known = Map.empty<Principal, Known>();
  var events : [Event] = []; var unlogged : Nat = 0; var registryFailures : Nat = 0; var photoBytes : Nat = 0;
  transient let MAX_EVENTS : Nat = 20_000; transient let PAGE_MAX : Nat = 50;
  transient let FRESH_NS : Int = 60_000_000_000;   // limite stricte : une observation de 60 secondes ou plus ne vaut plus rien
  transient let REFRESH_S : Nat = 20;              // relecture du registre : trois tentatives avant l'echeance
  transient let KNOWN_MAX : Nat = 20_000; transient let AMOUNT_MAX : Nat = 1_000_000_000;
  // Table des reglages du proprietaire : cle, minimum, maximum, valeur de depart.
  transient let SETTINGS : [(Text, Nat, Nat, Nat)] = [
    ("photos.max", 0, 10, 5),                    // photos par hotel
    ("photo.maxBytes", 10_000, 1_000_000, 300_000),
    ("options.max", 1, 20, 8),                   // options par offre
    ("offers.perSeller", 1, 5_000, 200),
    ("hotels.perSeller", 1, 2_000, 100),
    ("places.max", 1, 1_000_000, 10_000),        // plus grand nombre de places accepte pour un hotel d'une offre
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
            case (#ok (?acc)) { if (acc != p) return ?#forbidden; switch (Map.get(providerRows, Nat.compare, p)) { case (?row) { if (row.active or op == #suspendOffer or op == #safetyRead) null else ?#suspended }; case null ?#forbidden } };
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


  // ======================= Offres : controles =======================
  func validDay(d : Day) : Bool {
    let n = Nat32.toNat(d); let y = n / 10000; let m = (n / 100) % 100; let dd = n % 100;
    if (y < 2026 or y > 2100 or m < 1 or m > 12 or dd < 1) return false;
    let leap = (y % 4 == 0 and y % 100 != 0) or y % 400 == 0;
    let dim : Nat = if (m == 2) { if leap 29 else 28 } else if (m == 4 or m == 6 or m == 9 or m == 11) 30 else 31; dd <= dim };
  func hotelIds(options : [Option]) : [HotelId] {
    var out : [HotelId] = []; for (o in options.vals()) { for (h in o.hotels.vals()) { if (not Array.any(out, func(x : HotelId) : Bool { x == h })) out := Array.concat(out, [h]) } }; out };
  func cites(hotel : HotelId, pred : OfferRow -> Bool) : Bool {
    Map.any(offers, func(_ : Nat, r : OfferRow) : Bool { pred(r) and Array.any(r.options, func(o : Option) : Bool { Array.any(o.hotels, func(h : HotelId) : Bool { h == hotel }) }) }) };
  func checkPrice(pr : RoomPrice) : ?Error {
    if (pr.priceXaf == 0 or pr.priceXaf > AMOUNT_MAX) return ?#invalid("price");
    switch (pr.beds) { case (?b) { if (b < 2 or b > 8) return ?#invalid("beds") }; case null {} };
    if (pr.breakdown.size() > 4) return ?#invalid("breakdown"); var sum = 0; var i = 0;
    while (i < pr.breakdown.size()) { let l = pr.breakdown[i]; if (l.rubric == #package or l.amountXaf > AMOUNT_MAX) return ?#invalid("breakdown");
      var j = 0; while (j < i) { if (pr.breakdown[j].rubric == l.rubric) return ?#invalid("breakdown"); j += 1 }; sum += l.amountXaf; i += 1 };
    if (pr.breakdown.size() > 0 and sum != pr.priceXaf) return ?#invalid("breakdown"); null };   // le detail, s'il existe, doit egaler le prix
  // Forme d'une offre. Rend les options avec leurs numeros : une option existante garde le sien, une nouvelle en recoit un qui n'a jamais servi.
  func checkOffer(seller : Seller, i : OfferInput, old : ?OfferRow) : {#ok : ([Option], Nat); #err : Error} {
    if (not okText(i.title, 120)) return #err(#invalid("title")); if (i.about.size() > 4000) return #err(#invalid("about"));
    switch (i.departure) { case (?d) { if (not validDay(d)) return #err(#invalid("dates")) }; case null {} };
    switch (i.return_) { case (?d) { if (not validDay(d)) return #err(#invalid("dates")) }; case null {} };
    switch (i.departure, i.return_) { case (?a, ?b) { if (a >= b) return #err(#invalid("dates")) }; case _ {} };   // l'aller avant le retour
    switch (i.depositXaf) { case (?d) { if (d == 0 or d > AMOUNT_MAX) return #err(#invalid("deposit")) }; case null {} };
    if (i.options.size() > setting("options.max")) return #err(#limit);
    var next : Nat = switch old { case (?r) r.nextOption; case null 1 }; var out : [Option] = [];
    for (o in i.options.vals()) {
      if (o.optionLabel.size() > 120) return #err(#invalid("optionLabel"));
      switch (o.bedsMax) { case (?b) { if (b < 1 or b > 8) return #err(#invalid("bedsMax")) }; case null {} };
      if (o.hotels.size() > 2) return #err(#invalid("hotels"));
      var cities : [City] = [];
      for (h in o.hotels.vals()) { let ?x = Map.get(hotels, Nat.compare, h) else return #err(#invalid("hotel")); if (x.seller != seller) return #err(#invalid("hotel"));   // jamais l'hotel d'un autre vendeur
        if (Array.any(cities, func(c : City) : Bool { c == x.city })) return #err(#invalid("hotels")); cities := Array.concat(cities, [x.city]) };   // deux hotels : deux villes
      if (o.prices.size() > 7) return #err(#invalid("prices")); var k = 0;
      while (k < o.prices.size()) { let pr = o.prices[k]; switch (checkPrice(pr)) { case (?e) return #err(e); case null {} };
        if (pr.beds == null and o.prices.size() > 1) return #err(#invalid("prices"));   // un prix unique, ou un prix par type de chambre
        var j = 0; while (j < k) { if (o.prices[j].beds == pr.beds) return #err(#invalid("prices")); j += 1 }; k += 1 };
      let id : OptionId = switch (o.id) {
        case (?n) { switch old { case (?r) { if (not Array.any(r.options, func(x : Option) : Bool { x.id == n })) return #err(#invalid("option")) }; case null return #err(#invalid("option")) };
          if (Array.any(out, func(x : Option) : Bool { x.id == n })) return #err(#invalid("option")); n };
        case null { let n = next; next += 1; n } };
      out := Array.concat(out, [{id; optionLabel = o.optionLabel; hotels = o.hotels; prices = o.prices; bedsMax = o.bedsMax}]) };
    #ok((out, next)) };
  // Lignes de places apres un changement de descriptif : une ligne encore citee n'est jamais touchee.
  func relines(old : [Line], options : [Option]) : [Line] {
    let ids = hotelIds(options); let now = Time.now();
    let kept = Array.map<Line, Line>(old, func(l : Line) : Line {
      let c = Array.any(ids, func(h : HotelId) : Bool { h == l.hotel });
      if (c == l.cited) l else if (c) ({l with places = 0; version = l.version + 1; updatedAt = now; cited = true}) else ({l with cited = false}) });
    let fresh = Array.filterMap<HotelId, Line>(ids, func(h : HotelId) : ?Line { if (Array.any(old, func(l : Line) : Bool { l.hotel == h })) null else ?{hotel = h; places = 0; version = 1; updatedAt = now; cited = true} });
    Array.concat(kept, fresh) };
  // Regles de publication (principe 7 du contrat). Verifiees a la publication, a la reprise, au deblocage et a toute modification d'une offre publiee.
  func publishable(r : OfferRow) : ?Error {
    switch (r.seller) {
      case (#agency _) { if (r.kind == #hajj and not sellerRow(r.seller).hajjApproved) return ?#hajjNotApproved };
      case (#provider p) { if (r.kind == #hajj) return ?#hajjNotApproved; let ?x = Map.get(providerRows, Nat.compare, p) else return ?#forbidden;
        if (not Array.any(x.rubrics, func(q : Rubric) : Bool { q == r.rubric })) return ?#forbidden } };
    if (r.options.size() == 0) return ?#invalid("options");
    if (r.kind == #hajj and (r.rubric != #package or r.tier == null)) return ?#invalid("hajj");   // forfait complet, ordinaire ou VIP
    if (r.rubric == #package and (r.departure == null or r.return_ == null)) return ?#invalid("dates");
    var low : Nat = AMOUNT_MAX;
    for (o in r.options.vals()) {
      if (o.prices.size() == 0) return ?#invalid("prices"); for (pr in o.prices.vals()) { if (pr.priceXaf < low) low := pr.priceXaf };
      if (r.kind == #hajj and o.hotels.size() != 2) return ?#invalid("hotels");   // une paire La Mecque et Medine par option (deux villes : controle de forme)
      if (r.rubric == #lodging and o.hotels.size() == 0) return ?#invalid("hotels");
      for (h in o.hotels.vals()) { let ?x = Map.get(hotels, Nat.compare, h) else return ?#invalid("hotel"); if (not x.active) return ?#invalid("hotel") } };
    switch (r.depositXaf) { case (?d) { if (d > low) return ?#invalid("deposit") }; case null {} };
    null };
  func toOffer(r : OfferRow) : Offer {
    {id = r.id; seller = r.seller; version = r.version; status = r.status; kind = r.kind; rubric = r.rubric; tier = r.tier; title = r.title; about = r.about;
     departure = r.departure; return_ = r.return_; depositXaf = r.depositXaf; options = r.options;
     places = Array.filterMap<Line, HotelPlaces>(r.lines, func(l : Line) : ?HotelPlaces { if (l.cited) ?{hotel = l.hotel; places = l.places; version = l.version; updatedAt = l.updatedAt} else null });
     blockedReason = r.blockedReason; createdAt = r.createdAt; updatedAt = r.updatedAt} };
  func offersOf(s : Seller) : [OfferRow] { Array.filter(Iter.toArray(Map.values(offers)), func(r : OfferRow) : Bool { r.seller == s }) };
  func put(r : OfferRow, who : Principal, what : Text) : Version { Map.add(offers, Nat.compare, r.id, r); changeSeq += 1; log(who, what, r.id); r.version };

  // ======================= Relecture du registre : visite libre, prix, nom et etat des vendeurs =======================
  func freshSnap() : ?Snap { switch snap { case (?s) { if (Time.now() - s.seenAt < FRESH_NS) ?s else null }; case null null } };
  func flag(ss : [RSetting], k : Text) : Bool { switch (Array.find(ss, func(x : RSetting) : Bool { x.key == k })) { case (?x) x.value == 1; case null false } };   // reglage absent : ferme
  func publishedAgencies() : [Nat] {
    var out : [Nat] = []; for (r in Map.values(offers)) { if (r.status == #published) { switch (r.seller) { case (#agency a) { if (not Array.any(out, func(x : Nat) : Bool { x == a })) out := Array.concat(out, [a]) }; case _ {} } } }; out };
  func refresh() : async () {
    var at : Time = Time.now();   // jamais plus tard que le depart de la relecture : une reponse tardive ne prolonge rien
    let ids = publishedAgencies(); var items : [RBrief] = [];
    try {
      let ss = await reg.settings(); var i = 0;
      label chunks loop {
        let n = if (ids.size() - i > 200) 200 else ids.size() - i : Nat;
        switch (await reg.agenciesBrief(Array.tabulate<Nat>(n, func(k : Nat) : Nat { ids[i + k] }))) {
          case (#ok r) { if (r.at < at) at := r.at; items := Array.concat(items, r.items) };
          case (#err _) { registryFailures += 1; return } };
        i += n; if (i >= ids.size()) break chunks };
      // Reponse arrivee dans le desordre : plus ancienne que l'etat en place, elle est ignoree.
      switch snap { case (?cur) { if (at <= cur.seenAt) return }; case null {} };
      let browseOpen = flag(ss, "public.browse"); let pricesShown = flag(ss, "public.prices");
      var changed = switch snap { case (?cur) cur.browseOpen != browseOpen or cur.pricesShown != pricesShown; case null true };
      if (Map.size(seen) != items.size()) changed := true;
      for (x in items.vals()) { switch (Map.get(seen, Nat.compare, x.id)) { case (?o) { if (o.name != x.name or o.state != x.state) changed := true }; case null changed := true } };
      Map.clear(seen); for (x in items.vals()) Map.add(seen, Nat.compare, x.id, {name = x.name; state = x.state});
      snap := ?{seenAt = at; browseOpen; pricesShown}; if (changed) snapGen += 1; registryFailures := 0;
      // Menage des resultats de hello() echus.
      let now = Time.now(); for ((p, k) in Map.toArray(known).vals()) { if (k.until <= now) ignore Map.delete(known, Principal.compare, p) }
    } catch (_) { registryFailures += 1 } };
  transient let _first = Timer.setTimer<system>(#seconds 0, refresh);
  transient let _every = Timer.recurringTimer<system>(#seconds REFRESH_S, refresh);
  func recognized(p : Principal) : Bool { if (anon(p)) return false; switch (Map.get(known, Principal.compare, p)) { case (?k) k.until > Time.now() and (k.account != null or k.admin); case null false } };
  // Porte de CHAQUE lecture publique : pas d'observation de moins de 60 secondes -> indisponible ; visite fermee et pas de compte reconnu -> « Inscrivez-vous ».
  func gate(caller : Principal) : {#ok : Bool; #err : Error} {
    let ?s = freshSnap() else return #err(#unavailable); let rec = recognized(caller);
    if (not s.browseOpen and not rec) return #err(#browseClosed);
    #ok(s.pricesShown or rec) };   // public.prices ferme : masques aux visiteurs, visibles d'un compte reconnu
  func visible(r : OfferRow) : ?Text {
    if (r.status != #published) return null;
    switch (r.seller) {
      case (#agency a) { let ?s = Map.get(seen, Nat.compare, a) else return null; if (s.state != #active) return null; if (r.kind == #hajj and not sellerRow(r.seller).hajjApproved) return null; ?s.name };
      case (#provider p) { let ?x = Map.get(providerRows, Nat.compare, p) else return null;
        if (not x.active or r.kind == #hajj or not Array.any(x.rubrics, func(q : Rubric) : Bool { q == r.rubric })) return null; ?x.name } } };
  func publicView(r : OfferRow, sellerName : Text, shown : Bool) : PublicOffer {
    var updatedAt = r.updatedAt; for (l in r.lines.vals()) { if (l.cited and l.updatedAt > updatedAt) updatedAt := l.updatedAt };
    let options = Array.map<Option, PublicOption>(r.options, func(o : Option) : PublicOption {
      var available : ?Nat = null;
      for (h in o.hotels.vals()) { let n : Nat = switch (Array.find(r.lines, func(l : Line) : Bool { l.cited and l.hotel == h })) { case (?l) l.places; case null 0 };
        available := switch available { case (?m) ?(if (n < m) n else m); case null ?n } };
      {id = o.id; optionLabel = o.optionLabel; hotels = o.hotels; bedsMax = o.bedsMax; prices = if shown ?o.prices else null; available; full = available == ?0} });
    {id = r.id; version = r.version; seller = r.seller; sellerName; kind = r.kind; rubric = r.rubric; tier = r.tier; title = r.title; about = r.about;
     departure = r.departure; return_ = r.return_; pricesShown = shown; depositXaf = if shown r.depositXaf else null; options;
     full = options.size() > 0 and Array.all(options, func(o : PublicOption) : Bool { o.full }); updatedAt} };
  func hotelPublic(hotel : HotelId) : Bool { cites(hotel, func(r : OfferRow) : Bool { visible(r) != null }) };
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
  // Blocage par la plateforme : l'offre disparait du catalogue ; le vendeur ne peut ni la publier ni la reprendre. Le motif est garde et montre au vendeur.
  public shared ({caller}) func blockOffer(offer : OfferId, expected : Version, reason : Text) : async Result<Version> {
    if (not okText(reason, 500)) return #err(#invalid("reason"));
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound); if (r.version != expected) return #err(#stale);
    if (r.status == #blocked) return #err(#invalid("status"));
    #ok(put({r with status = #blocked; before = ?r.status; blockedReason = ?reason; version = r.version + 1; updatedAt = Time.now()}, caller, "offer.blocked")) };
  // Deblocage : l'offre retrouve son etat d'avant. Si elle etait publiee et ne remplit plus les regles de publication, elle revient « suspendue ».
  public shared ({caller}) func unblockOffer(offer : OfferId, expected : Version) : async Result<Version> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound); if (r.version != expected) return #err(#stale);
    if (r.status != #blocked) return #err(#invalid("status"));
    let back : OfferStatus = switch (r.before) { case (?#published) { if (publishable(r) == null) #published else #suspended }; case (?s) s; case null #suspended };
    #ok(put({r with status = back; before = null; blockedReason = null; version = r.version + 1; updatedAt = Time.now()}, caller, "offer.unblocked")) };
  public shared ({caller}) func setSetting(key : Text, expected : Version, value : Nat) : async Result<Version> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?d = settingDef(key) else return #err(#notFound); if (value < d.1 or value > d.2) return #err(#invalid("value"));
    let cur : Version = switch (Map.get(settingRows, Text.compare, key)) { case (?r) r.version; case null 0 }; if (cur != expected) return #err(#stale);
    Map.add(settingRows, Text.compare, key, {value; version = cur + 1}); changeSeq += 1; log(caller, "setting." # key, value); #ok(cur + 1) };
  public shared ({caller}) func adminOffers(filter : AdminOfferFilter, offset : Nat, limit : Nat) : async Result<Page<Offer>> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let all = Array.filter(Iter.toArray(Map.values(offers)), func(r : OfferRow) : Bool {
      (switch (filter.status) { case (?s) r.status == s; case null true }) and (switch (filter.seller) { case (?s) r.seller == s; case null true }) });
    #ok({items = Array.map<OfferRow, Offer>(page(all, offset, limit), toOffer); total = all.size(); anchor = changeSeq}) };
  public shared ({caller}) func providers(offset : Nat, limit : Nat) : async Result<Page<Provider>> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let all = Iter.toArray(Map.values(providerRows)); #ok({items = page(all, offset, limit); total = all.size(); anchor = changeSeq}) };
  public shared ({caller}) func status() : async Result<Status> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let (registrySeenAt, browseOpen, pricesShown) : (Time, Bool, Bool) = switch snap { case (?s) (s.seenAt, s.browseOpen, s.pricesShown); case null (0, false, false) };
    // registryFailures : relectures en echec de suite ; a partir de trois, alerte technique. registryFresh : une observation de moins de 60 secondes existe.
    #ok({offers = Map.size(offers); hotels = Map.size(hotels); providers = Map.size(providerRows); photoBytes; events = events.size(); eventsMax = MAX_EVENTS; unlogged; registryFailures; registrySeenAt; registryFresh = freshSnap() != null; browseOpen; pricesShown}) };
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
    if (input.city != h.city and cites(hotel, func(_ : OfferRow) : Bool { true })) return #err(#invalid("city"));   // une paire Hajj ne doit pas se defaire par la fiche de l'hotel
    let n = shape(h.id, h.seller, h.version + 1, input, h.photos, h.active); Map.add(hotels, Nat.compare, hotel, n); changeSeq += 1; log(caller, "hotel.updated", hotel); #ok(n.version) };
  public shared ({caller}) func setHotelActive(hotel : HotelId, expected : Version, active : Bool) : async Result<Version> {
    let ?h0 = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound);
    switch (await* asSeller(caller, h0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound); if (h.version != expected) return #err(#stale);
    if (not active and cites(hotel, func(r : OfferRow) : Bool { r.status == #published })) return #err(#invalid("inUse"));   // retirer d'abord l'offre publiee qui le cite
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
  // Une offre nait en brouillon, sans aucune place : le vendeur regle ses places lui-meme (setPlaces).
  public shared ({caller}) func createOffer(seller : Seller, key : Text, input : OfferInput) : async Result<OfferId> {
    if (not okText(key, 64)) return #err(#invalid("key")); switch (checkOffer(seller, input, null)) { case (#err e) return #err(e); case (#ok _) {} };
    switch (await* asSeller(caller, seller, #createDraft)) { case (?e) return #err(e); case null {} };
    let digest = to_candid (input);
    switch (replay(seller, "offer", key, digest)) { case (#same id) return #ok(id); case (#conflict) return #err(#conflict); case (#fresh) {} };
    let (options, nextOption) = switch (checkOffer(seller, input, null)) { case (#err e) return #err(e); case (#ok v) v };   // refait apres l'attente
    if (offersOf(seller).size() >= setting("offers.perSeller")) return #err(#limit);
    let id = nextOffer; nextOffer += 1; let now = Time.now();
    ignore put({id; seller; version = 1; status = #draft; before = null; kind = input.kind; rubric = input.rubric; tier = input.tier; title = input.title; about = input.about;
      departure = input.departure; return_ = input.return_; depositXaf = input.depositXaf; options; lines = relines([], options); nextOption; blockedReason = null; createdAt = now; updatedAt = now}, caller, "offer.created");
    remember(seller, "offer", key, digest, id); #ok(id) };
  // Modifier le descriptif ne touche jamais les places d'un hotel encore cite. Une offre publiee doit rester publiable ; une offre bloquee reste bloquee.
  public shared ({caller}) func updateOffer(offer : OfferId, expected : Version, input : OfferInput) : async Result<Version> {
    let ?r0 = Map.get(offers, Nat.compare, offer) else return #err(#notFound);
    switch (await* asSeller(caller, r0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound); if (r.version != expected) return #err(#stale);   // relu apres l'attente
    let (options, nextOption) = switch (checkOffer(r.seller, input, ?r)) { case (#err e) return #err(e); case (#ok v) v };
    let n : OfferRow = {r with kind = input.kind; rubric = input.rubric; tier = input.tier; title = input.title; about = input.about; departure = input.departure; return_ = input.return_;
      depositXaf = input.depositXaf; options; lines = relines(r.lines, options); nextOption; version = r.version + 1; updatedAt = Time.now()};
    if (n.status == #published) { switch (publishable(n)) { case (?e) return #err(e); case null {} } };
    #ok(put(n, caller, "offer.updated")) };
  func move(caller : Principal, offer : OfferId, expected : Version, op : ROperation, from : OfferStatus, to : OfferStatus, what : Text) : async* Result<Version> {
    let ?r0 = Map.get(offers, Nat.compare, offer) else return #err(#notFound);
    switch (await* asSeller(caller, r0.seller, op)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound); if (r.version != expected) return #err(#stale);   // relu apres l'attente
    if (r.status != from) return #err(#invalid("status"));
    if (to == #published) { switch (publishable(r)) { case (?e) return #err(e); case null {} } };
    let v = put({r with status = to; version = r.version + 1; updatedAt = Time.now()}, caller, what);
    // Premiere offre publiee d'une agence : relecture immediate du registre, pour que son nom et son etat soient connus sans attendre.
    if (to == #published) { switch (r.seller) { case (#agency a) { if (Map.get(seen, Nat.compare, a) == null) ignore Timer.setTimer<system>(#seconds 0, refresh) }; case _ {} } };
    #ok(v) };
  public shared ({caller}) func publishOffer(offer : OfferId, expected : Version) : async Result<Version> { await* move(caller, offer, expected, #publishOffer, #draft, #published, "offer.published") };
  // Retrait par le vendeur : possible meme quand l'agence est suspendue (annexe A2), pour la direction et le commercial.
  public shared ({caller}) func suspendOffer(offer : OfferId, expected : Version) : async Result<Version> { await* move(caller, offer, expected, #suspendOffer, #published, #suspended, "offer.suspended") };
  public shared ({caller}) func resumeOffer(offer : OfferId, expected : Version) : async Result<Version> { await* move(caller, offer, expected, #resumeOffer, #suspended, #published, "offer.resumed") };
  // Places d'un hotel d'une offre : le vendeur les augmente ou les diminue lui-meme. La version est celle de la ligne, pas celle de l'offre.
  public shared ({caller}) func setPlaces(offer : OfferId, hotel : HotelId, expected : Version, places : Nat) : async Result<Version> {
    if (places > setting("places.max")) return #err(#invalid("places"));
    let ?r0 = Map.get(offers, Nat.compare, offer) else return #err(#notFound);
    switch (await* asSeller(caller, r0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound);
    let ?l = Array.find(r.lines, func(x : Line) : Bool { x.cited and x.hotel == hotel }) else return #err(#notFound); if (l.version != expected) return #err(#stale);
    let nl = {l with places; version = l.version + 1; updatedAt = Time.now()};
    ignore put({r with lines = Array.map<Line, Line>(r.lines, func(x : Line) : Line { if (x.hotel == hotel) nl else x })}, caller, "offer.places"); #ok(nl.version) };
  // Lectures du vendeur : droit verifie au registre a chaque appel.
  public shared ({caller}) func sellerSheet(seller : Seller) : async Result<SellerSheet> {
    switch (await* asSeller(caller, seller, #readOffers)) { case (?e) return #err(e); case null {} }; let r = sellerRow(seller);
    let name : Text = switch seller { case (#provider p) { switch (Map.get(providerRows, Nat.compare, p)) { case (?x) x.name; case null "" } }; case (#agency a) { switch (Map.get(seen, Nat.compare, a)) { case (?x) x.name; case null "" } } };
    let rubrics : [Rubric] = switch seller { case (#provider p) { switch (Map.get(providerRows, Nat.compare, p)) { case (?x) x.rubrics; case null [] } }; case (#agency _) [#package, #ticket, #lodging, #visa, #transport] };
    #ok({profile = {seller; name; hajjApproved = r.hajjApproved; rubrics; active = r.active}; paymentInfo = r.paymentInfo; version = r.version; hajjVersion = r.hajjVersion}) };
  public shared ({caller}) func sellerOffers(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<Offer>> {
    switch (await* asSeller(caller, seller, #readOffers)) { case (?e) return #err(e); case null {} };
    let all = offersOf(seller); #ok({items = Array.map<OfferRow, Offer>(page(all, offset, limit), toOffer); total = all.size(); anchor = changeSeq}) };
  public shared ({caller}) func sellerHotels(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<Hotel>> {
    switch (await* asSeller(caller, seller, #readOffers)) { case (?e) return #err(e); case null {} };
    let all = hotelsOf(seller); #ok({items = page(all, offset, limit); total = all.size(); anchor = changeSeq}) };
  // Liste breve, ouverte meme sous suspension (droit safetyRead) : de quoi retirer une offre, rien de plus.
  public shared ({caller}) func sellerOffersBrief(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<OfferBrief>> {
    switch (await* asSeller(caller, seller, #safetyRead)) { case (?e) return #err(e); case null {} };
    let all = offersOf(seller); #ok({items = Array.map<OfferRow, OfferBrief>(page(all, offset, limit), func(r : OfferRow) : OfferBrief { {id = r.id; title = r.title; status = r.status; version = r.version} }); total = all.size(); anchor = changeSeq}) };
  public shared ({caller}) func sellerHotelPhoto(hotel : HotelId, index : Nat) : async Result<{mime : Text; data : Blob}> {
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound);
    switch (await* asSeller(caller, h.seller, #readOffers)) { case (?e) return #err(e); case null {} };
    let cur : [Photo] = switch (Map.get(photos, Nat.compare, hotel)) { case (?p) p; case null [] }; if (index >= cur.size()) return #err(#notFound); #ok(cur[index]) };
  // Qui suis-je pour Commerce ? Le registre repond pour l'appelant reel ; le resultat vaut 60 secondes et ouvre les lectures publiques quand la visite est fermee.
  public shared ({caller}) func hello() : async Result<Hello> {
    let now = Time.now();
    if (anon(caller)) { let ?s = freshSnap() else return #err(#unavailable); return #ok({account = null; admin = false; browseOpen = s.browseOpen; validUntil = s.seenAt + FRESH_NS}) };
    switch (Map.get(known, Principal.compare, caller)) { case (?k) { if (k.until > now) return #ok({account = k.account; admin = k.admin; browseOpen = k.browseOpen; validUntil = k.until}) }; case null {} };
    try {
      let fa = reg.accountOf(caller); let fb = reg.isAdmin(caller); let fs = reg.settings();
      let ra = await fa; let rb = await fb; let ss = await fs;
      let account : ?AccountId = switch ra { case (#ok a) a; case (#err e) return #err(mapErr(e)) };
      let admin : Bool = switch rb { case (#ok b) b; case (#err e) return #err(mapErr(e)) };
      let k : Known = {account; admin; browseOpen = flag(ss, "public.browse"); until = now + FRESH_NS};   // compte depuis le depart de l'appel
      // Seul un appelant reconnu (compte ou proprietaire) est retenu : des cles sans compte ne peuvent pas remplir la table.
      if (account != null or admin) { if (Map.size(known) < KNOWN_MAX or Map.containsKey(known, Principal.compare, caller)) Map.add(known, Principal.compare, caller, k) };
      #ok({account; admin; browseOpen = k.browseOpen; validUntil = k.until})
    } catch (_) { #err(#registry) } };
  // ======================= Lectures publiques rapides =======================
  public query ({caller}) func publicOffers(filter : OfferFilter, offset : Nat, limit : Nat) : async Result<Page<PublicOffer>> {
    let shown = switch (gate(caller)) { case (#err e) return #err(e); case (#ok v) v };
    let all = Array.reverse(Array.filterMap<OfferRow, PublicOffer>(Iter.toArray(Map.values(offers)), func(r : OfferRow) : ?PublicOffer {   // les plus recentes d'abord
      let ?name = visible(r) else return null;
      switch (filter.kind) { case (?k) { if (r.kind != k) return null }; case null {} }; switch (filter.rubric) { case (?q) { if (r.rubric != q) return null }; case null {} };
      switch (filter.seller) { case (?s) { if (r.seller != s) return null }; case null {} };
      switch (filter.city) { case (?c) { if (not Array.any(hotelIds(r.options), func(h : HotelId) : Bool { switch (Map.get(hotels, Nat.compare, h)) { case (?x) x.city == c; case null false } })) return null }; case null {} };
      ?publicView(r, name, shown) }));
    #ok({items = page(all, offset, limit); total = all.size(); anchor = changeSeq + snapGen}) };
  public query ({caller}) func publicOffer(offer : OfferId) : async Result<PublicOffer> {
    let shown = switch (gate(caller)) { case (#err e) return #err(e); case (#ok v) v };
    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound); let ?name = visible(r) else return #err(#notFound); #ok(publicView(r, name, shown)) };
  // Un hotel n'est public que s'il est cite par une offre visible au catalogue.
  public query ({caller}) func publicHotel(hotel : HotelId) : async Result<Hotel> {
    switch (gate(caller)) { case (#err e) return #err(e); case (#ok _) {} };
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound); if (not hotelPublic(hotel)) return #err(#notFound); #ok(h) };
  public query ({caller}) func hotelPhoto(hotel : HotelId, index : Nat) : async Result<{mime : Text; data : Blob}> {
    switch (gate(caller)) { case (#err e) return #err(e); case (#ok _) {} }; if (not hotelPublic(hotel)) return #err(#notFound);
    let cur : [Photo] = switch (Map.get(photos, Nat.compare, hotel)) { case (?p) p; case null [] }; if (index >= cur.size()) return #err(#notFound); #ok(cur[index]) };
  // Profil public d'un vendeur : jamais les moyens de paiement. Une agence n'y figure que si elle a une offre publiee et qu'elle est active au registre.
  public query ({caller}) func sellerProfile(seller : Seller) : async Result<SellerProfile> {
    switch (gate(caller)) { case (#err e) return #err(e); case (#ok _) {} };
    switch seller {
      case (#agency a) { let ?s = Map.get(seen, Nat.compare, a) else return #err(#notFound); if (s.state != #active) return #err(#notFound);
        #ok({seller; name = s.name; hajjApproved = sellerRow(seller).hajjApproved; rubrics = [#package, #ticket, #lodging, #visa, #transport]; active = true}) };
      case (#provider p) { let ?x = Map.get(providerRows, Nat.compare, p) else return #err(#notFound); if (not x.active) return #err(#notFound);
        #ok({seller; name = x.name; hajjApproved = false; rubrics = x.rubrics; active = true}) } } };
  // Reglages et limites de Commerce seulement : aucune donnee d'agence, de compte ni d'etat du registre.
  public query func settings() : async [Setting] {
    Array.map<(Text, Nat, Nat, Nat), Setting>(SETTINGS, func(d : (Text, Nat, Nat, Nat)) : Setting {
      let (value, version) : (Nat, Version) = switch (Map.get(settingRows, Text.compare, d.0)) { case (?r) (r.value, r.version); case null (d.3, 0) };
      {key = d.0; value; min = d.1; max = d.2; default = d.3; version} }) };
};
