// GABARIT DE CONTRAT, lots 1 et 2 de la tranche 2. Lot 1 : version 3, gelee, inchangee. Lot 2 : PROJET a relire. Sert uniquement a produire le fichier Candid. Aucune logique.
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

  func todo<T>() : T { Runtime.trap("non construit : gabarit de contrat") };
  // ===== Plateforme. L'administrateur est celui du registre : Commerce le lui demande a chaque appel. =====
  public shared func setHajjApproved(agency : AgencyId, expected : Version, approved : Bool) : async Result<Version> { todo() };
  public shared func setProvider(account : AccountId, expected : Version, name : Text, rubrics : [Rubric], active : Bool) : async Result<Version> { todo() };
  public shared func blockOffer(offer : OfferId, expected : Version, reason : Text) : async Result<Version> { todo() };
  public shared func unblockOffer(offer : OfferId, expected : Version) : async Result<Version> { todo() };
  public shared func setSetting(key : Text, expected : Version, value : Nat) : async Result<Version> { todo() };
  // Lectures du proprietaire : appels verifies au registre (pas des lectures rapides).
  public shared func adminOffers(filter : AdminOfferFilter, offset : Nat, limit : Nat) : async Result<Page<Offer>> { todo() };
  public shared func providers(offset : Nat, limit : Nat) : async Result<Page<Provider>> { todo() };
  public shared func status() : async Result<Status> { todo() };
  // ===== Vendeur : agence (droit verifie au registre a chaque appel) ou prestataire agree =====
  // Moyens de paiement : la direction de l'agence seule (ou le prestataire lui-meme) ; chaque changement est journalise.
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
  // Agence suspendue : la direction ou le commercial voit ses offres en bref pour pouvoir les retirer (droit safetyRead du registre).
  public shared func sellerOffersBrief(seller : Seller, offset : Nat, limit : Nat) : async Result<Page<OfferBrief>> { todo() };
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
  // ===== LOT 2 — Pelerin : compte verifie au registre a chaque appel (jamais une identite en argument) =====
  public shared func reserve(key : Text, input : ReserveInput) : async BookingResult<ReservationId> { todo() };
  public shared func declarePaid(reservation : ReservationId, expected : Version, paymentRef : ?Text) : async BookingResult<Version> { todo() };
  public shared func setProof(reservation : ReservationId, expected : Version, mime : Text, data : Blob) : async BookingResult<Version> { todo() };   // une seule photo ; la remplace
  public shared func removeProof(reservation : ReservationId, expected : Version) : async BookingResult<Version> { todo() };
  public shared func myReservations(offset : Nat, limit : Nat) : async BookingResult<Page<Reservation>> { todo() };
  public shared func myReservation(reservation : ReservationId) : async BookingResult<Reservation> { todo() };
  // ===== LOT 2 — Pelerin ou vendeur : annulation avec motif. Annuler une vente rend une seule fois les places. =====
  public shared func cancelReservation(reservation : ReservationId, expected : Version, reason : Text) : async BookingResult<Version> { todo() };
  // ===== LOT 2 — Vendeur (droits readRequests et decideRequest du registre) =====
  public shared func sellerReservations(seller : Seller, filter : ReservationFilter, offset : Nat, limit : Nat) : async BookingResult<Page<Reservation>> { todo() };
  // « Vendu » : verifie et retire les places de TOUS les hotels de l'option en une seule operation, ou rien (#full).
  public shared func markSold(reservation : ReservationId, expected : Version, paidXaf : Nat) : async BookingResult<Version> { todo() };
  // ===== LOT 2 — Preuve de paiement : le pelerin, le vendeur concerne, et le proprietaire (chaque lecture du proprietaire est journalisee) =====
  public shared func proof(reservation : ReservationId) : async BookingResult<Proof> { todo() };
  // ===== LOT 2 — Reclamation : ouverte par le pelerin ; le proprietaire ne lit qu'un dossier ouvert, et chaque lecture laisse une trace =====
  public shared func openClaim(reservation : ReservationId, expected : Version, text : Text) : async BookingResult<Version> { todo() };
  public shared func claims(offset : Nat, limit : Nat) : async BookingResult<Page<ClaimBrief>> { todo() };
  public shared func claimReservation(reservation : ReservationId) : async BookingResult<Reservation> { todo() };
  // ===== LOT 2 — Verification publique d'un numero de reservation =====
  public query func verifyReservation(code : Text) : async BookingResult<Verification> { todo() };
  ignore registry;
};
