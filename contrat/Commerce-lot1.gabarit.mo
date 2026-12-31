// GABARIT DE CONTRAT, lot 1 de la tranche 2. Sert uniquement a produire le fichier Candid. Aucune logique.
import Runtime "mo:core/Runtime";
persistent actor class Commerce(registry : Principal, installer : Principal) {
  public type AgencyId = Nat; public type AccountId = Nat; public type OfferId = Nat; public type HotelId = Nat; public type OptionId = Nat;
  public type Time = Int; public type Version = Nat;
  public type Day = Nat32; // date civile AAAAMMJJ, sans heure ni fuseau
  public type Error = {
    #unauthenticated; #forbidden; #notFound; #invalid : Text; #stale; #conflict; #limit;
    #suspended; #notOperational; #unavailable;
    #registry;        // le registre n'a pas repondu : rien n'a ete ecrit, l'appel peut etre rejoue avec la meme cle
    #browseClosed;    // visite libre fermee par le proprietaire : il faut un compte
    #hajjNotApproved; // offre Hajj par une agence non agreee
  };
  public type Result<T> = {#ok : T; #err : Error};
  public type Page<T> = {items : [T]; total : Nat; stateSeq : Nat};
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
  // ---------- Offres ----------
  // Une option = un choix d'hebergement dans l'offre. Hajj : une paire La Mecque + Medine. Omra : un hotel, ou aucun.
  public type OptionInput = {
    optionLabel : Text; hotels : [HotelId];  // 0, 1 ou 2 hotels
    priceXaf : Nat;                    // prix par personne, francs CFA
    places : ?Nat;                     // places disponibles, reglees par le vendeur ; null : pas de compteur (offre sans hotel)
    bedsMax : ?Nat8;                   // information : lits au plus par chambre (2 a 8)
    roomTypes : [Nat8] };              // information, Omra : types de chambre proposes (2 a 8 lits)
  public type Option = {id : OptionId; optionLabel : Text; hotels : [HotelId]; priceXaf : Nat; places : ?Nat; bedsMax : ?Nat8; roomTypes : [Nat8]};
  public type OfferInput = {
    kind : Kind; rubric : Rubric; tier : ?Tier; title : Text; about : Text;
    departure : ?Day; return_ : ?Day; depositXaf : ?Nat; // acompte demande par personne, information
    options : [OptionInput] };
  public type Offer = {
    id : OfferId; seller : Seller; version : Version; status : OfferStatus; kind : Kind; rubric : Rubric; tier : ?Tier;
    title : Text; about : Text; departure : ?Day; return_ : ?Day; depositXaf : ?Nat; options : [Option];
    blockedReason : ?Text; createdAt : Time; updatedAt : Time };
  public type PublicOffer = {
    id : OfferId; seller : Seller; sellerName : Text; kind : Kind; rubric : Rubric; tier : ?Tier; title : Text; about : Text;
    departure : ?Day; return_ : ?Day; depositXaf : ?Nat; options : [Option]; full : Bool; updatedAt : Time };
  public type OfferFilter = {kind : ?Kind; rubric : ?Rubric; seller : ?Seller; city : ?City};
  // ---------- Vendeurs ----------
  public type SellerProfile = {seller : Seller; version : Version; name : Text; paymentInfo : Text; hajjApproved : Bool; rubrics : [Rubric]; active : Bool};
  public type Provider = {account : AccountId; name : Text; rubrics : [Rubric]; active : Bool; version : Version};
  public type Setting = {key : Text; value : Nat; min : Nat; max : Nat; default : Nat};
  public type Status = {offers : Nat; hotels : Nat; providers : Nat; photoBytes : Nat; events : Nat; eventsMax : Nat; unlogged : Nat; registryFailures : Nat};

  func todo<T>() : T { Runtime.trap("non construit : gabarit de contrat") };
  // ===== Plateforme (administrateur) =====
  public shared func setHajjApproved(agency : AgencyId, approved : Bool) : async Result<Version> { todo() };
  public shared func setProvider(account : AccountId, name : Text, rubrics : [Rubric], active : Bool) : async Result<Version> { todo() };
  public shared func blockOffer(offer : OfferId, expected : Version, reason : Text) : async Result<Version> { todo() };
  public shared func unblockOffer(offer : OfferId, expected : Version) : async Result<Version> { todo() };
  public shared func setSetting(key : Text, value : Nat) : async Result<Nat> { todo() };
  public query func providers(offset : Nat, limit : Nat) : async Result<Page<Provider>> { todo() };
  public query func status() : async Result<Status> { todo() };
  // ===== Vendeur : agence (droits lus au registre) ou prestataire agree =====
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
  // Le vendeur regle lui-meme ses places : il vend aussi hors plateforme.
  public shared func setPlaces(offer : OfferId, option : OptionId, expected : Version, places : ?Nat) : async Result<Version> { todo() };
  public query func sellerOffers(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<Offer>> { todo() };
  public query func sellerHotels(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<Hotel>> { todo() };
  // ===== Session : relit au registre le compte de l'appelant et le reglage de visite libre =====
  public shared func hello() : async Result<{account : ?AccountId; browseOpen : Bool; validUntil : Time}> { todo() };
  // ===== Lectures publiques (soumises au reglage de visite libre) =====
  public query func publicOffers(filter : OfferFilter, offset : Nat, limit : Nat) : async Result<Page<PublicOffer>> { todo() };
  public query func publicOffer(offer : OfferId) : async Result<PublicOffer> { todo() };
  public query func publicHotel(hotel : HotelId) : async Result<Hotel> { todo() };
  public query func hotelPhoto(hotel : HotelId, index : Nat) : async Result<{mime : Text; data : Blob}> { todo() };
  public query func sellerProfile(seller : Seller) : async Result<SellerProfile> { todo() };
  public query func settings() : async [Setting] { todo() };
  ignore (registry, installer);
};
