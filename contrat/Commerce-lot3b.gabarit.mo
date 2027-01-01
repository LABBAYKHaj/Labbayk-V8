// GABARIT DE CONTRAT, lots 1, 2, 3a et 3b de la tranche 2. Lots 1, 2 et 3a : geles, inchanges (69 methodes). Lot 3b : PROJET version 1, a relire. Sert uniquement a produire le fichier Candid. Aucune logique.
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
  // =============================== LOT 3a : suivi apres « Vendu » — PROJET version 2, a relire, rien n'est gele ===============================
  // Les 46 methodes et tous les types des lots 1 et 2 ci-dessus sont inchanges : le lot 3a n'ajoute que des types et des methodes.
  // Aucun depot de fichier (A11 : un etat par piece). Aucun message. Aucune purge du journal. Aucun argent ne passe par la plateforme.
  // Avis et reclamations : lot 3b, contrat a part, cumulatif sur celui-ci. Rien de 3b n'est fige ici.
  public type TravelerId = Nat;   // rang du voyageur dans Reservation.travelers ; 0 = le responsable. Stable : une demande ne se modifie pas
  public type PaymentId = Nat; public type RoomId = Nat; public type ItemId = Nat;
  // Erreurs des methodes du lot 3a : celles du lot 1, plus six cas. Les types Error et BookingError restent ceux des lots 1 et 2.
  public type TrackError = {#unauthenticated; #forbidden; #notFound; #invalid : Text; #stale; #conflict; #limit; #suspended; #notOperational; #unavailable; #registry; #browseClosed; #hajjNotApproved;
    #notSold;         // l'action exige une vente active : etat « Vendu », non annulee
    #overpaid : Nat;  // versement superieur au reste du ; le nombre rendu est le reste du, en francs CFA
    #bedTaken;        // lit deja occupe
    #roomType;        // la chambre a plus de lits que le type de chambre vendu a ce voyageur
    #mixedRoom;       // hommes et femmes separes ; seule exception : un couple marie designe, seul dans une chambre de 2 (A7)
    #bedAssigned };   // couple non modifiable : l'un des voyageurs d'une paire ajoutee, retiree ou changee a deja un lit
  public type TrackResult<T> = {#ok : T; #err : TrackError};
  // Motif stable pour lequel une action est fermee a l'appelant ; l'ecran le traduit. Aucun detail sur un tiers.
  public type Block = {#role; #notSold; #cancelled; #limit; #suspended; #bedAssigned; #nothingDue};

  // ---------- Plan de suivi d'une offre : pieces demandees et cases de la liste de controle ----------
  // Les numeros (ItemId) ne changent jamais et ne sont jamais reutilises. Une ligne retiree du plan disparait des dossiers, son historique reste au journal.
  public type DocDef = {id : ItemId; title : Text};
  public type StepDef = {id : ItemId; title : Text; required : Bool};          // case cochee a la main par l'agence
  public type DocDefInput = {id : ?ItemId; title : Text};                       // id null : nouvelle ligne
  public type StepDefInput = {id : ?ItemId; title : Text; required : Bool};
  public type PlanInput = {docs : [DocDefInput]; steps : [StepDefInput]};
  public type Plan = {docs : [DocDef]; steps : [StepDef]; version : Version;
    fromModel : Bool };   // vrai : copie du modele du proprietaire, prise a la premiere vente de l'offre ; faux : regle par le vendeur

  // ---------- Versements notes par le vendeur (aucun argent ne passe par la plateforme) ----------
  public type PaymentMethod = {#cash; #mobileMoney; #bankTransfer; #other};
  public type PaymentInput = {amountXaf : Nat; paidOn : Day; method : PaymentMethod; note : Text};
  public type Payment = {
    id : PaymentId; reservation : ReservationId;
    receipt : Text;          // numero du recu, verifiable par tous ; le PDF est fabrique par l'interface a partir de cette ligne
    amountXaf : Nat; note : Text; at : Time;
    atSale : Bool;           // vrai : le montant saisi a « Vendu » (lot 2), repris ici exactement une fois s'il n'est pas nul ; nul : aucune ligne, aucun recu
    paidOn : ?Day; method : ?PaymentMethod;        // null seulement si atSale : « Vendu » ne les a pas recueillis, le service n'invente ni date ni moyen
    reversedAt : ?Time; reverseReason : ?Text };   // contre-ecriture : annotation de la ligne, pas une ligne de plus ; le recu devient « annule » et ne compte plus
  public type Ledger = {reservation : ReservationId; totalXaf : Nat;   // prix fige a la reservation
    paidXaf : Nat;           // somme des versements non annules
    dueXaf : Nat; payments : [Payment]; version : Version};
  public type ReceiptCheck = {receipt : Text; at : Time; reversed : Bool};   // verification publique : ni nom, ni montant, ni numero de reservation

  // ---------- Pieces : un etat par voyageur et par piece, sans fichier ----------
  public type DocState = {#missing; #received; #validated; #redo};   // redo : a reprendre, avec un motif
  public type DocStatus = {traveler : TravelerId; doc : ItemId; state : DocState; reason : Text; at : Time};   // aucune ligne = manquante

  // ---------- Chambres : definies par le vendeur, par offre et par hotel ; partagees entre les reservations vendues de l'offre ----------
  public type Couple = {a : TravelerId; b : TravelerId};   // les deux membres d'un couple marie, designes ; jamais deduits du nombre de couples
  public type RoomInput = {hotel : HotelId; name : Text; beds : Nat8};   // 1 a 8 lits
  // Vue du vendeur seulement : jamais rendue a un pelerin.
  public type Occupant = {reservation : ReservationId; code : Text; traveler : TravelerId; name : Text; gender : Gender; bed : Nat8};
  public type Room = {id : RoomId; offer : OfferId; hotel : HotelId; name : Text; beds : Nat8; occupants : [Occupant];
    published : Bool;        // faux : le pelerin ne voit pas encore sa chambre
    version : Version; updatedAt : Time};
  // Liste des chambres d'une offre dans un hotel. setVersion change a toute modification d'une chambre du lot (creation, reglage, retrait,
  // affectation, liberation, publication) : publishRooms l'exige, pour ne jamais publier un etat que le vendeur n'a pas relu.
  public type RoomPage = {items : [Room]; total : Nat; anchor : Nat; setVersion : Version};
  public type Spot = {room : RoomId; roomName : Text; bed : Nat8; published : Bool};
  // Place d'un voyageur dans un hotel de sa reservation : une ligne par (voyageur, hotel), qu'il ait un lit ou non.
  // version : change a chaque affectation, deplacement ou liberation de CE voyageur dans CET hotel ; assignBed et unassignBed l'exigent.
  public type Placement = {traveler : TravelerId; hotel : HotelId; spot : ?Spot; version : Version; changedAt : ?Time};
  // Ce que le pelerin recoit : seulement les voyageurs de SA reservation, et seulement quand la chambre est publiee.
  // Les occupants d'une autre reservation ne sont ni nommes ni comptes. L'ecran retrouve les noms par myReservation.
  public type MyBed = {traveler : TravelerId; hotel : HotelId; roomName : Text; bed : Nat8; changedAt : Time};

  // ---------- Liste de controle et « pret au depart » (calcule, jamais un quatrieme etat) ----------
  public type StepStatus = {step : ItemId; done : Bool; note : Text; at : Time};   // vue du vendeur : note interne
  public type MyStep = {step : ItemId; done : Bool; at : Time};                    // vue du pelerin : pas de note
  public type Progress = {
    paymentComplete : Bool;              // calcule : reste du a zero
    docsTotal : Nat; docsValidated : Nat;   // calcule : voyageurs x pieces du plan
    bedsTotal : Nat; bedsAssigned : Nat;    // calcule : voyageurs x hotels de la reservation ; 0 sans hotel
    stepsRequired : Nat; stepsDone : Nat;   // cases manuelles obligatoires
    ready : Bool };                      // vente active ET tout ce qui precede est complet ; une annulation ou une correction le retire

  // ---------- Dossier de suivi d'une reservation : un type par role, aucun champ « vide » a la place d'un champ interdit ----------
  public type FileVersions = {payments : Version; docs : Version; couples : Version; steps : Version};
  // null : action permise a l'appelant maintenant ; sinon le motif. Le service recontrole le droit a chaque ecriture.
  public type SellerAllowed = {addPayment : ?Block; paymentsLeft : Nat;
    reversePayment : ?Block; reversible : [PaymentId]; reversalsLeft : Nat;
    setDocState : ?Block; assignBed : ?Block; setStep : ?Block};
  public type SellerFile = {reservation : ReservationId; code : Text; status : ReservationStatus;
    plan : Plan; ledger : Ledger;
    docs : ?[DocStatus];     // null : l'appelant n'a pas le droit readFiles ; seuls les compteurs de progress sont rendus
    couples : [Couple]; placements : [Placement]; steps : [StepStatus]; progress : Progress;
    versions : FileVersions; allowed : SellerAllowed};
  public type MyAllowed = {setCouples : ?Block};
  public type MyFile = {reservation : ReservationId; code : Text; status : ReservationStatus;
    plan : Plan; ledger : Ledger; docs : [DocStatus];
    couples : [Couple]; beds : [MyBed]; steps : [MyStep]; progress : Progress;
    couplesVersion : Version; allowed : MyAllowed};

  // ---------- Boite du pelerin : acces durable a ses documents, fabriques par l'interface a partir des donnees figees ----------
  public type BoxKind = {#voucher; #confirmation; #receipt : PaymentId};
  public type BoxItem = {kind : BoxKind; reservation : ReservationId; number : Text; at : Time;
    void : Bool };           // recu annule par contre-ecriture, ou confirmation d'une vente annulee

  // ---------- Tableau de bord du vendeur : chiffres calcules, aucune donnee nouvelle ----------
  public type Dashboard = {at : Time;
    openRequests : Nat; activeSales : Nat; cancelledSales : Nat; cancelledRequests : Nat; travelersSold : Nat;
    receivedXaf : Nat; dueXaf : Nat;      // nets des contre-ecritures, ventes actives seulement
    incompleteFiles : Nat; readyFiles : Nat;
    departuresSoon : Nat; soonDays : Nat; // ventes actives dont le depart tombe dans les soonDays prochains jours (reglage)
    placeAlerts : Nat; placeAlertLastAt : ?Time; placesChecks : Nat; placesCheckLastAt : ?Time };   // signaux dates, distincts du stock
  // Stock actuel d'une option : le plus petit nombre de places parmi ses hotels. Jamais la somme des deux hotels d'une paire.
  public type OptionStock = {offer : OfferId; offerTitle : Text; option : OptionId; optionLabel : Text; available : ?Nat; full : Bool};
  public type TrackStatus = {payments : Nat; rooms : Nat; plans : Nat; events : Nat; eventsMax : Nat; unlogged : Nat};

  // ===== LOT 3a — Proprietaire =====
  public query func planModel() : async Plan { todo() };                                     // modele public des pieces et des cases
  public shared func setPlanModel(expected : Version, input : PlanInput) : async TrackResult<Version> { todo() };
  public shared func trackStatus() : async TrackResult<TrackStatus> { todo() };
  // ===== LOT 3a — Vendeur : operations que le registre sait deja decider, aucun droit nouveau =====
  public shared func offerPlan(offer : OfferId) : async TrackResult<Plan> { todo() };                                        // readOffers
  public shared func setOfferPlan(offer : OfferId, expected : Version, input : PlanInput) : async TrackResult<Version> { todo() };   // editOffer
  // Versement : cle de rejeu ; expected = Ledger.version. Deux versements simultanes sur le meme reste du : un seul passe, l'autre recoit stale.
  // Le droit exige (qui note, qui contre-passe) est une decision du proprietaire ; il ne change aucune signature.
  public shared func addPayment(reservation : ReservationId, key : Text, expected : Version, input : PaymentInput) : async TrackResult<PaymentId> { todo() };
  public shared func reversePayment(reservation : ReservationId, payment : PaymentId, expected : Version, reason : Text) : async TrackResult<Version> { todo() };
  public shared func setDocState(reservation : ReservationId, expected : Version, traveler : TravelerId, doc : ItemId, state : DocState, reason : Text) : async TrackResult<Version> { todo() };   // verifyDoc
  public shared func createRoom(offer : OfferId, key : Text, input : RoomInput) : async TrackResult<RoomId> { todo() };       // manageTasks
  public shared func updateRoom(room : RoomId, expected : Version, name : Text, beds : Nat8) : async TrackResult<Version> { todo() };
  public shared func removeRoom(room : RoomId, expected : Version) : async TrackResult<()> { todo() };                        // chambre vide seulement
  // Affecter ou deplacer : un voyageur a au plus un lit par hotel. DEUX preconditions, verifiees puis appliquees en une seule operation :
  // expected = Room.version de la chambre d'arrivee ; placement = Placement.version du voyageur dans cet hotel (depart compris).
  // Deux deplacements simultanes du meme voyageur vers deux chambres : un seul reussit, l'autre recoit stale.
  public shared func assignBed(room : RoomId, expected : Version, reservation : ReservationId, traveler : TravelerId, placement : Version, bed : Nat8) : async TrackResult<Version> { todo() };
  public shared func unassignBed(reservation : ReservationId, traveler : TravelerId, hotel : HotelId, placement : Version) : async TrackResult<Version> { todo() };
  // Rend la nouvelle setVersion. expected = RoomPage.setVersion lue par le vendeur.
  public shared func publishRooms(offer : OfferId, hotel : HotelId, expected : Version, published : Bool) : async TrackResult<Version> { todo() };
  public shared func offerRooms(offer : OfferId, hotel : HotelId, offset : Nat, limit : Nat) : async TrackResult<RoomPage> { todo() };   // readRequests
  public shared func setStep(reservation : ReservationId, expected : Version, step : ItemId, done : Bool, note : Text) : async TrackResult<Version> { todo() };   // manageTasks
  public shared func sellerFile(reservation : ReservationId) : async TrackResult<SellerFile> { todo() };                      // readRequests ; etats des pieces : readFiles
  public shared func dashboard(seller : Seller) : async TrackResult<Dashboard> { todo() };                                    // readRequests
  public shared func sellerStock(seller : Seller, offset : Nat, limit : Nat) : async TrackResult<Page<OptionStock>> { todo() };
  // ===== LOT 3a — Pelerin : compte verifie au registre a chaque appel =====
  public shared func myFile(reservation : ReservationId) : async TrackResult<MyFile> { todo() };
  public shared func myBox(offset : Nat, limit : Nat) : async TrackResult<Page<BoxItem>> { todo() };
  public shared func setCouples(reservation : ReservationId, expected : Version, couples : [Couple]) : async TrackResult<Version> { todo() };
  // ===== LOT 3a — Lecture publique rapide =====
  public query func verifyReceipt(receipt : Text) : async TrackResult<ReceiptCheck> { todo() };

  // =====================================================================================================================
  // LOT 3b — PROJET version 2. Avis, signalement et moderation ; cloture des reclamations ; reclamation du vendeur ;
  // lecture des versements par le proprietaire sous reclamation ouverte ; agrement Hajj porte par l'autorite du pays.
  // Ajoute au 3a sans rien y changer. Un type par destinataire : aucun champ « vide selon le role ».
  // =====================================================================================================================
  public type ReviewId = Nat; public type CaseId = Nat;
  // Erreurs des methodes du lot 3b : celles du lot 1, plus quatre cas. Error, BookingError et TrackError restent ceux des lots precedents.
  public type CareError = {#unauthenticated; #forbidden; #notFound; #invalid : Text; #stale; #conflict; #limit; #suspended; #notOperational; #unavailable; #registry; #browseClosed; #hajjNotApproved;
    #notSold;         // l'action exige que la reservation ait ete vendue (un avis se donne a partir de « Vendu »)
    #tooLate;         // delai depasse : modification d'un avis, premier avis apres l'annulation d'une vente, nouvelle reclamation apres une cloture
    #noClaim;         // la lecture exige une reclamation du pelerin OUVERTE sur cette reservation
    #closed };        // dossier deja clos
  public type CareResult<T> = {#ok : T; #err : CareError};

  // ---------- Avis : un par reservation vendue ; note de 1 a 5 ; commentaire de 1 000 signes au plus ----------
  public type ReviewInput = {rating : Nat8; comment : Text;
    displayName : Text };    // prenom d'affichage choisi par l'auteur ; jamais tire du nom d'un voyageur
  public type Reply = {text : Text; at : Time};   // reponse de l'agence : une seule, non modifiable
  // Vue de l'AUTEUR : il retrouve sa reservation et voit si son avis est masque.
  public type MyReview = {id : ReviewId; reservation : ReservationId; seller : Seller; offer : OfferId; offerTitle : Text;
    rating : Nat8; comment : Text; displayName : Text; at : Time; editedAt : ?Time;
    reply : ?Reply; hidden : Bool; version : Version};
  // Droit de l'auteur, servi par Commerce : l'ecran ne le deduit jamais de « review = null ».
  //   review = null, post = null        : premier depot permis ; until = null tant que la vente tient, sinon fin des 30 jours apres l'annulation (A18)
  //   review = ?avis, post = null       : modification permise jusqu'a until
  //   post = ?#notSold                  : la reservation n'a jamais ete vendue
  //   post = ?#tooLate                  : delai depasse ; until rappelle l'echeance passee
  public type ReviewBlock = {#notSold; #tooLate};
  public type MyReviewState = {review : ?MyReview; post : ?ReviewBlock; until : ?Time};
  // Vue du VENDEUR : ni reservation, ni compte, ni numero public. L'avis ne designe pas son auteur a l'agence.
  public type SellerReview = {id : ReviewId; offer : OfferId; offerTitle : Text;
    rating : Nat8; comment : Text; displayName : Text; at : Time; editedAt : ?Time;
    reply : ?Reply; hidden : Bool; version : Version};
  // Vue PUBLIQUE : seulement les avis visibles.
  public type PublicReview = {id : ReviewId; seller : Seller; offer : OfferId; offerTitle : Text;
    rating : Nat8; comment : Text; displayName : Text; at : Time; editedAt : ?Time; reply : ?Reply};
  public type ReviewFilter = {seller : ?Seller; offer : ?OfferId};
  public type Rating = {average100 : Nat; count : Nat};   // moyenne x 100 des avis visibles ; rendue seulement a partir du seuil regle (3 au depart)
  // Vue du PROPRIETAIRE pour la moderation : l'avis signale ou masque, sans reservation ni compte de l'auteur ni des signalants.
  // Un avis masque sans signalement a reports = 0 et lastReason = lastAt = null ; hiddenReason et hiddenAt portent le dernier masquage.
  public type ReviewReport = {review : ReviewId; seller : Seller; offer : OfferId; offerTitle : Text;
    rating : Nat8; comment : Text; displayName : Text; at : Time; reply : ?Reply; hidden : Bool; version : Version;
    reports : Nat; lastReason : ?Text; lastAt : ?Time; hiddenReason : ?Text; hiddenAt : ?Time};

  // ---------- Reclamation du pelerin, une fois CLOSE. Ouverte, elle reste dans Reservation.claim (lot 2), qui redevient null a la cloture. ----------
  public type MyClosedClaim = {id : CaseId; reservation : ReservationId; code : Text; openedAt : Time; text : Text; closedAt : Time; conclusion : Text};
  public type SellerClosedClaim = {id : CaseId; reservation : ReservationId; code : Text; openedAt : Time; closedAt : Time; conclusion : Text};   // sans le texte du pelerin
  public type AdminClosedClaim = {id : CaseId; reservation : ReservationId; code : Text; seller : Seller; openedAt : Time; closedAt : Time; conclusion : Text};   // sans le texte : la lecture du proprietaire cesse a la cloture
  // Droit du pelerin d'ouvrir une reclamation, servi par Commerce. open = null : permis ; until = null : aucune echeance (aucune cloture anterieure),
  // sinon fin du delai apres la derniere cloture (claim.reopenDays, 30 au depart). #alreadyOpen : une reclamation est ouverte. #tooLate : delai depasse.
  public type ClaimBlock = {#alreadyOpen; #tooLate};
  public type ClaimRight = {open : ?ClaimBlock; until : ?Time};

  // ---------- Reclamation du VENDEUR : dossier distinct. Elle n'ouvre aucune lecture de la reservation, du contact, de la preuve ni des versements, et ne fige rien. ----------
  public type SellerCase = {id : CaseId; reservation : ReservationId; code : Text; at : Time; text : Text;
    closedAt : ?Time; conclusion : ?Text; version : Version};                       // vue du vendeur qui l'a ouverte
  public type AdminSellerCase = {id : CaseId; reservation : ReservationId; code : Text; seller : Seller; status : ReservationStatus; at : Time; text : Text;
    closedAt : ?Time; conclusion : ?Text; version : Version};                       // vue du proprietaire
  // Vue du PELERIN (A18) : un element par reclamation du vendeur, avec sa seule date d'ouverture. Ni numero, ni etat, ni texte, ni conclusion :
  // la reponse est la meme avant et apres la cloture du dossier.
  public type CaseNotice = {at : Time};

  // ---------- Agrement Hajj : Labbayk ne le delivre pas ; il enregistre et affiche la decision de l'autorite du pays (ticket n° 42, etape 2) ----------
  public type HajjApprovalInput = {country : Text;      // code du pays de l'agence, deux lettres
    authority : Text;        // nom de l'autorite qui a delivre l'agrement
    number : Text;           // numero de l'agrement, tel qu'il figure sur le document officiel
    season : Nat32;          // saison du Hajj, annee hegirienne (par exemple 1448)
    validUntil : Day };      // dernier jour de validite ; passe ce jour, l'agrement est echu
  public type HajjApproval = {agency : AgencyId; country : Text; authority : Text; number : Text; season : Nat32; validUntil : Day;
    expired : Bool; recordedAt : Time};                                              // vue de l'agence concernee et du proprietaire
  // version : LE compteur d'agrement de l'agence, le meme que SellerSheet.hajjVersion du lot 1. Il avance a chaque octroi, renouvellement et retrait,
  // et ne revient jamais en arriere. approval = null : aucun agrement enregistre, ou agrement retire ; la version reste lisible pour l'acte suivant.
  public type HajjApprovalState = {version : Version; approval : ?HajjApproval};
  public type PublicHajjApproval = {authority : Text; country : Text; number : Text; season : Nat32; validUntil : Day};   // vue publique : seulement un agrement en cours
  public type CareStatus = {reviews : Nat; hiddenReviews : Nat; reviewReports : Nat; openClaims : Nat; closedClaims : Nat; openSellerCases : Nat; closedSellerCases : Nat;
    hajjApprovals : Nat; hajjExpired : Nat};

  // ===== LOT 3b — Proprietaire =====
  // Cloture d'une reclamation du pelerin : conclusion ecrite, lisible du pelerin et de l'agence ; trace obligatoire. Met fin a la lecture
  // exceptionnelle du proprietaire et leve le verrou de la preuve pose par la reclamation (une preuve figee par « Vendu » le reste, A16).
  public shared func closeClaim(reservation : ReservationId, expected : Version, conclusion : Text) : async CareResult<Version> { todo() };
  public shared func closedClaims(offset : Nat, limit : Nat) : async CareResult<Page<AdminClosedClaim>> { todo() };
  // Versements d'une reservation : seulement tant qu'une reclamation du pelerin est ouverte ; chaque lecture tracee, refusee si la trace est impossible.
  public shared func claimLedger(reservation : ReservationId) : async CareResult<Ledger> { todo() };
  public shared func sellerCases(open : Bool, offset : Nat, limit : Nat) : async CareResult<Page<AdminSellerCase>> { todo() };
  public shared func closeSellerCase(id : CaseId, expected : Version, conclusion : Text) : async CareResult<Version> { todo() };
  // hidden = false : avis visibles ayant au moins un signalement. hidden = true : TOUS les avis masques, signales ou non, avec leur version,
  // pour que le proprietaire puisse toujours relire et retablir ce qu'il a masque.
  public shared func reviewReports(hidden : Bool, offset : Nat, limit : Nat) : async CareResult<Page<ReviewReport>> { todo() };
  // Masquer passe toujours (retrait de surete) ; retablir exige la trace. Un avis masque sort des listes publiques et des moyennes.
  public shared func setReviewHidden(review : ReviewId, expected : Version, hidden : Bool, reason : Text) : async CareResult<Version> { todo() };
  // SEULE voie d'octroi : enregistrer ou renouveler l'agrement Hajj d'une agence, d'apres le document officiel ; trace obligatoire.
  // expected = HajjApprovalState.version (= SellerSheet.hajjVersion) ; une version perimee rend #stale.
  // SEULE voie de retrait : setHajjApproved(agence, version, false) du lot 1, jamais empeche ; il efface le detail et avance le meme compteur.
  // setHajjApproved(agence, version, true) n'accorde plus rien : #invalid("approval"), sans effet ni trace.
  public shared func setHajjApproval(agency : AgencyId, expected : Version, input : HajjApprovalInput) : async CareResult<Version> { todo() };
  public shared func careStatus() : async CareResult<CareStatus> { todo() };
  // ===== LOT 3b — Vendeur : droits existants du registre, aucun droit nouveau =====
  public shared func sellerReviews(seller : Seller, offset : Nat, limit : Nat) : async CareResult<Page<SellerReview>> { todo() };           // readRequests
  public shared func replyReview(review : ReviewId, expected : Version, text : Text) : async CareResult<Version> { todo() };                // decideRequest ; une seule reponse
  public shared func sellerClosedClaims(seller : Seller, offset : Nat, limit : Nat) : async CareResult<Page<SellerClosedClaim>> { todo() }; // readRequests
  public shared func openSellerCase(reservation : ReservationId, key : Text, text : Text) : async CareResult<CaseId> { todo() };            // manageTeam pour une agence, ou le prestataire lui-meme ; cle de rejeu
  public shared func mySellerCases(seller : Seller, offset : Nat, limit : Nat) : async CareResult<Page<SellerCase>> { todo() };
  public shared func sellerHajjApproval(agency : AgencyId) : async CareResult<HajjApprovalState> { todo() };                                // readOffers ; le proprietaire aussi
  // ===== LOT 3b — Pelerin : compte verifie au registre a chaque appel =====
  // Avis : expected = 0 pour le premier depot, sinon MyReview.version. Possible des « Vendu » ; modifiable 30 jours ; apres l'annulation d'une vente,
  // le premier depot reste possible pendant les 30 jours qui suivent l'annulation (A18). Un avis deja publie est garde apres l'annulation.
  // Refus : #notSold (jamais vendue), #tooLate (delai depasse), #stale (version perimee), #conflict (premier depot alors qu'un avis existe).
  public shared func postReview(reservation : ReservationId, expected : Version, input : ReviewInput) : async CareResult<Version> { todo() };
  public shared func myReview(reservation : ReservationId) : async CareResult<MyReviewState> { todo() };
  // Nouvelle reclamation : openClaim du lot 2, signature inchangee. Refus rendus par cette methode : #conflict si une reclamation est deja ouverte,
  // #forbidden si le delai apres la derniere cloture est depasse. claimRight dit d'avance lequel s'applique, avec l'echeance.
  public shared func claimRight(reservation : ReservationId) : async CareResult<ClaimRight> { todo() };
  public shared func reportReview(review : ReviewId, reason : Text) : async CareResult<()> { todo() };                                      // tout inscrit ; une fois par personne et par avis
  public shared func myClosedClaims(reservation : ReservationId, offset : Nat, limit : Nat) : async CareResult<Page<MyClosedClaim>> { todo() };
  public shared func caseNotices(reservation : ReservationId) : async CareResult<[CaseNotice]> { todo() };                                  // reclamations du vendeur sur SA reservation : existence et date
  // ===== LOT 3b — Lectures publiques rapides (soumises au reglage de visite libre, comme le catalogue) =====
  public query func publicReviews(filter : ReviewFilter, offset : Nat, limit : Nat) : async CareResult<Page<PublicReview>> { todo() };
  public query func sellerRating(seller : Seller) : async CareResult<?Rating> { todo() };
  public query func offerRating(offer : OfferId) : async CareResult<?Rating> { todo() };
  public query func hajjApproval(agency : AgencyId) : async CareResult<?PublicHajjApproval> { todo() };                                     // null : aucun agrement en cours (absent, retire ou echu)
  ignore registry;
};
