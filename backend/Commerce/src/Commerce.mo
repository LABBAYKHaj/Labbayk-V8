// LABBAYK V8 — service Commerce, tranche 2. Lot 1 : contrat gele contrat/Commerce-lot1.did (version 3). Lot 2 (reservation) : PROJET, contrat/Commerce-lot2.did, non gele.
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
import Nat8 "mo:core/Nat8";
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


  // =============================== LOT 2 : reservation (annexe A12) ===============================
  public type ReservationId = Nat;
  // LOT 2 : erreurs des methodes de reservation = celles du lot 1, plus « full ». Le type Error du lot 1 reste celui de la version 3.
  public type BookingError = {#unauthenticated; #forbidden; #notFound; #invalid : Text; #stale; #conflict; #limit; #suspended; #notOperational; #unavailable; #registry; #browseClosed; #hajjNotApproved;
    #full };          // plus assez de places pour CETTE demande (« Complet » pour ce nombre de voyageurs)
  public type BookingResult<T> = {#ok : T; #err : BookingError};
  public type ReservationStatus = {#reserved; #sold; #cancelled};      // trois etats seulement
  public type Gender = {#man; #woman};
  public type Traveler = {name : Text; gender : Gender};
  // Ce que le pelerin envoie. Aucune quantite de places : elle se deduit du nombre de voyageurs.
  public type ReserveInput = {
    offer : OfferId; option : OptionId;
    offerVersion : Version;  // version de l'offre que le pelerin a vue : si elle a change, la demande est refusee (stale) et il relit
    beds : ?Nat8;            // le prix choisi dans l'option : type de chambre, ou null pour le prix unique
    travelers : [Traveler];  // 1 a 10 (reglage) ; le premier est le responsable
    couples : Nat8;          // information : nombre de couples maries, loges en chambre de 2
    contact : Text;          // numero WhatsApp ou telephone a joindre, montre a l'agence
    note : Text };
  // Photographie prise a la reservation : le bon et la confirmation ne changent pas si le vendeur modifie ensuite son offre.
  public type Snapshot = {
    sellerName : Text; offerTitle : Text; kind : Kind; rubric : Rubric; tier : ?Tier; optionLabel : Text;
    hotelNames : [Text]; departure : ?Day; return_ : ?Day;
    unitPriceXaf : Nat; totalXaf : Nat;
    depositXaf : ?Nat;       // acompte demande PAR PERSONNE
    depositTotalXaf : ?Nat;  // acompte pour tous les voyageurs de la reservation
    paymentInfo : Text };    // moyens de paiement du vendeur au moment de la reservation
  public type Reservation = {
    id : ReservationId;
    code : Text;             // numero imprime sur les deux PDF, verifiable par tous
    seller : Seller; offer : OfferId; option : OptionId; account : AccountId;
    status : ReservationStatus; version : Version;
    beds : ?Nat8; travelers : [Traveler]; couples : Nat8; contact : Text; note : Text;
    hotels : [HotelId];      // hotels de l'option au moment de la reservation : ce sont eux, et eux seuls, qui seront debites a « Vendu »
    snapshot : Snapshot;
    declaredPaidAt : ?Time; paymentRef : ?Text; hasProof : Bool;   // « J'ai paye », facultatif ; ne change ni l'etat ni les places
    soldAt : ?Time; paidXaf : ?Nat;                                 // saisi par le vendeur a « Vendu »
    cancelledAt : ?Time; cancelledBySeller : ?Bool; cancelReason : ?Text;
    placeAlertAt : ?Time;    // « Vendu » a ete refuse faute de places : signal durable, visible du pelerin et du vendeur
    placesCheckAt : ?Time;   // vente annulee dont un hotel debite n'a pas pu etre recredite (retire de l'offre, ou remis depuis) : « places a verifier »
    claim : ?Claim;          // reclamation ouverte par le pelerin : elle seule ouvre la lecture au proprietaire
    createdAt : Time; updatedAt : Time };
  // Le texte n'est rendu qu'au pelerin et au proprietaire ; le vendeur recoit la date et un texte vide.
  public type Claim = {at : Time; text : Text};
  public type ClaimBrief = {reservation : ReservationId; code : Text; seller : Seller; at : Time};
  public type ReservationFilter = {status : ?ReservationStatus; offer : ?OfferId};
  // Verification publique d'un numero : le strict necessaire, aucun nom, aucun contact, aucun montant.
  public type Verification = {code : Text; status : ReservationStatus; travelers : Nat; soldAt : ?Time;
    sellerName : ?Text; offerTitle : ?Text};   // absents pour un appelant sans compte quand la visite libre est fermee (ou inconnue) : reponse reduite
  public type Proof = {mime : Text; data : Blob};

  // ======================= Registre : seule source des comptes, des droits et de l'administrateur =======================
  type RError = {#recoveryRequired; #conflict; #expired; #notOperational; #invalid : Text; #forbidden; #limit; #alreadyLinked; #stale; #notFound; #unauthenticated; #policyRequired; #suspended; #unavailable};
  type RResult<T> = {#ok : T; #err : RError};
  type ROperation = {#createDraft; #editOffer; #publishOffer; #suspendOffer; #resumeOffer; #readOffers; #safetyRead; #manageTeam; #readRequests; #decideRequest; #cancelRequest};
  type RDecision = {allowed : Bool; blockedBy : ?RError; decidedAt : Int; stateSeq : Nat; validUntil : Int};
  type RAgencyState = {#active; #closed; #expired; #pending; #suspended};
  type RBrief = {id : Nat; name : Text; state : RAgencyState; seq : Nat};
  type RSetting = {key : Text; value : Nat; min : Nat; max : Nat; default : Nat};
  type Registry = actor {
    decide : shared query (Nat, Principal, ROperation) -> async RResult<RDecision>;
    accountOf : shared query Principal -> async RResult<?Nat>;
    isAdmin : shared query Principal -> async RResult<Bool>;
    accountsExist : shared query [Nat] -> async RResult<[Bool]>;
    agenciesBrief : shared query [Nat] -> async RResult<{changeSeq : Nat; at : Int; items : [RBrief]}>;
    settings : shared query () -> async [RSetting];
  };
  transient let reg : Registry = actor (Principal.toText(registry));

  // ======================= Etat =======================
  type Photo = {mime : Text; data : Blob};
  // paymentBy, paymentAt : auteur et date de la valeur en vigueur des moyens de paiement, gardes AVEC la fiche : ils ne dependent pas de la place au journal.
  type SellerRow = {paymentInfo : Text; version : Version; hajjApproved : Bool; hajjVersion : Version; paymentBy : ?Principal; paymentAt : Time};
  type KeyRow = {content : Blob; id : Nat};   // content : le contenu encode en Candid, compare octet pour octet (ce n'est pas une empreinte)
  type Event = {at : Time; who : Principal; what : Text; subject : Nat; sensitive : Bool};
  var nextHotel : Nat = 1; var changeSeq : Nat = 0;
  let hotels = Map.empty<Nat, Hotel>();
  let photos = Map.empty<Nat, [Photo]>();
  let sellers = Map.empty<Text, SellerRow>();
  let providerRows = Map.empty<Nat, Provider>();
  let keys = Map.empty<Text, KeyRow>();
  let settingRows = Map.empty<Text, {value : Nat; version : Version}>();
  // Ligne de places par (offre, hotel). cited = faux : l'hotel n'est plus cite par l'offre ; la ligne est gardee pour que sa version ne recule jamais.
  type Line = {hotel : HotelId; places : Nat; version : Version; updatedAt : Time; cited : Bool};
  type OfferRow = {id : OfferId; seller : Seller; version : Version; status : OfferStatus; kind : Kind; rubric : Rubric; tier : ?Tier;
    title : Text; about : Text; departure : ?Day; return_ : ?Day; depositXaf : ?Nat; options : [Option]; lines : [Line]; nextOption : Nat;
    blockedReason : ?Text; createdAt : Time; updatedAt : Time};
  var nextOffer : Nat = 1;
  // ----- Lot 2 : reservations, preuves de paiement, numeros publics -----
  var nextReservation : Nat = 1; var proofBytes : Nat = 0;
  let lineGen = Map.empty<Text, Nat>();   // periode de la ligne (offre, hotel) : +1 chaque fois que l'hotel, retire, est remis dans l'offre
  func lineKey(offer : OfferId, hotel : HotelId) : Text { Nat.toText(offer) # "/" # Nat.toText(hotel) };
  func genOf(offer : OfferId, hotel : HotelId) : Nat { switch (Map.get(lineGen, Text.compare, lineKey(offer, hotel))) { case (?g) g; case null 0 } };
  let reservations = Map.empty<Nat, Reservation>();
  let proofs = Map.empty<Nat, Proof>();
  let codeIndex = Map.empty<Text, Nat>();
  let offers = Map.empty<Nat, OfferRow>();
  // Observation du registre, datee du moment ou le registre l'a vue (jamais du moment ou la reponse est arrivee).
  type Seen = {name : Text; state : RAgencyState};
  type Snap = {seenAt : Time; browseOpen : Bool; pricesShown : Bool};
  var snap : ?Snap = null; var snapGen : Nat = 0;
  let seen = Map.empty<Nat, Seen>();
  // Resultat de hello(), lie a l'appelant, avec sa propre duree.
  type Known = {account : ?AccountId; admin : Bool; browseOpen : Bool; until : Time};
  let known = Map.empty<Principal, Known>();
  // Appels hello() EN VOL, par appelant : combien, et le depart de la derniere reponse deja traitee (et si elle reconnaissait l'appelant).
  // Une reponse partie AVANT une reponse deja traitee du meme appelant est ecartee : elle ne peut ni retablir une reconnaissance que le registre
  // vient de retirer, ni etre rendue. La ligne disparait quand le dernier appel en vol sort, quelle que soit la sortie : rien de durable sur les inconnus.
  type Flight = {count : Nat; doneStart : Time; donePositive : Bool};
  transient let flights = Map.empty<Principal, Flight>();
  // Journal : une ligne par evenement, rangee par numero d'ordre ; une ecriture n'en recopie aucune autre. Deux quotas SEPARES :
  // les evenements ordinaires (hotels, offres, places : frequents, a la main des vendeurs) ont le leur ; les evenements sensibles
  // (moyens de paiement, agrement Hajj, prestataire, blocage et deblocage, reglage) ont une reserve que les ordinaires ne peuvent pas entamer.
  // La reserve sensible a elle-meme deux budgets SEPARES : celui des moyens de paiement (a la main des vendeurs) et celui de l'administration,
  // pour qu'aucun vendeur ne puisse priver le proprietaire de ses traces. Decision du proprietaire (31 decembre 2026, 23 h 57) : une action qui
  // EXIGE une trace est refusee (unavailable) si la trace ne peut pas etre ecrite ; la trace est inscrite AVANT la modification, dans la meme etape,
  // sans attente entre les deux. Un RETRAIT de surete (retirer une offre, bloquer, retirer un agrement, desactiver) n'est jamais empeche :
  // il passe, et l'omission est comptee. Alerte du proprietaire : unlogged (lu par status) augmente a chaque refus et a chaque omission ;
  // ce compteur ne depend d'aucune place libre.
  let payDays = Map.empty<Text, (Int, Nat)>();   // par vendeur : (jour, changements des moyens de paiement ce jour-la)
  let journal = Map.empty<Nat, Event>(); var nextEvent : Nat = 0; var ordinaryEvents : Nat = 0; var sensitiveEvents : Nat = 0; var paymentEvents : Nat = 0; var readEvents : Nat = 0;
  var unlogged : Nat = 0; var registryFailures : Nat = 0; var photoBytes : Nat = 0;
  transient let MAX_EVENTS : Nat = 20_000; transient let MAX_SENSITIVE : Nat = 5_000; transient let MAX_PAYMENT : Nat = 20_000; transient let PAGE_MAX : Nat = 50;
  transient let MAX_READS : Nat = 20_000;   // lot 2 : budget des LECTURES du proprietaire, separe des trois autres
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
    ("places.max", 1, 1_000_000, 10_000),
    ("payment.changesPerDay", 1, 100, 5),        // changements des moyens de paiement par vendeur et par jour
    ("photoBytes.perSeller", 1_000_000, 2_000_000_000, 30_000_000),   // poids total des photos d'un vendeur
    ("photoBytes.total", 1_000_000, 20_000_000_000, 500_000_000),
    ("travelers.max", 1, 50, 10),                                     // lot 2 : voyageurs par reservation
    ("reservations.openPerAccount", 1, 100, 5),                        // lot 2 : demandes « Reserve » ouvertes par personne
    ("reservations.perDay", 1, 100, 10),                                // lot 2, R1 : demandes creees par personne et par jour
    ("reservation.paymentEdits", 1, 20, 5),                            // lot 2, R2 : corrections de reference et depots de photo par reservation
    ("proofBytes.perAccount", 100_000, 1_000_000_000, 10_000_000),      // lot 2, R3 : poids des preuves par personne
    ("proofBytes.total", 1_000_000, 20_000_000_000, 500_000_000),      // lot 2 : poids total des preuves de paiement
     // poids total des photos du service        // plus grand nombre de places accepte pour un hotel d'une offre
  ];
  func settingDef(k : Text) : ?(Text, Nat, Nat, Nat) { Array.find(SETTINGS, func(s : (Text, Nat, Nat, Nat)) : Bool { s.0 == k }) };
  func setting(k : Text) : Nat { switch (Map.get(settingRows, Text.compare, k)) { case (?r) r.value; case null { switch (settingDef(k)) { case (?d) d.3; case null 0 } } } };
  func record(who : Principal, what : Text, subject : Nat, sensitive : Bool) {
    if (if sensitive sensitiveEvents >= MAX_SENSITIVE else ordinaryEvents >= MAX_EVENTS) { unlogged += 1; return };
    Map.add(journal, Nat.compare, nextEvent, {at = Time.now(); who; what; subject; sensitive}); nextEvent += 1;
    if sensitive sensitiveEvents += 1 else ordinaryEvents += 1 };
  func log(who : Principal, what : Text, subject : Nat) { record(who, what, subject, false) };
  func logSensitive(who : Principal, what : Text, subject : Nat) { record(who, what, subject, true) };
  // Trace OBLIGATOIRE : ecrite, ou l'action est refusee par l'appelant. payment : budget des moyens de paiement ; sinon budget de l'administration.
  func logMust(who : Principal, what : Text, subject : Nat, payment : Bool) : Bool {
    if (if payment paymentEvents >= MAX_PAYMENT else sensitiveEvents >= MAX_SENSITIVE) { unlogged += 1; return false };
    Map.add(journal, Nat.compare, nextEvent, {at = Time.now(); who; what; subject; sensitive = true}); nextEvent += 1;
    if payment paymentEvents += 1 else sensitiveEvents += 1; true };
  // Trace OBLIGATOIRE d'une LECTURE du proprietaire (liste des reclamations, dossier, preuve) : quatrieme budget, a part. Lire ne peut donc pas
  // priver le proprietaire de ses actes (regler, agreer, bloquer, debloquer), et ses actes ne peuvent pas le priver de lire. Plein : la lecture est refusee.
  func logRead(who : Principal, what : Text, subject : Nat) : Bool {
    if (readEvents < MAX_READS) { Map.add(journal, Nat.compare, nextEvent, {at = Time.now(); who; what; subject; sensitive = true}); nextEvent += 1; readEvents += 1; return true };
    unlogged += 1; false };
  transient let DAY_NS : Int = 86_400_000_000_000;
  func anon(p : Principal) : Bool { Principal.isAnonymous(p) };
  func okText(t : Text, max : Nat) : Bool { t.size() > 0 and t.size() <= max };
  func sellerKey(s : Seller) : Text { switch s { case (#agency a) "a" # Nat.toText(a); case (#provider p) "p" # Nat.toText(p) } };
  func sellerRow(s : Seller) : SellerRow { switch (Map.get(sellers, Text.compare, sellerKey(s))) { case (?r) r; case null ({paymentInfo = ""; version = 0; hajjApproved = false; hajjVersion = 0; paymentBy = null; paymentAt = 0}) } };
  func page<T>(xs : [T], offset : Nat, limit : Nat) : [T] { let n = xs.size(); if (offset >= n) return []; let l = if (limit == 0 or limit > PAGE_MAX) PAGE_MAX else limit; let end = if (offset + l > n) n else offset + l; Array.tabulate<T>(end - offset, func(i : Nat) : T { xs[offset + i] }) };

  // ======================= Filtre d'entree : avant toute acceptation, donc avant tout cout pour le service =======================
  // Un message accepte est paye par le service a l'octet, meme s'il est refuse ensuite. Sans ce filtre, un inconnu, meme anonyme, fait payer
  // pres de 4 milliards de cycles par message de 1,9 Mo (mesure sous PocketIC, 31 decembre 2026). Ce filtre ne remplace aucun controle de droit :
  // il ne s'applique qu'aux messages venus de l'exterieur, et chaque methode refait ses propres controles.
  transient let ARG_SMALL : Nat = 8_192; transient let ARG_OFFER : Nat = 65_536; transient let ARG_PHOTO_EXTRA : Nat = 1_024;
  // reserve : la plus grande demande VALIDE, ecrite en Candid avec des signes de 4 octets. Les limites de texte comptent des signes, le filtre des octets :
  // par voyageur 80 signes (320 octets), 2 de longueur, 1 de genre, soit 323, arrondi a 324 ; 50 voyageurs au plus (maximum du reglage travelers.max) ;
  // le reste (en-tete et table des types, cle de 64 signes, contact de 40, note de 500, nombres) tient en 3 072 octets. La borne ne depend pas du reglage
  // en vigueur : un rejeu deja enregistre reste servi apres une baisse du reglage.
  transient let ARG_RESERVE : Nat = 3_072 + 50 * 324;
  system func inspect({caller : Principal; arg : Blob; msg : {#reserve : Any; #declarePaid : Any; #setProof : Any; #removeProof : Any; #myReservations : Any; #myReservation : Any; #cancelReservation : Any; #sellerReservations : Any; #markSold : Any; #proof : Any; #openClaim : Any; #claims : Any; #claimReservation : Any; #verifyReservation : Any; #addHotelPhoto : Any; #adminOffers : Any; #blockOffer : Any; #createHotel : Any; #createOffer : Any; #hello : Any; #hotelPhoto : Any; #providers : Any; #publicHotel : Any; #publicOffer : Any; #publicOffers : Any; #publishOffer : Any; #removeHotelPhoto : Any; #resumeOffer : Any; #sellerHotelPhoto : Any; #sellerHotels : Any; #sellerOffers : Any; #sellerOffersBrief : Any; #sellerProfile : Any; #sellerSheet : Any; #setHajjApproved : Any; #setHotelActive : Any; #setPaymentInfo : Any; #setPlaces : Any; #setProvider : Any; #setSetting : Any; #settings : Any; #status : Any; #suspendOffer : Any; #unblockOffer : Any; #updateHotel : Any; #updateOffer : Any}}) : Bool {
    switch msg {
      // Lectures ouvertes au visiteur, et hello() : l'anonyme y est admis.
      case (#hotelPhoto _ or #publicHotel _ or #publicOffer _ or #publicOffers _ or #sellerProfile _ or #settings _ or #hello _ or #verifyReservation _) arg.size() <= ARG_SMALL;
      case (#addHotelPhoto _ or #setProof _) not anon(caller) and arg.size() <= setting("photo.maxBytes") + ARG_PHOTO_EXTRA;
      case (#createOffer _ or #updateOffer _) not anon(caller) and arg.size() <= ARG_OFFER;
      case (#reserve _) not anon(caller) and arg.size() <= ARG_RESERVE;
      case _ not anon(caller) and arg.size() <= ARG_SMALL } };

  // ======================= Controles aupres du registre : jamais d'identite recue en argument =======================
  func mapErr(e : RError) : Error { switch e { case (#suspended) #suspended; case (#notOperational) #notOperational; case (#expired) #notOperational; case (#notFound) #notFound; case (#unauthenticated) #unauthenticated; case (#unavailable) #unavailable; case _ #forbidden } };
  // Fraicheur d'une autorisation INDIVIDUELLE (annexes A1 et A2 : 60 secondes au plus, refus si le droit n'est plus verifiable). Les reponses de
  // isAdmin et de accountOf ne portent pas d'echeance : leur validite est comptee ICI, depuis le DEPART de la verification. Une reponse arrivee
  // 60 secondes ou plus apres ce depart ne vaut plus rien : erreur registry, rien n'est ecrit, rien n'est restitue. (decide porte sa propre echeance.)
  func late(t0 : Time) : Bool { Time.now() - t0 >= FRESH_NS };
  func asAdmin(caller : Principal) : async* ?Error {
    if (anon(caller)) return ?#unauthenticated; let t0 = Time.now();
    try { let r = await reg.isAdmin(caller); if (late(t0)) { registryFailures += 1; return ?#registry };
      switch r { case (#ok true) null; case (#ok false) ?#forbidden; case (#err e) ?mapErr(e) } } catch (_) { registryFailures += 1; ?#registry } };
  // Droit d'un vendeur : pour une agence, decision du registre ; pour un prestataire, le compte de l'appelant doit etre le prestataire agree.
  func asSeller(caller : Principal, s : Seller, op : ROperation) : async* ?Error {
    if (anon(caller)) return ?#unauthenticated;
    try {
      switch s {
        case (#agency a) { switch (await reg.decide(a, caller, op)) {
            // Un accord favorable mais deja echu a l'arrivee n'est pas un refus : le droit n'est plus verifiable (registry). Un vrai refus garde son motif.
            case (#ok d) { if (d.allowed) { if (d.validUntil > Time.now()) null else { registryFailures += 1; ?#registry } } else { switch (d.blockedBy) { case (?e) ?mapErr(e); case null ?#forbidden } } };
            case (#err e) ?mapErr(e) } };
        case (#provider p) { let t0 = Time.now(); let ra = await reg.accountOf(caller); if (late(t0)) { registryFailures += 1; return ?#registry };
          switch ra {
            case (#ok (?acc)) { if (acc != p) return ?#forbidden; switch (Map.get(providerRows, Nat.compare, p)) { case (?row) { if (row.active or op == #suspendOffer or op == #safetyRead) null else ?#suspended }; case null ?#forbidden } };
            case (#ok null) ?#forbidden; case (#err e) ?mapErr(e) } } }
    } catch (_) { registryFailures += 1; ?#registry } };
  // Rejeu : meme vendeur, meme operation, meme cle, meme contenu -> meme numero ; contenu different -> conflit.
  func replay(s : Seller, op : Text, key : Text, content : Blob) : {#fresh; #same : Nat; #conflict} {
    switch (Map.get(keys, Text.compare, sellerKey(s) # "/" # op # "/" # key)) { case (?k) { if (k.content == content) #same(k.id) else #conflict }; case null #fresh } };
  func remember(s : Seller, op : Text, key : Text, content : Blob, id : Nat) { Map.add(keys, Text.compare, sellerKey(s) # "/" # op # "/" # key, {content; id}) };

  // ======================= Distance jusqu'a la mosquee de la ville =======================
  transient let PI : Float = 3.141592653589793;
  func rad(e6 : Int) : Float { Float.fromInt(e6) / 1_000_000.0 * PI / 180.0 };
  func distanceTo(city : City, g : Gps) : Nat {
    let (lat0, lon0) : (Int, Int) = switch city { case (#makkah) (21_422_487, 39_826_206); case (#madinah) (24_467_200, 39_611_100) };
    let dLat = rad(g.latE6 - lat0); let dLon = rad(g.lonE6 - lon0);
    let a = Float.sin(dLat / 2.0) ** 2.0 + Float.cos(rad(lat0)) * Float.cos(rad(g.latE6)) * Float.sin(dLon / 2.0) ** 2.0;
    let c = if (a < 0.0) 0.0 else if (a > 1.0) 1.0 else a;   // l'arrondi ne doit jamais donner une racine negative
    let m = 6_371_000.0 * 2.0 * Float.arctan2(Float.sqrt(c), Float.sqrt(1.0 - c));   // a vol d'oiseau, pas une distance par la route
    Int.abs(Float.toInt(Float.nearest(m))) };
  func checkHotel(i : HotelInput) : ?Error {
    if (not okText(i.name, 120)) return ?#invalid("name"); if (i.about.size() > 1000) return ?#invalid("about");
    switch (i.gps) { case (?g) { if (g.latE6 < -90_000_000 or g.latE6 > 90_000_000 or g.lonE6 < -180_000_000 or g.lonE6 > 180_000_000) return ?#invalid("gps") }; case null {} };
    switch (i.declaredDistanceM) { case (?d) { if (d > 100_000) return ?#invalid("distance") }; case null {} }; null };
  func shape(id : Nat, seller : Seller, version : Version, i : HotelInput, nPhotos : Nat, active : Bool) : Hotel {
    let (distanceM, distanceComputed) : (?Nat, Bool) = switch (i.gps) { case (?g) (?distanceTo(i.city, g), true); case null (i.declaredDistanceM, false) };
    {id; seller; version; name = i.name; city = i.city; gps = i.gps; distanceM; distanceComputed; about = i.about; photos = nPhotos; active; updatedAt = Time.now()} };
  // Premiers octets du fichier : ils doivent correspondre au type annonce. Ce n'est PAS un decodage de l'image.
  func looksLike(mime : Text, data : Blob) : Bool {
    var b : [Nat8] = []; label head for (x in data.vals()) { b := Array.concat(b, [x]); if (b.size() == 12) break head };
    let at = func(i : Nat, v : Nat8) : Bool { i < b.size() and b[i] == v };
    if (mime == "image/jpeg") at(0, 0xFF) and at(1, 0xD8) and at(2, 0xFF)
    else if (mime == "image/png") at(0, 0x89) and at(1, 0x50) and at(2, 0x4E) and at(3, 0x47) and at(4, 0x0D) and at(5, 0x0A) and at(6, 0x1A) and at(7, 0x0A)
    else if (mime == "image/webp") at(0, 0x52) and at(1, 0x49) and at(2, 0x46) and at(3, 0x46) and at(8, 0x57) and at(9, 0x45) and at(10, 0x42) and at(11, 0x50)
    else false };
  func photoBytesOf(s : Seller) : Nat { var n = 0; for (h in hotelsOf(s).vals()) { switch (Map.get(photos, Nat.compare, h.id)) { case (?ps) { for (p in ps.vals()) n += p.data.size() }; case null {} } }; n };
  // Un prestataire ne tient des hotels que s'il est agree pour l'hebergement : creation, modification, reactivation, ajout de photo.
  // Les retraits (desactiver un hotel, retirer une photo) restent toujours possibles.
  func lodgingOk(s : Seller) : Bool { switch s { case (#provider p) { switch (Map.get(providerRows, Nat.compare, p)) { case (?x) Array.any(x.rubrics, func(q : Rubric) : Bool { q == #lodging }); case null false } }; case _ true } };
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
  // Regles de publication (principe 7 du contrat). Verifiees a la publication, a la reprise et a toute modification d'une offre publiee.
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
      if (o.prices.size() == 0) return ?#invalid("prices");
      for (pr in o.prices.vals()) { if (pr.priceXaf < low) low := pr.priceXaf; if (r.kind == #omra and r.rubric == #package and pr.breakdown.size() == 0) return ?#invalid("breakdown") };   // forfait Omra : le montant de chaque rubrique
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
  func putSensitive(r : OfferRow, who : Principal, what : Text) : Version { Map.add(offers, Nat.compare, r.id, r); changeSeq += 1; logSensitive(who, what, r.id); r.version };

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
    if (anon(caller)) return #err(#unauthenticated);
    let t0 = Time.now();
    let exists : Bool = try { let fa = reg.isAdmin(caller); let fb = reg.agenciesBrief([agency]); let ra = await fa; let rb = await fb;
      if (late(t0)) { registryFailures += 1; return #err(#registry) };   // droit du proprietaire lu depuis 60 secondes ou plus : rien n'est ecrit
      switch ra { case (#ok true) {}; case (#ok false) return #err(#forbidden); case (#err e) return #err(mapErr(e)) };
      switch rb { case (#ok x) x.items.size() == 1; case (#err e) return #err(mapErr(e)) } } catch (_) { return #err(#registry) };
    if (not exists) return #err(#notFound);   // jamais d'agrement pose d'avance sur un numero d'agence qui n'existe pas
    let s = #agency agency; let r = sellerRow(s); if (r.hajjVersion != expected) return #err(#stale);
    // Accorder exige une trace (refus si elle est impossible) ; retirer est un retrait de surete, jamais empeche.
    if (approved and not logMust(caller, "hajj.approved", agency, false)) return #err(#unavailable);
    let n = {r with hajjApproved = approved; hajjVersion = r.hajjVersion + 1}; Map.add(sellers, Text.compare, sellerKey(s), n); changeSeq += 1;
    if (not approved) logSensitive(caller, "hajj.withdrawn", agency); #ok(n.hajjVersion) };
  // Un agrement ne se pose jamais d'avance sur un numero de compte que le registre ne connait pas : la future personne qui recevrait ce numero
  // en heriterait. L'existence est lue d'abord, le droit du proprietaire en dernier ; apres lui, plus aucune attente. Desactiver une ligne
  // deja en place reste possible sans cette lecture (un retrait ne doit dependre de rien d'autre que du droit).
  public shared ({caller}) func setProvider(account : AccountId, expected : Version, name : Text, rubrics : [Rubric], active : Bool) : async Result<Version> {
    if (anon(caller)) return #err(#unauthenticated);
    let check = active or Map.get(providerRows, Nat.compare, account) == null;
    let seen : RResult<[Bool]> = if (not check) #ok([true]) else { try { await reg.accountsExist([account]) } catch (_) { registryFailures += 1; return #err(#registry) } };
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };   // le droit, en dernier : un autre appelant n'apprend rien
    if (not okText(name, 120)) return #err(#invalid("name")); if (rubrics.size() == 0 or rubrics.size() > 3) return #err(#invalid("rubrics"));
    // Decision du proprietaire : visa, hebergement, billet ; ni forfait ni transport par un prestataire.
    if (Array.any(rubrics, func(r : Rubric) : Bool { r == #transport or r == #package })) return #err(#invalid("rubrics"));
    var ri = 0; while (ri < rubrics.size()) { var rj = 0; while (rj < ri) { if (rubrics[rj] == rubrics[ri]) return #err(#invalid("rubrics")); rj += 1 }; ri += 1 };
    switch seen { case (#ok x) { if (x.size() != 1 or not x[0]) return #err(#notFound) }; case (#err e) return #err(mapErr(e)) };   // une reponse positive, sinon rien
    let cur : Version = switch (Map.get(providerRows, Nat.compare, account)) { case (?p) p.version; case null 0 }; if (cur != expected) return #err(#stale);   // relu apres l'attente
    // Retrait de surete : desactiver une ligne en place SANS rien changer d'autre. Tout le reste (creer, activer, changer nom ou rubriques) exige une trace.
    let withdrawal : Bool = switch (Map.get(providerRows, Nat.compare, account)) { case (?p) not active and p.name == name and p.rubrics == rubrics; case null false };
    if (not withdrawal and not logMust(caller, "provider.set", account, false)) return #err(#unavailable);
    let n : Provider = {account; name; rubrics; active; version = cur + 1}; Map.add(providerRows, Nat.compare, account, n); changeSeq += 1;
    if withdrawal logSensitive(caller, "provider.withdrawn", account); #ok(n.version) };
  // Blocage par la plateforme : l'offre disparait du catalogue ; le vendeur ne peut ni la publier ni la reprendre. Le motif est garde et montre au vendeur.
  public shared ({caller}) func blockOffer(offer : OfferId, expected : Version, reason : Text) : async Result<Version> {
    if (not okText(reason, 500)) return #err(#invalid("reason"));
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound); if (r.version != expected) return #err(#stale);
    if (r.status == #blocked) return #err(#invalid("status"));
    #ok(putSensitive({r with status = #blocked; blockedReason = ?reason; version = r.version + 1; updatedAt = Time.now()}, caller, "offer.blocked")) };
  // Deblocage (regle du proprietaire, 31 decembre 2026, 17 h 16) : l'offre repasse en BROUILLON. Le vendeur corrige, puis republie lui-meme.
  public shared ({caller}) func unblockOffer(offer : OfferId, expected : Version) : async Result<Version> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound); if (r.version != expected) return #err(#stale);
    if (r.status != #blocked) return #err(#invalid("status"));
    if (not logMust(caller, "offer.unblocked", offer, false)) return #err(#unavailable);   // remettre une offre en circulation exige une trace
    Map.add(offers, Nat.compare, offer, {r with status = #draft; blockedReason = null; version = r.version + 1; updatedAt = Time.now()}); changeSeq += 1; #ok(r.version + 1) };
  public shared ({caller}) func setSetting(key : Text, expected : Version, value : Nat) : async Result<Version> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?d = settingDef(key) else return #err(#notFound); if (value < d.1 or value > d.2) return #err(#invalid("value"));
    let cur : Version = switch (Map.get(settingRows, Text.compare, key)) { case (?r) r.version; case null 0 }; if (cur != expected) return #err(#stale);
    if (not logMust(caller, "setting." # key, value, false)) return #err(#unavailable);
    Map.add(settingRows, Text.compare, key, {value; version = cur + 1}); changeSeq += 1; #ok(cur + 1) };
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
    #ok({offers = Map.size(offers); hotels = Map.size(hotels); providers = Map.size(providerRows); photoBytes; events = Map.size(journal); eventsMax = MAX_EVENTS + MAX_SENSITIVE + MAX_PAYMENT + MAX_READS; unlogged; registryFailures; registrySeenAt; registryFresh = freshSnap() != null; browseOpen; pricesShown}) };
  // ======================= Vendeur =======================
  // Moyens de paiement : la direction de l'agence seule (droit manageTeam du registre), ou le prestataire lui-meme. La valeur n'entre pas au journal.
  // Apres la decision du registre, plus aucune attente : la valeur, son auteur, sa date et la ligne du journal sont poses dans la meme etape.
  // La trace passe par la reserve des evenements sensibles ; l'auteur de la valeur en vigueur est en plus garde avec la fiche.
  public shared ({caller}) func setPaymentInfo(seller : Seller, expected : Version, paymentInfo : Text) : async Result<Version> {
    switch (await* asSeller(caller, seller, #manageTeam)) { case (?e) return #err(e); case null {} };
    if (paymentInfo.size() > 500) return #err(#invalid("paymentInfo")); let r = sellerRow(seller); if (r.version != expected) return #err(#stale);
    // Isolation par vendeur : un nombre de changements par jour (reglage du proprietaire). Un vendeur au plafond ne gene que lui-meme.
    let day : Int = Time.now() / DAY_NS; let used : Nat = switch (Map.get(payDays, Text.compare, sellerKey(seller))) { case (?d) { if (d.0 == day) d.1 else 0 }; case null 0 };
    if (used >= setting("payment.changesPerDay")) return #err(#limit);
    // La trace d'abord (quel vendeur, quelle version, par qui ; jamais le texte) ; si elle est impossible, rien ne change.
    if (not logMust(caller, "seller.paymentInfo." # sellerKey(seller), r.version + 1, true)) return #err(#unavailable);
    let n = {r with paymentInfo; version = r.version + 1; paymentBy = ?caller; paymentAt = Time.now()}; Map.add(sellers, Text.compare, sellerKey(seller), n); changeSeq += 1;
    Map.add(payDays, Text.compare, sellerKey(seller), (day, used + 1)); #ok(n.version) };
  public shared ({caller}) func createHotel(seller : Seller, key : Text, input : HotelInput) : async Result<HotelId> {
    if (not okText(key, 64)) return #err(#invalid("key")); switch (checkHotel(input)) { case (?e) return #err(e); case null {} };
    switch (await* asSeller(caller, seller, #createDraft)) { case (?e) return #err(e); case null {} };
    // Un prestataire ne prepare des hotels que s'il est agree pour l'hebergement.
    switch seller { case (#provider p) { let ?x = Map.get(providerRows, Nat.compare, p) else return #err(#forbidden); if (not Array.any(x.rubrics, func(q : Rubric) : Bool { q == #lodging })) return #err(#forbidden) }; case _ {} };
    let content = to_candid (input);
    switch (replay(seller, "hotel", key, content)) { case (#same id) return #ok(id); case (#conflict) return #err(#conflict); case (#fresh) {} };
    if (hotelsOf(seller).size() >= setting("hotels.perSeller")) return #err(#limit);
    let id = nextHotel; nextHotel += 1; Map.add(hotels, Nat.compare, id, shape(id, seller, 1, input, 0, true)); remember(seller, "hotel", key, content, id); changeSeq += 1;
    log(caller, "hotel.created", id); #ok(id) };
  public shared ({caller}) func updateHotel(hotel : HotelId, expected : Version, input : HotelInput) : async Result<Version> {
    switch (checkHotel(input)) { case (?e) return #err(e); case null {} };
    let ?h0 = Map.get(hotels, Nat.compare, hotel) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, h0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound); if (h.version != expected) return #err(#stale);   // relu apres l'attente
    if (input.city != h.city and cites(hotel, func(_ : OfferRow) : Bool { true })) return #err(#invalid("city"));   // une paire Hajj ne doit pas se defaire par la fiche de l'hotel
    if (not lodgingOk(h.seller)) return #err(#forbidden);   // l'agrement d'hebergement a pu etre retire
    let n = shape(h.id, h.seller, h.version + 1, input, h.photos, h.active); Map.add(hotels, Nat.compare, hotel, n); changeSeq += 1; log(caller, "hotel.updated", hotel); #ok(n.version) };
  public shared ({caller}) func setHotelActive(hotel : HotelId, expected : Version, active : Bool) : async Result<Version> {
    let ?h0 = Map.get(hotels, Nat.compare, hotel) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, h0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound); if (h.version != expected) return #err(#stale);
    if (active and not lodgingOk(h.seller)) return #err(#forbidden);   // reactiver exige l'agrement d'hebergement ; desactiver reste permis
    if (not active and cites(hotel, func(r : OfferRow) : Bool { r.status == #published })) return #err(#invalid("inUse"));   // retirer d'abord l'offre publiee qui le cite
    let n = {h with active; version = h.version + 1; updatedAt = Time.now()}; Map.add(hotels, Nat.compare, hotel, n); changeSeq += 1; log(caller, if (active) "hotel.activated" else "hotel.deactivated", hotel); #ok(n.version) };
  public shared ({caller}) func addHotelPhoto(hotel : HotelId, expected : Version, mime : Text, data : Blob) : async Result<Version> {
    if (mime != "image/jpeg" and mime != "image/png" and mime != "image/webp") return #err(#invalid("mime"));
    if (data.size() == 0 or data.size() > setting("photo.maxBytes")) return #err(#invalid("size"));
    if (not looksLike(mime, data)) return #err(#invalid("mime"));
    let ?h0 = Map.get(hotels, Nat.compare, hotel) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, h0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound); if (h.version != expected) return #err(#stale);
    if (not lodgingOk(h.seller)) return #err(#forbidden);   // ajouter une photo exige l'agrement d'hebergement ; en retirer une reste permis
    if (data.size() > setting("photo.maxBytes")) return #err(#invalid("size"));   // le reglage a pu changer pendant l'attente
    let cur : [Photo] = switch (Map.get(photos, Nat.compare, hotel)) { case (?p) p; case null [] }; if (cur.size() >= setting("photos.max")) return #err(#limit);
    if (photoBytesOf(h.seller) + data.size() > setting("photoBytes.perSeller") or photoBytes + data.size() > setting("photoBytes.total")) return #err(#limit);   // un retrait reste toujours possible
    Map.add(photos, Nat.compare, hotel, Array.concat(cur, [{mime; data}])); photoBytes += data.size();
    let n = {h with photos = cur.size() + 1; version = h.version + 1; updatedAt = Time.now()}; Map.add(hotels, Nat.compare, hotel, n); changeSeq += 1; log(caller, "hotel.photoAdded", hotel); #ok(n.version) };
  public shared ({caller}) func removeHotelPhoto(hotel : HotelId, expected : Version, index : Nat) : async Result<Version> {
    let ?h0 = Map.get(hotels, Nat.compare, hotel) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, h0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(#notFound); if (h.version != expected) return #err(#stale);
    let cur : [Photo] = switch (Map.get(photos, Nat.compare, hotel)) { case (?p) p; case null [] }; if (index >= cur.size()) return #err(#notFound);
    photoBytes -= cur[index].data.size(); let rest = Array.tabulate<Photo>(cur.size() - 1 : Nat, func(i : Nat) : Photo { if (i < index) cur[i] else cur[i + 1] }); Map.add(photos, Nat.compare, hotel, rest);
    let n = {h with photos = rest.size(); version = h.version + 1; updatedAt = Time.now()}; Map.add(hotels, Nat.compare, hotel, n); changeSeq += 1; log(caller, "hotel.photoRemoved", hotel); #ok(n.version) };
  // Une offre nait en brouillon, sans aucune place : le vendeur regle ses places lui-meme (setPlaces).
  public shared ({caller}) func createOffer(seller : Seller, key : Text, input : OfferInput) : async Result<OfferId> {
    if (not okText(key, 64)) return #err(#invalid("key")); switch (checkOffer(seller, input, null)) { case (#err e) return #err(e); case (#ok _) {} };
    switch (await* asSeller(caller, seller, #createDraft)) { case (?e) return #err(e); case null {} };
    let content = to_candid (input);
    switch (replay(seller, "offer", key, content)) { case (#same id) return #ok(id); case (#conflict) return #err(#conflict); case (#fresh) {} };
    let (options, nextOption) = switch (checkOffer(seller, input, null)) { case (#err e) return #err(e); case (#ok v) v };   // refait apres l'attente
    if (offersOf(seller).size() >= setting("offers.perSeller")) return #err(#limit);
    let id = nextOffer; nextOffer += 1; let now = Time.now();
    ignore put({id; seller; version = 1; status = #draft; kind = input.kind; rubric = input.rubric; tier = input.tier; title = input.title; about = input.about;
      departure = input.departure; return_ = input.return_; depositXaf = input.depositXaf; options; lines = relines([], options); nextOption; blockedReason = null; createdAt = now; updatedAt = now}, caller, "offer.created");
    remember(seller, "offer", key, content, id); #ok(id) };
  // Modifier le descriptif ne touche jamais les places d'un hotel encore cite. Une offre publiee doit rester publiable ; une offre bloquee ne se modifie pas.
  public shared ({caller}) func updateOffer(offer : OfferId, expected : Version, input : OfferInput) : async Result<Version> {
    let ?r0 = Map.get(offers, Nat.compare, offer) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, r0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound); if (r.version != expected) return #err(#stale);   // relu apres l'attente
    if (r.status == #blocked) return #err(#invalid("status"));   // bloquee : figee jusqu'au deblocage, qui la rend en brouillon
    let (options, nextOption) = switch (checkOffer(r.seller, input, ?r)) { case (#err e) return #err(e); case (#ok v) v };
    let n : OfferRow = {r with kind = input.kind; rubric = input.rubric; tier = input.tier; title = input.title; about = input.about; departure = input.departure; return_ = input.return_;
      depositXaf = input.depositXaf; options; lines = relines(r.lines, options); nextOption; version = r.version + 1; updatedAt = Time.now()};
    if (n.status == #published) { switch (publishable(n)) { case (?e) return #err(e); case null {} } };
    // Lot 2 : un hotel retire puis remis ouvre une nouvelle periode de sa ligne ; une vente anterieure n'y sera jamais recreditee.
    for (l in n.lines.vals()) { if (l.cited and Array.any(r.lines, func(o : Line) : Bool { o.hotel == l.hotel and not o.cited })) { let k = lineKey(r.id, l.hotel); Map.add(lineGen, Text.compare, k, genOf(r.id, l.hotel) + 1) } };
    #ok(put(n, caller, "offer.updated")) };
  func move(caller : Principal, offer : OfferId, expected : Version, op : ROperation, from : OfferStatus, to : OfferStatus, what : Text) : async* Result<Version> {
    let ?r0 = Map.get(offers, Nat.compare, offer) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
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
    let ?r0 = Map.get(offers, Nat.compare, offer) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, r0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(offers, Nat.compare, offer) else return #err(#notFound);
    if (r.status == #blocked) return #err(#invalid("status"));   // offre bloquee : figee, places comprises, jusqu'au deblocage
    if (places > setting("places.max")) return #err(#invalid("places"));   // le reglage a pu changer pendant l'attente
    let ?l = Array.find(r.lines, func(x : Line) : Bool { x.cited and x.hotel == hotel }) else return #err(#notFound); if (l.version != expected) return #err(#stale);
    let nl = {l with places; version = l.version + 1; updatedAt = Time.now()};
    ignore put({r with lines = Array.map<Line, Line>(r.lines, func(x : Line) : Line { if (x.hotel == hotel) nl else x })}, caller, "offer.places"); #ok(nl.version) };
  // Lectures du vendeur : droit verifie au registre a chaque appel.
  // Fiche privee : elle porte les moyens de paiement. Pour une agence, l'etat est lu au registre D'ABORD et le droit en DERNIER :
  // apres la decision du registre il n'y a plus aucune attente. Une agence vue inactive par l'une des deux lectures n'a pas de fiche.
  func briefOf(seller : Seller) : async* {#none; #ok : (Text, RAgencyState); #err : Error} {
    switch seller {
      case (#provider _) #none;
      case (#agency a) { try { switch (await reg.agenciesBrief([a])) {
          case (#ok r) { if (r.items.size() != 1) #err(#notFound) else #ok((r.items[0].name, r.items[0].state)) };
          case (#err e) #err(mapErr(e)) } } catch (_) { registryFailures += 1; #err(#registry) } } } };
  public shared ({caller}) func sellerSheet(seller : Seller) : async Result<SellerSheet> {
    if (anon(caller)) return #err(#unauthenticated);
    let brief = await* briefOf(seller);   // 1. nom et etat de l'agence
    switch (await* asSeller(caller, seller, #readOffers)) { case (?e) return #err(e); case null {} };   // 2. le droit, en dernier
    // Le refus du droit passe avant tout le reste : un appelant sans droit n'apprend rien, pas meme si l'agence existe.
    let (name, rubrics) : (Text, [Rubric]) = switch (seller, brief) {
      case (#provider p, _) { let ?x = Map.get(providerRows, Nat.compare, p) else return #err(#forbidden); if (not x.active) return #err(#suspended); (x.name, x.rubrics) };
      case (_, #ok(n, st)) { if (st != #active) return #err(if (st == #suspended) #suspended else #notOperational); (n, [#package, #ticket, #lodging, #visa, #transport]) };
      case (_, #err e) return #err(e);
      case (_, #none) return #err(#forbidden) };
    let r = sellerRow(seller);
    #ok({profile = {seller; name; hajjApproved = r.hajjApproved; rubrics; active = true}; paymentInfo = r.paymentInfo; version = r.version; hajjVersion = r.hajjVersion}) };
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
    let ?h = Map.get(hotels, Nat.compare, hotel) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, h.seller, #readOffers)) { case (?e) return #err(e); case null {} };
    let cur : [Photo] = switch (Map.get(photos, Nat.compare, hotel)) { case (?p) p; case null [] }; if (index >= cur.size()) return #err(#notFound); #ok(cur[index]) };
  // Qui suis-je pour Commerce ? Le registre repond pour l'appelant reel ; le resultat vaut 60 secondes et ouvre les lectures publiques quand la visite est fermee.
  public shared ({caller}) func hello() : async Result<Hello> {
    let now = Time.now();
    if (anon(caller)) { let ?s = freshSnap() else return #err(#unavailable); return #ok({account = null; admin = false; browseOpen = s.browseOpen; validUntil = s.seenAt + FRESH_NS}) };
    switch (Map.get(known, Principal.compare, caller)) { case (?k) { if (k.until > now) return #ok({account = k.account; admin = k.admin; browseOpen = k.browseOpen; validUntil = k.until}) }; case null {} };
    let f0 = Map.get(flights, Principal.compare, caller);
    if (f0 == null and Map.size(flights) >= KNOWN_MAX) return #err(#unavailable);   // suivi borne
    Map.add(flights, Principal.compare, caller, switch f0 { case (?f) ({f with count = f.count + 1}); case null ({count = 1; doneStart = -1; donePositive = false}) });
    // Sortie de l'appel, sur TOUS les chemins. done = ?reconnu quand une reponse complete et a temps a ete obtenue ; elle devient la reference si elle est
    // partie plus tard que la precedente (a depart egal, un refus l'emporte).
    func leave(done : ?Bool) { let ?f = Map.get(flights, Principal.compare, caller) else return;
      let g : Flight = switch done { case (?pos) { if (now > f.doneStart or (now == f.doneStart and not pos)) ({f with doneStart = now; donePositive = pos}) else f }; case null f };
      if (g.count <= 1) { ignore Map.delete(flights, Principal.compare, caller) } else { Map.add(flights, Principal.compare, caller, {g with count = g.count - 1 : Nat}) } };
    try {
      let fa = reg.accountOf(caller); let fb = reg.isAdmin(caller); let fs = reg.settings();
      let ra = await fa; let rb = await fb; let ss = await fs;
      if (late(now)) { leave(null); return #err(#registry) };   // reponse arrivee 60 secondes ou plus apres le depart : deja echue, ni retenue ni rendue
      let account : ?AccountId = switch ra { case (#ok a) a; case (#err e) { leave(null); return #err(mapErr(e)) } };
      let admin : Bool = switch rb { case (#ok b) b; case (#err e) { leave(null); return #err(mapErr(e)) } };
      let positive = account != null or admin;
      // Une reponse plus recente du meme appelant a deja ete traitee : celle-ci est perimee, meme arrivee dans les 60 secondes.
      let stale = switch (Map.get(flights, Principal.compare, caller)) { case (?f) now < f.doneStart or (now == f.doneStart and positive and not f.donePositive); case null false };
      leave(?positive);
      if (stale) return #err(#registry);
      // Le registre ne reconnait plus l'appelant : sa reconnaissance gardee est retiree aussitot (A1, A2 : tenir compte des retraits).
      if (not positive) { ignore Map.delete(known, Principal.compare, caller) };
      let k : Known = {account; admin; browseOpen = flag(ss, "public.browse"); until = now + FRESH_NS};   // compte depuis le depart de l'appel
      // Seul un appelant reconnu (compte ou proprietaire) est retenu : des cles sans compte ne peuvent pas remplir la table.
      // Une reponse lente ne remplace jamais une reconnaissance plus recente du meme appelant (appel parti plus tard, revenu plus tot).
      let newer = switch (Map.get(known, Principal.compare, caller)) { case (?cur) cur.until > k.until; case null false };
      if (not newer) {
      if (account != null or admin) { if (Map.size(known) < KNOWN_MAX or Map.containsKey(known, Principal.compare, caller)) Map.add(known, Principal.compare, caller, k) } };
      #ok({account; admin; browseOpen = k.browseOpen; validUntil = k.until})
    } catch (_) { leave(null); #err(#registry) } };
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
  // La publication est relue a l'instant de la lecture : la liste des agences observees (seen) ne se vide qu'a la relecture suivante du registre,
  // elle ne suffit donc pas apres le retrait ou le blocage de la derniere offre publiee.
  public query ({caller}) func sellerProfile(seller : Seller) : async Result<SellerProfile> {
    switch (gate(caller)) { case (#err e) return #err(e); case (#ok _) {} };
    switch seller {
      case (#agency a) { let ?s = Map.get(seen, Nat.compare, a) else return #err(#notFound); if (s.state != #active) return #err(#notFound);
        if (not Map.any(offers, func(_ : Nat, r : OfferRow) : Bool { r.status == #published and r.seller == seller })) return #err(#notFound);
        #ok({seller; name = s.name; hajjApproved = sellerRow(seller).hajjApproved; rubrics = [#package, #ticket, #lodging, #visa, #transport]; active = true}) };
      // Decision du proprietaire (31 decembre 2026, 22 h 57) : un prestataire n'a de profil public que s'il est actif ET a au moins une offre publiee.
      case (#provider p) { let ?x = Map.get(providerRows, Nat.compare, p) else return #err(#notFound); if (not x.active) return #err(#notFound);
        if (not Map.any(offers, func(_ : Nat, r : OfferRow) : Bool { r.status == #published and r.seller == seller })) return #err(#notFound);
        #ok({seller; name = x.name; hajjApproved = false; rubrics = x.rubrics; active = true}) } } };
  // Reglages et limites de Commerce seulement : aucune donnee d'agence, de compte ni d'etat du registre.
  public query func settings() : async [Setting] {
    Array.map<(Text, Nat, Nat, Nat), Setting>(SETTINGS, func(d : (Text, Nat, Nat, Nat)) : Setting {
      let (value, version) : (Nat, Version) = switch (Map.get(settingRows, Text.compare, d.0)) { case (?r) (r.value, r.version); case null (d.3, 0) };
      {key = d.0; value; min = d.1; max = d.2; default = d.3; version} }) };

  // =============================== LOT 2 : reservation (annexe A12) ===============================
  // Trois etats : Reserve, Vendu, Annule. Les places ne bougent qu'a « Vendu » (retrait) et a l'annulation d'une vente (retour, une seule fois).
  transient let CODE_ALPHABET : [Char] = ['A','B','C','D','E','F','G','H','J','K','L','M','N','P','Q','R','S','T','U','V','W','X','Y','Z','2','3','4','5','6','7','8','9'];
  // accountRaw : la lecture du compte, SANS controle de fraicheur ; reserve seul l'emploie, parce qu'il a encore une attente (le tirage du numero)
  // et controle la fraicheur lui-meme, une fois, apres cette derniere attente. Partout ailleurs : asAccount, qui refuse une reponse tardive.
  func accountRaw(caller : Principal) : async* {#ok : AccountId; #err : Error} {
    if (anon(caller)) return #err(#unauthenticated);
    try { switch (await reg.accountOf(caller)) { case (#ok (?a)) #ok(a); case (#ok null) #err(#forbidden); case (#err e) #err(mapErr(e)) } } catch (_) { registryFailures += 1; #err(#registry) } };
  func asAccount(caller : Principal) : async* {#ok : AccountId; #err : Error} {
    let t0 = Time.now(); let r = await* accountRaw(caller);
    switch r { case (#ok _) { if (late(t0)) { registryFailures += 1; return #err(#registry) } }; case _ {} }; r };
  func mintCode() : async* ?Text {
    try { let rnd = await (actor "aaaaa-aa" : actor { raw_rand : () -> async Blob }).raw_rand(); var t = "LBK-"; var i = 0;
      for (x in rnd.vals()) { if (i < 12) { t #= Text.fromChar(CODE_ALPHABET[Nat8.toNat(x) % 32]); i += 1 } }; if (i == 12) ?t else null } catch (_) null };
  // Lectures du proprietaire (preuve, liste des reclamations, dossier) : trace obligatoire, prise sur le budget des lectures (logRead).
  let debits = Map.empty<Nat, [(HotelId, Nat)]>();   // hotels reellement debites a « Vendu », avec la periode de leur ligne, pour une annulation exacte
  // Auteur de la vente et de l'annulation (constat R2) : gardes ICI, dans la meme etape que le changement d'etat, donc meme quand le journal ordinaire
  // est plein. Les dates sont dans la reservation (soldAt, cancelledAt). Aucune methode du contrat ne rend ces cles.
  type Acts = {soldBy : ?Principal; cancelledBy : ?Principal};
  let acts = Map.empty<Nat, Acts>();
  // Decisions du proprietaire du 1er janvier 2027, 09 h 15 (six regles du lot 2, annexe A16). Tables a part : aucun type du contrat ne change.
  let resDays = Map.empty<Nat, (Int, Nat)>();      // R1, par compte : (jour, demandes creees ce jour-la)
  let payEdits = Map.empty<Nat, Nat>();            // R2, par reservation : corrections de reference + depots de photo
  let proofByAccount = Map.empty<Nat, Nat>();      // R3, par compte : poids de ses preuves gardees
  func editsOf(id : Nat) : Nat { switch (Map.get(payEdits, Nat.compare, id)) { case (?n) n; case null 0 } };
  func proofOf(acc : Nat) : Nat { switch (Map.get(proofByAccount, Nat.compare, acc)) { case (?n) n; case null 0 } };
  func actsOf(id : Nat) : Acts { switch (Map.get(acts, Nat.compare, id)) { case (?a) a; case null ({soldBy = null; cancelledBy = null}) } };
  func reservationsWhere(pred : Reservation -> Bool) : [Reservation] { Array.filter(Iter.toArray(Map.values(reservations)), pred) };
  func putRes(r : Reservation, who : Principal, what : Text) : Version { Map.add(reservations, Nat.compare, r.id, r); changeSeq += 1; log(who, what, r.id); r.version };
  // Places de l'option : (suffisantes pour n ?, lignes de l'offre apres application de delta)
  func sameHotels(a : [HotelId], b : [HotelId]) : Bool { a.size() == b.size() and Array.all(a, func(x : HotelId) : Bool { Array.any(b, func(y : HotelId) : Bool { x == y }) }) };
  func optionHotels(o : OfferRow, option : OptionId) : ?[HotelId] { switch (Array.find(o.options, func(x : Option) : Bool { x.id == option })) { case (?x) ?x.hotels; case null null } };
  func enough(o : OfferRow, hs : [HotelId], n : Nat) : Bool { Array.all(hs, func(h : HotelId) : Bool { switch (Array.find(o.lines, func(l : Line) : Bool { l.cited and l.hotel == h })) { case (?l) l.places >= n; case null false } }) };
  func shift(o : OfferRow, hs : [HotelId], n : Nat, add : Bool) : OfferRow {
    {o with lines = Array.map<Line, Line>(o.lines, func(l : Line) : Line {
      if (l.cited and Array.any(hs, func(h : HotelId) : Bool { h == l.hotel })) ({l with places = if (add) l.places + n else (if (l.places >= n) (l.places - n : Nat) else 0); version = l.version + 1; updatedAt = Time.now()}) else l })} };

  // Retour de places plafonne (R6) : jusqu'a cap, jamais au-dela ; une ligne deja au-dessus de cap (le reglage a baisse) n'est pas reduite.
  func giveBack(o : OfferRow, hs : [HotelId], n : Nat, cap : Nat) : OfferRow {
    {o with lines = Array.map<Line, Line>(o.lines, func(l : Line) : Line {
      if (l.cited and Array.any(hs, func(h : HotelId) : Bool { h == l.hotel })) ({l with places = if (l.places >= cap) l.places else (if (l.places + n > cap) cap else l.places + n); version = l.version + 1; updatedAt = Time.now()}) else l })} };

  // ----- Pelerin -----
  public shared ({caller}) func reserve(key : Text, input : ReserveInput) : async BookingResult<ReservationId> {
    if (not okText(key, 64)) return #err(#invalid("key"));
    let n = input.travelers.size(); if (n == 0 or n > 50) return #err(#invalid("travelers"));
    for (t in input.travelers.vals()) { if (not okText(t.name, 80)) return #err(#invalid("travelers")) };
    if (Nat8.toNat(input.couples) * 2 > n) return #err(#invalid("couples")); if (not okText(input.contact, 40)) return #err(#invalid("contact")); if (input.note.size() > 500) return #err(#invalid("note"));
    // Les deux attentes d'abord ; ensuite tout est verifie et ecrit sans autre attente. Le compte est lu au registre AVANT le tirage du numero :
    // une cle sans compte est refusee sans que le service paie un tirage au hasard (constat R7 de la revue de securite du lot 2).
    // Le compte lu au registre ne vaut que 60 secondes depuis le depart de sa lecture (A1, A2) : controle APRES la derniere attente, donc avant
    // tout resultat de rejeu et toute creation. Une cle sans compte reste refusee sans tirage.
    let t0 = Time.now();
    let acc = switch (await* accountRaw(caller)) { case (#ok a) a; case (#err e) return #err(e) };
    let ?code = await* mintCode() else return #err(#unavailable);
    if (late(t0)) { registryFailures += 1; return #err(#registry) };
    let kk = "u" # Nat.toText(acc) # "/reserve/" # key; let content = to_candid (input);
    switch (Map.get(keys, Text.compare, kk)) { case (?k) { return if (k.content == content) #ok(k.id) else #err(#conflict) }; case null {} };
    if (n > setting("travelers.max")) return #err(#invalid("travelers"));   // apres la recherche de cle : un rejeu deja enregistre reste servi
    if (freshSnap() == null) return #err(#unavailable);
    let ?o = Map.get(offers, Nat.compare, input.offer) else return #err(#notFound); let ?sellerName = visible(o) else return #err(#notFound);
    if (o.version != input.offerVersion) return #err(#stale);   // l'offre a change depuis l'affichage : le pelerin relit avant de s'engager
    let ?opt = Array.find(o.options, func(x : Option) : Bool { x.id == input.option }) else return #err(#invalid("option"));
    let ?price = Array.find(opt.prices, func(p : RoomPrice) : Bool { p.beds == input.beds }) else return #err(#invalid("beds"));
    if (not enough(o, opt.hotels, n)) return #err(#full);
    if (reservationsWhere(func(r : Reservation) : Bool { r.account == acc and r.status == #reserved }).size() >= setting("reservations.openPerAccount")) return #err(#limit);
    // R1 : nombre de demandes CREEES par personne et par jour (reglage). Seules les creations reussies comptent ; un rejeu a deja ete servi plus haut.
    let day : Int = Time.now() / DAY_NS; let made : Nat = switch (Map.get(resDays, Nat.compare, acc)) { case (?d) { if (d.0 == day) d.1 else 0 }; case null 0 };
    if (made >= setting("reservations.perDay")) return #err(#limit);
    if (Map.get(codeIndex, Text.compare, code) != null) return #err(#unavailable);
    let hotelNames = Array.map<HotelId, Text>(opt.hotels, func(h : HotelId) : Text { switch (Map.get(hotels, Nat.compare, h)) { case (?x) x.name; case null "" } });
    let now = Time.now(); let id = nextReservation; nextReservation += 1;
    let r : Reservation = {id; code; seller = o.seller; offer = o.id; option = opt.id; account = acc; status = #reserved; version = 1;
      beds = input.beds; travelers = input.travelers; couples = input.couples; contact = input.contact; note = input.note; hotels = opt.hotels;
      snapshot = {sellerName; offerTitle = o.title; kind = o.kind; rubric = o.rubric; tier = o.tier; optionLabel = opt.optionLabel; hotelNames; departure = o.departure; return_ = o.return_;
        unitPriceXaf = price.priceXaf; totalXaf = price.priceXaf * n; depositXaf = o.depositXaf; depositTotalXaf = (switch (o.depositXaf) { case (?d) ?(d * n); case null null }); paymentInfo = sellerRow(o.seller).paymentInfo};
      declaredPaidAt = null; paymentRef = null; hasProof = false; soldAt = null; paidXaf = null; cancelledAt = null; cancelledBySeller = null; cancelReason = null; placeAlertAt = null; placesCheckAt = null; claim = null; createdAt = now; updatedAt = now};
    Map.add(codeIndex, Text.compare, code, id); Map.add(keys, Text.compare, kk, {content; id}); Map.add(resDays, Nat.compare, acc, (day, made + 1)); ignore putRes(r, caller, "reservation.created"); #ok(id) };
  // Le pelerin retrouve SA reservation : compte lu au registre, puis relecture de la ligne apres l'attente.
  func mine(caller : Principal, reservation : ReservationId) : async* {#ok : Reservation; #err : BookingError} {
    let acc = switch (await* asAccount(caller)) { case (#ok a) a; case (#err e) return #err(e) };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound); if (r.account != acc) return #err(#notFound); #ok(r) };
  public shared ({caller}) func declarePaid(reservation : ReservationId, expected : Version, paymentRef : ?Text) : async BookingResult<Version> {
    switch paymentRef { case (?t) { if (not okText(t, 80)) return #err(#invalid("paymentRef")) }; case null {} };
    let r = switch (await* mine(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    if (r.version != expected) return #err(#stale); if (r.status != #reserved) return #err(#invalid("status"));
    // R2 : « J'ai paye » compte UNE fois. Repetition identique : meme reponse, rien d'ecrit, aucune ligne de journal.
    // Reference differente : c'est une correction, comptee avec les depots de photo (reglage) ; la date de la premiere declaration est gardee.
    switch (r.declaredPaidAt) {
      case null { #ok(putRes({r with declaredPaidAt = ?Time.now(); paymentRef; version = r.version + 1; updatedAt = Time.now()}, caller, "reservation.declaredPaid")) };
      case (?_) { if (r.paymentRef == paymentRef) return #ok(r.version);
        if (editsOf(r.id) >= setting("reservation.paymentEdits")) return #err(#limit);
        Map.add(payEdits, Nat.compare, r.id, editsOf(r.id) + 1);
        #ok(putRes({r with paymentRef; version = r.version + 1; updatedAt = Time.now()}, caller, "reservation.paymentRefChanged")) } } };
  public shared ({caller}) func setProof(reservation : ReservationId, expected : Version, mime : Text, data : Blob) : async BookingResult<Version> {
    if (mime != "image/jpeg" and mime != "image/png" and mime != "image/webp") return #err(#invalid("mime"));
    if (data.size() == 0 or data.size() > setting("photo.maxBytes")) return #err(#invalid("size")); if (looksLike(mime, data) == false) return #err(#invalid("mime"));
    let r = switch (await* mine(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    // R4 : la preuve est figee a « Vendu » : depot seulement sur une demande « Reserve ».
    if (r.version != expected) return #err(#stale); if (r.status != #reserved) return #err(#invalid("status"));
    if (data.size() > setting("photo.maxBytes")) return #err(#invalid("size"));
    let cur = Map.get(proofs, Nat.compare, r.id);
    // Decision du proprietaire (1er janvier 2027, 10 h 50) : reclamation ouverte, la piece presente est figee (ni remplacee ni retiree) ; un premier
    // depot reste possible. Le blocage dure tant que la reclamation existe ; sa cloture viendra au lot 3.
    if (r.claim != null and cur != null) return #err(#invalid("status"));
    // R2 : le meme fichier redepose ne change rien et ne coute rien ; un depot effectif est compte avec les corrections de reference.
    switch cur { case (?p) { if (p.mime == mime and p.data == data) return #ok(r.version) }; case null {} };
    if (editsOf(r.id) >= setting("reservation.paymentEdits")) return #err(#limit);
    let old : Nat = switch cur { case (?p) p.data.size(); case null 0 };
    // R3 : part par personne, en plus du plafond total.
    if (proofOf(r.account) - old + data.size() > setting("proofBytes.perAccount")) return #err(#limit);
    if (proofBytes - old + data.size() > setting("proofBytes.total")) return #err(#limit);
    Map.add(proofs, Nat.compare, r.id, {mime; data}); proofBytes := proofBytes - old + data.size();
    Map.add(proofByAccount, Nat.compare, r.account, proofOf(r.account) - old + data.size()); Map.add(payEdits, Nat.compare, r.id, editsOf(r.id) + 1);
    #ok(putRes({r with hasProof = true; version = r.version + 1; updatedAt = Time.now()}, caller, "reservation.proofSet")) };
  public shared ({caller}) func removeProof(reservation : ReservationId, expected : Version) : async BookingResult<Version> {
    let r = switch (await* mine(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    // R4 : figee des que la demande a ete vendue, meme si la vente est annulee ensuite (soldAt reste pose). R3 : la preuve d'une simple demande,
    // meme annulee, peut etre retiree par le pelerin pour liberer sa part, sauf si une reclamation est ouverte (la piece sert alors au proprietaire).
    if (r.version != expected) return #err(#stale); if (r.soldAt != null or r.claim != null) return #err(#invalid("status"));
    let ?p = Map.get(proofs, Nat.compare, r.id) else return #err(#notFound);
    ignore Map.delete(proofs, Nat.compare, r.id); proofBytes -= p.data.size(); Map.add(proofByAccount, Nat.compare, r.account, proofOf(r.account) - p.data.size());
    #ok(putRes({r with hasProof = false; version = r.version + 1; updatedAt = Time.now()}, caller, "reservation.proofRemoved")) };
  public shared ({caller}) func myReservations(offset : Nat, limit : Nat) : async BookingResult<Page<Reservation>> {
    let acc = switch (await* asAccount(caller)) { case (#ok a) a; case (#err e) return #err(e) };
    let all = reservationsWhere(func(r : Reservation) : Bool { r.account == acc }); #ok({items = page(all, offset, limit); total = all.size(); anchor = changeSeq}) };
  public shared ({caller}) func myReservation(reservation : ReservationId) : async BookingResult<Reservation> { await* mine(caller, reservation) };
  // ----- Annulation : le pelerin (son compte) ou le vendeur (droit cancelRequest). Annuler une vente rend les places, une seule fois. -----
  public shared ({caller}) func cancelReservation(reservation : ReservationId, expected : Version, reason : Text) : async BookingResult<Version> {
    if (not okText(reason, 300)) return #err(#invalid("reason")); if (anon(caller)) return #err(#unauthenticated);
    let ?r0 = Map.get(reservations, Nat.compare, reservation) else return #err(#forbidden);
    // Qui appelle ? D'abord le titulaire ; sinon le vendeur, dont le droit est lu en dernier.
    let asOwner : Bool = switch (await* asAccount(caller)) { case (#ok a) a == r0.account; case (#err(#registry)) return #err(#registry); case (#err _) false };
    if (not asOwner) { switch (await* asSeller(caller, r0.seller, #cancelRequest)) { case (?e) return #err(e); case null {} } };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);
    if (r.version != expected) return #err(#stale); if (r.status == #cancelled) return #err(#invalid("status"));
    // Une vente rend ses places aux hotels qu'elle a REELLEMENT debites, jamais a un autre, une seule fois. Decision du proprietaire (1er janvier 2027, 00 h 26) :
    // si un de ces hotels n'est plus cite par l'offre, ou a ete retire puis remis depuis (le vendeur a regle ses places a neuf), rien ne lui est rendu
    // et la reservation porte le signal « places a verifier ».
    var check : ?Time = r.placesCheckAt;
    if (r.status == #sold) { switch (Map.get(debits, Nat.compare, r.id)) { case (?ds) { ignore Map.delete(debits, Nat.compare, r.id);
        switch (Map.get(offers, Nat.compare, r.offer)) {
          case (?o) { let back = Array.filterMap<(HotelId, Nat), HotelId>(ds, func(d : (HotelId, Nat)) : ?HotelId { if (genOf(o.id, d.0) == d.1 and Array.any(o.lines, func(l : Line) : Bool { l.cited and l.hotel == d.0 })) ?d.0 else null });
            // R6 : le retour ne depasse jamais places.max et ne reduit jamais un chiffre deja saisi ; la part non rendue pose « places a verifier ».
            let n = r.travelers.size(); let cap = setting("places.max");
            if (Array.any(o.lines, func(l : Line) : Bool { l.cited and l.places + n > cap and Array.any(back, func(h : HotelId) : Bool { h == l.hotel }) })) { check := ?Time.now() };
            if (back.size() > 0) { ignore put(giveBack(o, back, n, cap), caller, "offer.placesReturned") }; if (back.size() < ds.size()) { check := ?Time.now() } };
          case null { if (ds.size() > 0) { check := ?Time.now() } } } }; case null {} } };
    Map.add(acts, Nat.compare, r.id, {actsOf(r.id) with cancelledBy = ?caller});
    #ok(putRes({r with status = #cancelled; placesCheckAt = check; cancelledAt = ?Time.now(); cancelledBySeller = ?(not asOwner); cancelReason = ?reason; version = r.version + 1; updatedAt = Time.now()}, caller, "reservation.cancelled")) };
  // ----- Vendeur -----
  public shared ({caller}) func sellerReservations(seller : Seller, filter : ReservationFilter, offset : Nat, limit : Nat) : async BookingResult<Page<Reservation>> {
    switch (await* asSeller(caller, seller, #readRequests)) { case (?e) return #err(e); case null {} };
    let all = reservationsWhere(func(r : Reservation) : Bool { r.seller == seller and (switch (filter.status) { case (?st) r.status == st; case null true }) and (switch (filter.offer) { case (?o) r.offer == o; case null true }) });
    // Le vendeur voit qu'une reclamation existe et sa date, jamais son texte.
    let masked = Array.map<Reservation, Reservation>(page(all, offset, limit), func(r : Reservation) : Reservation { switch (r.claim) { case (?c) ({r with claim = ?{at = c.at; text = ""}}); case null r } });
    #ok({items = masked; total = all.size(); anchor = changeSeq}) };
  // « Vendu » : toutes les places de l'option sont verifiees puis retirees dans la meme etape, apres la derniere attente ; sinon rien.
  public shared ({caller}) func markSold(reservation : ReservationId, expected : Version, paidXaf : Nat) : async BookingResult<Version> {
    if (paidXaf > AMOUNT_MAX * 100) return #err(#invalid("paidXaf")); if (anon(caller)) return #err(#unauthenticated);
    let ?r0 = Map.get(reservations, Nat.compare, reservation) else return #err(#forbidden);
    switch (await* asSeller(caller, r0.seller, #decideRequest)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);
    if (r.version != expected) return #err(#stale); if (r.status != #reserved) return #err(#invalid("status"));
    if (paidXaf > r.snapshot.totalXaf) return #err(#invalid("paidXaf"));
    let ?o = Map.get(offers, Nat.compare, r.offer) else return #err(#invalid("offer"));
    if (o.status != #published or publishable(o) != null) return #err(#invalid("offer"));   // offre retiree, bloquee ou agrement retire : pas de vente
    let ?cur = optionHotels(o, r.option) else return #err(#invalid("option"));
    if (not sameHotels(cur, r.hotels)) return #err(#invalid("option"));   // l'option ne cite plus les hotels du bon : on ne debite jamais un autre hotel
    let hs = r.hotels; let n = r.travelers.size();
    if (not enough(o, hs, n)) { if (r.placeAlertAt == null) { ignore putRes({r with placeAlertAt = ?Time.now(); updatedAt = Time.now()}, caller, "reservation.placeAlert") }; return #err(#full) };   // signal durable, pose une seule fois
    // R2 (regle du journal plein, A15) : « Vendu » exige sa trace. Capacite verifiee AVANT toute modification, sans attente : une ligne pour la vente,
    // une de plus pour le retrait des places. Sinon refus, rien ne change, le refus est compte pour l'alerte. L'annulation, elle, passe toujours.
    if (ordinaryEvents + (if (hs.size() > 0) 2 else 1) > MAX_EVENTS) { unlogged += 1; return #err(#unavailable) };
    if (hs.size() > 0) { ignore put(shift(o, hs, n, false), caller, "offer.placesSold") }; Map.add(debits, Nat.compare, r.id, Array.map<HotelId, (HotelId, Nat)>(hs, func(h : HotelId) : (HotelId, Nat) { (h, genOf(o.id, h)) }));
    Map.add(acts, Nat.compare, r.id, {actsOf(r.id) with soldBy = ?caller});
    #ok(putRes({r with status = #sold; soldAt = ?Time.now(); paidXaf = ?paidXaf; version = r.version + 1; updatedAt = Time.now()}, caller, "reservation.sold")) };
  // ----- Preuve de paiement : le pelerin, le vendeur concerne, ou le proprietaire (lecture journalisee) -----
  public shared ({caller}) func proof(reservation : ReservationId) : async BookingResult<Proof> {
    if (anon(caller)) return #err(#unauthenticated);
    let ?r0 = Map.get(reservations, Nat.compare, reservation) else return #err(#forbidden);
    let isOwner : Bool = switch (await* asAccount(caller)) { case (#ok a) a == r0.account; case (#err(#registry)) return #err(#registry); case (#err _) false };
    if (not isOwner) {
      let isAdmin : Bool = switch (await* asAdmin(caller)) { case null true; case (?#registry) return #err(#registry); case _ false };
      // Proprietaire : le droit et la reclamation, puis la presence de la piece, puis la trace, puis la restitution, sans attente entre ces etapes.
      // Une piece absente ne prend aucune ligne du budget des lectures.
      if (isAdmin) { let ?r1 = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound); if (r1.claim == null) return #err(#forbidden);
        let ?pa = Map.get(proofs, Nat.compare, reservation) else return #err(#notFound);
        if (not logRead(caller, "proof.readByAdmin", reservation)) return #err(#unavailable); return #ok(pa) } else { switch (await* asSeller(caller, r0.seller, #readRequests)) { case (?e) return #err(e); case null {} } } };
    let ?p = Map.get(proofs, Nat.compare, reservation) else return #err(#notFound); #ok(p) };
  // ----- Reclamation (decision du 31 decembre 2026, 23 h 57) : le pelerin l'ouvre ; le proprietaire ne lit QUE les dossiers ouverts, trace ecrite avant restitution -----
  public shared ({caller}) func openClaim(reservation : ReservationId, expected : Version, text : Text) : async BookingResult<Version> {
    if (not okText(text, 1000)) return #err(#invalid("text"));
    let r = switch (await* mine(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    if (r.version != expected) return #err(#stale); if (r.claim != null) return #err(#conflict);
    #ok(putRes({r with claim = ?{at = Time.now(); text}; version = r.version + 1; updatedAt = Time.now()}, caller, "reservation.claimOpened")) };
  public shared ({caller}) func claims(offset : Nat, limit : Nat) : async BookingResult<Page<ClaimBrief>> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let all = Array.filterMap<Reservation, ClaimBrief>(Iter.toArray(Map.values(reservations)), func(r : Reservation) : ?ClaimBrief { switch (r.claim) { case (?c) ?{reservation = r.id; code = r.code; seller = r.seller; at = c.at}; case null null } });
    // La liste aussi est une lecture du proprietaire qui exige une trace (note du contrat du lot 2) : trace d'abord, sinon refus.
    if (not logRead(caller, "claims.readByAdmin", 0)) return #err(#unavailable);
    #ok({items = page(all, offset, limit); total = all.size(); anchor = changeSeq}) };
  public shared ({caller}) func claimReservation(reservation : ReservationId) : async BookingResult<Reservation> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound); if (r.claim == null) return #err(#forbidden);
    if (not logRead(caller, "reservation.readByAdmin", reservation)) return #err(#unavailable); #ok(r) };
  // ----- Verification publique d'un numero : rien de personnel -----
  public query ({caller}) func verifyReservation(code : Text) : async BookingResult<Verification> {
    if (code.size() > 32) return #err(#invalid("code"));
    let ?id = Map.get(codeIndex, Text.compare, code) else return #err(#notFound); let ?r = Map.get(reservations, Nat.compare, id) else return #err(#notFound);
    // Decision du proprietaire (1er janvier 2027, 00 h 26) : visite libre fermee, une personne sans compte ne recoit que l'etat et le nombre de voyageurs.
    // Sans observation du registre de moins de 60 secondes, la visite est tenue pour fermee. La reponse reduite ne porte pas non plus l'heure de la vente.
    let full : Bool = recognized(caller) or (switch (freshSnap()) { case (?sn) sn.browseOpen; case null false });
    #ok({code = r.code; status = r.status; travelers = r.travelers.size(); soldAt = if (full) r.soldAt else null; sellerName = if (full) ?r.snapshot.sellerName else null; offerTitle = if (full) ?r.snapshot.offerTitle else null}) };
};
