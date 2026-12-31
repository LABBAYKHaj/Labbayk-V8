// GABARIT DE CONTRAT, lot 1 de la tranche 2, version 2. Sert uniquement a produire le fichier Candid. Aucune logique.
import Runtime "mo:core/Runtime";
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
  public type RoomPrice = {beds : ?Nat8; priceXaf : Nat};
  // Detail du forfait, pour information : montant par rubrique (billet, hebergement, visa, transport).
  public type BreakdownLine = {rubric : Rubric; amountXaf : Nat};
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
    breakdown : [BreakdownLine];
    options : [OptionInput] };
  public type Offer = {
    id : OfferId; seller : Seller; version : Version; status : OfferStatus; kind : Kind; rubric : Rubric; tier : ?Tier;
    title : Text; about : Text; departure : ?Day; return_ : ?Day; depositXaf : ?Nat; breakdown : [BreakdownLine];
    options : [Option]; places : [HotelPlaces];
    blockedReason : ?Text; createdAt : Time; updatedAt : Time };
  // ---------- Vue publique : les prix peuvent etre masques par le reglage public.prices du registre ----------
  public type PublicOption = {
    id : OptionId; optionLabel : Text; hotels : [HotelId]; bedsMax : ?Nat8;
    prices : ?[RoomPrice];             // null : prix masques (jamais zero)
    available : ?Nat;                  // le plus petit nombre de places parmi ses hotels ; null : option sans hotel, pas de compteur
    full : Bool };                     // vrai si l'un de ses hotels est a zero
  public type PublicOffer = {
    id : OfferId; version : Version; seller : Seller; sellerName : Text; kind : Kind; rubric : Rubric; tier : ?Tier;
    title : Text; about : Text; departure : ?Day; return_ : ?Day;
    pricesShown : Bool; depositXaf : ?Nat; breakdown : ?[BreakdownLine];
    options : [PublicOption];
    full : Bool;                       // vrai si toutes les options a compteur sont completes
    updatedAt : Time };
  public type OfferFilter = {kind : ?Kind; rubric : ?Rubric; seller : ?Seller; city : ?City};
  public type AdminOfferFilter = {status : ?OfferStatus; seller : ?Seller};
  // ---------- Vendeurs ----------
  public type SellerProfile = {seller : Seller; name : Text; paymentInfo : Text; hajjApproved : Bool; rubrics : [Rubric]; active : Bool};
  public type SellerSheet = {profile : SellerProfile; version : Version; hajjVersion : Version};
  public type Provider = {account : AccountId; name : Text; rubrics : [Rubric]; active : Bool; version : Version};
  public type Setting = {key : Text; value : Nat; min : Nat; max : Nat; default : Nat};
  public type Status = {offers : Nat; hotels : Nat; providers : Nat; photoBytes : Nat; events : Nat; eventsMax : Nat; unlogged : Nat;
    registryFailures : Nat; registrySyncAt : Time; browseOpen : Bool; pricesShown : Bool};
  public type Hello = {account : ?AccountId; admin : Bool; browseOpen : Bool; validUntil : Time};

  func todo<T>() : T { Runtime.trap("non construit : gabarit de contrat") };
  // ===== Plateforme. L'administrateur est celui du registre : Commerce le lui demande a chaque appel. =====
  public shared func setHajjApproved(agency : AgencyId, expected : Version, approved : Bool) : async Result<Version> { todo() };
  public shared func setProvider(account : AccountId, expected : Version, name : Text, rubrics : [Rubric], active : Bool) : async Result<Version> { todo() };
  public shared func blockOffer(offer : OfferId, expected : Version, reason : Text) : async Result<Version> { todo() };
  public shared func unblockOffer(offer : OfferId, expected : Version) : async Result<Version> { todo() };
  public shared func setSetting(key : Text, expected : Nat, value : Nat) : async Result<Nat> { todo() };
  // Lectures du proprietaire : appels verifies au registre (pas des lectures rapides).
  public shared func adminOffers(filter : AdminOfferFilter, offset : Nat, limit : Nat) : async Result<Page<Offer>> { todo() };
  public shared func providers(offset : Nat, limit : Nat) : async Result<Page<Provider>> { todo() };
  public shared func status() : async Result<Status> { todo() };
  // ===== Vendeur : agence (droit verifie au registre a chaque appel) ou prestataire agree =====
  public shared func setPaymentInfo(seller : Seller, expected : Version, paymentInfo : Text) : async Result<Version> { todo() };
  public shared func createHotel(seller : Seller, key : Text, input : HotelInput) : async Result<HotelId> { todo() };
  public shared func updateHotel(hotel : HotelId, expected : Version, input : HotelInput) : async Result<Version> { todo() };
  public shared func setHotelActive(hotel : HotelId, expected : Version, active : Bool) : async Result<Version> { todo() };
  public shared func addHotelPhoto(hotel : HotelId, expected : Version, mime : Text, data : Blob) : async Result<Version> { todo() };
  public shared func removeHotelPhoto(hotel : HotelId, expected : Version, index : Nat) : async Result<Version> { todo() };
  public shared func createOffer(seller : Seller, key : Text, input : OfferInput) : async Result<OfferId> { todo() };
  public shared func updateOffer(offer : OfferId, expected : Version, input : OfferInput) : async Result<Version> { todo() };
  public shared func publishOffer(offer : OfferId, expected : Version) : async Result<Version> { todo() };
  public shared func suspendOffer(offer : OfferId, expected : Version) : async Result<Version> { todo() };
  public shared func resumeOffer(offer : OfferId, expected : Version) : async Result<Version> { todo() };
  // Places d'un hotel dans une offre. expected : version de la ligne (0 si elle n'a jamais ete reglee).
  public shared func setPlaces(offer : OfferId, hotel : HotelId, expected : Version, places : Nat) : async Result<Version> { todo() };
  // Lectures du vendeur : appels verifies au registre. Brouillons, photos de brouillon et fiche comprises.
  public shared func sellerSheet(seller : Seller) : async Result<SellerSheet> { todo() };
  public shared func sellerOffers(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<Offer>> { todo() };
  public shared func sellerHotels(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<Hotel>> { todo() };
  public shared func sellerHotelPhoto(hotel : HotelId, index : Nat) : async Result<{mime : Text; data : Blob}> { todo() };
  // ===== Session : relit au registre le compte de l'appelant, sa qualite et les reglages =====
  public shared func hello() : async Result<Hello> { todo() };
  // ===== Lectures publiques rapides (soumises au reglage de visite libre) =====
  public query func publicOffers(filter : OfferFilter, offset : Nat, limit : Nat) : async Result<Page<PublicOffer>> { todo() };
  public query func publicOffer(offer : OfferId) : async Result<PublicOffer> { todo() };
  public query func publicHotel(hotel : HotelId) : async Result<Hotel> { todo() };
  public query func hotelPhoto(hotel : HotelId, index : Nat) : async Result<{mime : Text; data : Blob}> { todo() };
  public query func sellerProfile(seller : Seller) : async Result<SellerProfile> { todo() };
  public query func settings() : async [Setting] { todo() };
  ignore registry;
};
