// LABBAYK V8 — service Commerce, tranche 2. Contrats geles : contrat/Commerce-lot1.did, contrat/Commerce-lot2.did, contrat/Commerce-lot3a.did (suivi apres « Vendu »).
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
  // =============================== LOT 3a : suivi apres « Vendu » (contrat gele, 83108352…) ===============================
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
  // =====================================================================================================================
  // LOT 3b (contrat gele contrat/Commerce-lot3b.did, eff3bb8a…). Avis, signalement et moderation ; cloture des reclamations ; reclamation du vendeur ;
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


  // ======================= Registre : seule source des comptes, des droits et de l'administrateur =======================
  type RError = {#recoveryRequired; #conflict; #expired; #notOperational; #invalid : Text; #forbidden; #limit; #alreadyLinked; #stale; #notFound; #unauthenticated; #policyRequired; #suspended; #unavailable};
  type RResult<T> = {#ok : T; #err : RError};
  type ROperation = {#createDraft; #editOffer; #publishOffer; #suspendOffer; #resumeOffer; #readOffers; #safetyRead; #manageTeam; #readRequests; #decideRequest; #cancelRequest; #readFiles; #verifyDoc; #manageTasks};   // lot 3a : trois operations que le registre sait deja decider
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
  transient let RENEW_NS : Int = 20_000_000_000;   // hello() : dans les 20 dernieres secondes d'une reconnaissance, le registre est redemande (renouvellement anticipe)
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
    ("payments.perReservation", 1, 200, 50),                           // lot 3a : versements non annules par reservation
    ("payments.reversalsPerReservation", 1, 200, 50),                  // lot 3a : contre-ecritures par reservation
    ("plan.docs", 0, 30, 10),                                          // lot 3a : pieces par plan de suivi
    ("plan.steps", 0, 40, 15),                                         // lot 3a : cases par plan de suivi
    ("rooms.perOffer", 1, 5_000, 500),                                 // lot 3a : chambres par offre
    ("dashboard.soonDays", 1, 365, 30),                                // lot 3a : fenetre des departs proches, en jours
    ("couples.lockOnBed", 0, 1, 1),                                    // lot 3a : INTERRUPTEUR. 1 : un couple ne se modifie plus tant qu'un de ses membres a un lit (proprietaire, 1er janvier 2027, 19 h 17)
    ("review.editDays", 1, 365, 30),                                   // lot 3b : jours pendant lesquels l'auteur peut modifier son avis
    ("review.afterCancelDays", 1, 365, 30),                            // lot 3b : jours apres l'annulation d'une vente pour un premier avis (A18) ; jamais zero : ce droit ne se ferme pas par reglage
    ("review.ratingMin", 1, 1_000, 3),                                 // lot 3b : avis visibles a partir desquels la moyenne et le nombre sont affiches
    ("review.commentMax", 100, 1_000, 1_000),                          // lot 3b : signes au plus dans un avis et dans la reponse de l'agence
    ("reports.perDay", 1, 100, 10),                                    // lot 3b : signalements par personne et par jour
    ("claim.reopenDays", 1, 365, 30),                                  // lot 3b : jours apres une cloture pour ouvrir une nouvelle reclamation
    ("sellerCases.openPerSeller", 1, 1_000, 20),                       // lot 3b : reclamations ouvertes en meme temps par vendeur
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
  // LOT 3b — detail de l'agrement Hajj d'une agence, tel qu'il figure sur le document officiel. by : auteur de l'enregistrement, jamais rendu.
  type HajjRow = {country : Text; authority : Text; number : Text; season : Nat32; validUntil : Day; recordedAt : Time; by : Principal};
  let hajjRows = Map.empty<Nat, HajjRow>();
  func civilDays(d : Day) : Int {   // jours depuis le 1er janvier 1970 d'une date AAAAMMJJ valide
    let n = Nat32.toNat(d); let y0 : Int = n / 10000; let m : Int = (n / 100) % 100; let dd : Int = n % 100;
    let y : Int = if (m <= 2) y0 - 1 else y0; let era : Int = y / 400; let yoe : Int = y - era * 400; let mp : Int = (m + 9) % 12;
    let doy : Int = (153 * mp + 2) / 5 + dd - 1; let doe : Int = yoe * 365 + yoe / 4 - yoe / 100 + doy; era * 146097 + doe - 719468 };
  // validUntil est le DERNIER jour de validite : l'agrement est echu des le jour suivant (jour compte en temps universel).
  func hajjPast(validUntil : Day) : Bool { Time.now() / DAY_NS > civilDays(validUntil) };
  // Agrement Hajj EN COURS (A18) : l'indicateur du lot 1 ne suffit pas ; il faut le document complet, non echu.
  func hajjOk(s : Seller) : Bool { switch s {
    case (#agency a) { if (not sellerRow(s).hajjApproved) return false; switch (Map.get(hajjRows, Nat.compare, a)) { case (?h) not hajjPast(h.validUntil); case null false } };
    case (#provider _) false } };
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
  system func inspect({caller : Principal; arg : Blob; msg : {#reserve : Any; #declarePaid : Any; #setProof : Any; #removeProof : Any; #myReservations : Any; #myReservation : Any; #cancelReservation : Any; #sellerReservations : Any; #markSold : Any; #proof : Any; #openClaim : Any; #claims : Any; #claimReservation : Any; #verifyReservation : Any; #planModel : Any; #setPlanModel : Any; #trackStatus : Any; #offerPlan : Any; #setOfferPlan : Any; #addPayment : Any; #reversePayment : Any; #setDocState : Any; #createRoom : Any; #updateRoom : Any; #removeRoom : Any; #assignBed : Any; #unassignBed : Any; #publishRooms : Any; #offerRooms : Any; #setStep : Any; #sellerFile : Any; #dashboard : Any; #sellerStock : Any; #myFile : Any; #myBox : Any; #setCouples : Any; #verifyReceipt : Any; #closeClaim : Any; #closedClaims : Any; #claimLedger : Any; #sellerCases : Any; #closeSellerCase : Any; #reviewReports : Any; #setReviewHidden : Any; #setHajjApproval : Any; #careStatus : Any; #sellerReviews : Any; #replyReview : Any; #sellerClosedClaims : Any; #openSellerCase : Any; #mySellerCases : Any; #sellerHajjApproval : Any; #postReview : Any; #myReview : Any; #claimRight : Any; #reportReview : Any; #myClosedClaims : Any; #caseNotices : Any; #publicReviews : Any; #sellerRating : Any; #offerRating : Any; #hajjApproval : Any; #addHotelPhoto : Any; #adminOffers : Any; #blockOffer : Any; #createHotel : Any; #createOffer : Any; #hello : Any; #hotelPhoto : Any; #providers : Any; #publicHotel : Any; #publicOffer : Any; #publicOffers : Any; #publishOffer : Any; #removeHotelPhoto : Any; #resumeOffer : Any; #sellerHotelPhoto : Any; #sellerHotels : Any; #sellerOffers : Any; #sellerOffersBrief : Any; #sellerProfile : Any; #sellerSheet : Any; #setHajjApproved : Any; #setHotelActive : Any; #setPaymentInfo : Any; #setPlaces : Any; #setProvider : Any; #setSetting : Any; #settings : Any; #status : Any; #suspendOffer : Any; #unblockOffer : Any; #updateHotel : Any; #updateOffer : Any}}) : Bool {
    switch msg {
      // Lectures ouvertes au visiteur, et hello() : l'anonyme y est admis.
      case (#hotelPhoto _ or #publicHotel _ or #publicOffer _ or #publicOffers _ or #sellerProfile _ or #settings _ or #hello _ or #verifyReservation _ or #verifyReceipt _ or #planModel _ or #publicReviews _ or #sellerRating _ or #offerRating _ or #hajjApproval _) arg.size() <= ARG_SMALL;
      case (#addHotelPhoto _ or #setProof _) not anon(caller) and arg.size() <= setting("photo.maxBytes") + ARG_PHOTO_EXTRA;
      case (#createOffer _ or #updateOffer _) not anon(caller) and arg.size() <= ARG_OFFER;
      case (#setPlanModel _ or #setOfferPlan _) not anon(caller) and arg.size() <= ARG_OFFER;   // lot 3a : un plan porte jusqu'a 70 titres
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
      case (#agency _) { if (r.kind == #hajj and not hajjOk(r.seller)) return ?#hajjNotApproved };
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
      case (#agency a) { let ?s = Map.get(seen, Nat.compare, a) else return null; if (s.state != #active) return null; if (r.kind == #hajj and not hajjOk(r.seller)) return null; ?s.name };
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
    // LOT 3b : cette methode ne fait plus que RETIRER. Accorder ou renouveler passe par setHajjApproval, avec le document complet : ici, sans effet ni trace.
    if (approved) return #err(#invalid("approval"));
    let t0 = Time.now();
    let exists : Bool = try { let fa = reg.isAdmin(caller); let fb = reg.agenciesBrief([agency]); let ra = await fa; let rb = await fb;
      if (late(t0)) { registryFailures += 1; return #err(#registry) };   // droit du proprietaire lu depuis 60 secondes ou plus : rien n'est ecrit
      switch ra { case (#ok true) {}; case (#ok false) return #err(#forbidden); case (#err e) return #err(mapErr(e)) };
      switch rb { case (#ok x) x.items.size() == 1; case (#err e) return #err(mapErr(e)) } } catch (_) { return #err(#registry) };
    if (not exists) return #err(#notFound);   // jamais d'agrement pose d'avance sur un numero d'agence qui n'existe pas
    let s = #agency agency; let r = sellerRow(s); if (r.hajjVersion != expected) return #err(#stale);
    // Retirer est un retrait de surete, jamais empeche : il passe, et l'omission de trace est comptee.
    let n = {r with hajjApproved = false; hajjVersion = r.hajjVersion + 1}; Map.add(sellers, Text.compare, sellerKey(s), n); changeSeq += 1;
    ignore Map.delete(hajjRows, Nat.compare, agency);   // le detail est efface ; le compteur, lui, ne recule jamais
    logSensitive(caller, "hajj.withdrawn", agency); #ok(n.hajjVersion) };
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
    #ok({profile = {seller; name; hajjApproved = hajjOk(seller); rubrics; active = true}; paymentInfo = r.paymentInfo; version = r.version; hajjVersion = r.hajjVersion}) };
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
  // Renouvellement anticipe : dans les RENEW_NS qui precedent l'echeance, le registre est REDEMANDE ; la nouvelle reconnaissance vaut 60 secondes depuis le depart
  // de CE nouvel appel. Aucune reconnaissance ne vit donc plus de 60 secondes apres la question au registre qui la fonde (regle inchangee). Si ce renouvellement
  // n'aboutit pas, la reconnaissance en place est rendue telle quelle, avec son echeance d'origine : rien n'est prolonge sans reponse du registre.
  public shared ({caller}) func hello() : async Result<Hello> {
    let now = Time.now();
    if (anon(caller)) { let ?s = freshSnap() else return #err(#unavailable); return #ok({account = null; admin = false; browseOpen = s.browseOpen; validUntil = s.seenAt + FRESH_NS}) };
    var renewing = false;
    switch (Map.get(known, Principal.compare, caller)) { case (?k) { if (k.until > now) { if (k.until - now > RENEW_NS) return #ok({account = k.account; admin = k.admin; browseOpen = k.browseOpen; validUntil = k.until}); renewing := true } }; case null {} };
    // Renouvellement non abouti : la reconnaissance encore en place et non echue est rendue inchangee ; sinon l'erreur.
    func back(e : Error) : Result<Hello> {
      if (renewing) { switch (Map.get(known, Principal.compare, caller)) { case (?k) { if (k.until > Time.now()) return #ok({account = k.account; admin = k.admin; browseOpen = k.browseOpen; validUntil = k.until}) }; case null {} } };
      #err(e) };
    let f0 = Map.get(flights, Principal.compare, caller);
    if (f0 == null and Map.size(flights) >= KNOWN_MAX) return back(#unavailable);   // suivi borne
    Map.add(flights, Principal.compare, caller, switch f0 { case (?f) ({f with count = f.count + 1}); case null ({count = 1; doneStart = -1; donePositive = false}) });
    // Sortie de l'appel, sur TOUS les chemins. done = ?reconnu quand une reponse complete et a temps a ete obtenue ; elle devient la reference si elle est
    // partie plus tard que la precedente (a depart egal, un refus l'emporte).
    func leave(done : ?Bool) { let ?f = Map.get(flights, Principal.compare, caller) else return;
      let g : Flight = switch done { case (?pos) { if (now > f.doneStart or (now == f.doneStart and not pos)) ({f with doneStart = now; donePositive = pos}) else f }; case null f };
      if (g.count <= 1) { ignore Map.delete(flights, Principal.compare, caller) } else { Map.add(flights, Principal.compare, caller, {g with count = g.count - 1 : Nat}) } };
    try {
      let fa = reg.accountOf(caller); let fb = reg.isAdmin(caller); let fs = reg.settings();
      let ra = await fa; let rb = await fb; let ss = await fs;
      if (late(now)) { leave(null); return back(#registry) };   // reponse arrivee 60 secondes ou plus apres le depart : deja echue, ni retenue ni rendue
      let account : ?AccountId = switch ra { case (#ok a) a; case (#err e) { leave(null); return back(mapErr(e)) } };
      let admin : Bool = switch rb { case (#ok b) b; case (#err e) { leave(null); return back(mapErr(e)) } };
      let positive = account != null or admin;
      // Une reponse plus recente du meme appelant a deja ete traitee : celle-ci est perimee, meme arrivee dans les 60 secondes.
      let stale = switch (Map.get(flights, Principal.compare, caller)) { case (?f) now < f.doneStart or (now == f.doneStart and positive and not f.donePositive); case null false };
      leave(?positive);
      if (stale) return back(#registry);
      // Le registre ne reconnait plus l'appelant : sa reconnaissance gardee est retiree aussitot (A1, A2 : tenir compte des retraits).
      if (not positive) { ignore Map.delete(known, Principal.compare, caller) };
      let k : Known = {account; admin; browseOpen = flag(ss, "public.browse"); until = now + FRESH_NS};   // compte depuis le depart de l'appel
      // Seul un appelant reconnu (compte ou proprietaire) est retenu : des cles sans compte ne peuvent pas remplir la table.
      // Une reponse lente ne remplace jamais une reconnaissance plus recente du meme appelant (appel parti plus tard, revenu plus tot).
      let newer = switch (Map.get(known, Principal.compare, caller)) { case (?cur) cur.until > k.until; case null false };
      if (not newer) {
      if (account != null or admin) { if (Map.size(known) < KNOWN_MAX or Map.containsKey(known, Principal.compare, caller)) Map.add(known, Principal.compare, caller, k) } };
      #ok({account; admin; browseOpen = k.browseOpen; validUntil = k.until})
    } catch (_) { leave(null); back(#registry) } };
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
        #ok({seller; name = s.name; hajjApproved = hajjOk(seller); rubrics = [#package, #ticket, #lodging, #visa, #transport]; active = true}) };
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
    if (r.status == #sold) vacate(r, caller);   // lot 3a : vente annulee, ses voyageurs quittent leurs chambres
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
    // A18 (lot 3b) : agrement Hajj retire ou echu, la demande est gardee et reste annulable, mais « Vendu » est refuse tant que l'agrement n'est pas en cours.
    // Le genre est lu sur le bon fige ET sur l'offre : changer le genre de l'offre apres coup ne fait pas passer une demande Hajj.
    if ((o.kind == #hajj or r.snapshot.kind == #hajj) and not hajjOk(o.seller)) return #err(#hajjNotApproved);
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
    let sold : Reservation = {r with status = #sold; soldAt = ?Time.now(); paidXaf = ?paidXaf; version = r.version + 1; updatedAt = Time.now()}; let v = putRes(sold, caller, "reservation.sold");
    // Lot 3a : le modele du proprietaire est copie dans l'offre a sa premiere vente ; le montant saisi est repris comme ligne de versement (sinon a la premiere lecture).
    ignore planOf(sold.offer); ignore ensureAtSale<system>(sold); #ok(v) };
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
    if (claimRightOf(r).open != null) return #err(#forbidden);   // lot 3b : delai depasse apres la derniere cloture (claimRight dit « tooLate » et l'echeance)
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
  // =============================== LOT 3a : suivi apres « Vendu » (contrat gele contrat/Commerce-lot3a.did) ===============================
  // Aucun fichier, aucun message, aucun argent par la plateforme. Toute ecriture du vendeur exige une vente ACTIVE (« Vendu », non annulee).
  // Apres la derniere attente du registre, plus aucune attente : tout est relu, verifie et ecrit dans la meme etape.
  type PlanRow = {docs : [DocDef]; steps : [StepDef]; version : Version; fromModel : Bool; nextItem : Nat};
  type PayRow = {p : Payment; by : ?Principal; reversedBy : ?Principal};   // auteurs gardes avec la ligne ; aucune methode du contrat ne les rend
  type RoomRow = {id : RoomId; offer : OfferId; hotel : HotelId; name : Text; beds : Nat8; published : Bool; version : Version; updatedAt : Time};
  type Occ = {reservation : ReservationId; traveler : TravelerId; bed : Nat8};
  type PlaceRow = {room : ?RoomId; bed : Nat8; version : Version; changedAt : ?Time};
  var modelPlan : PlanRow = {docs = []; steps = []; version = 0; fromModel = true; nextItem = 1};
  let offerPlans = Map.empty<Nat, PlanRow>();
  let payRows = Map.empty<Nat, [PayRow]>(); var nextPayment : Nat = 1; var paymentCount : Nat = 0;
  let receiptIndex = Map.empty<Text, (ReservationId, PaymentId)>();
  let fileVersions = Map.empty<Nat, FileVersions>();       // par reservation : versements, pieces, couples, cases
  let docRows = Map.empty<Text, DocStatus>();              // cle : reservation/voyageur/piece
  let stepRows = Map.empty<Text, StepStatus>();            // cle : reservation/case
  let coupleRows = Map.empty<Nat, [Couple]>();
  let rooms = Map.empty<Nat, RoomRow>(); var nextRoom : Nat = 1;
  let roomOcc = Map.empty<Nat, [Occ]>();                   // occupants d'une chambre
  let placeRows = Map.empty<Text, PlaceRow>();             // cle : reservation/voyageur/hotel
  let setVersions = Map.empty<Text, Nat>();                // par (offre, hotel) : change a toute modification d'une chambre du lot
  // Numeros de recu : tires au hasard D'AVANCE par une minuterie, pour qu'un versement n'ait aucune attente apres la decision du registre.
  // Reserve vide : le versement est refuse (unavailable), rien n'est ecrit ; la reserve se remplit seule.
  var receiptPool : [Text] = []; transient var refilling : Bool = false;
  transient let POOL_TARGET : Nat = 200;
  // Journal du lot 3a : a part de celui des lots 1 et 2, pour qu'aucune activite de suivi ne prive « Vendu » ou le proprietaire de leurs traces.
  // Deux budgets : les traces OBLIGATOIRES (versement, contre-ecriture : refus si la trace est impossible) et les traces ordinaires (omission comptee).
  let trackJournal = Map.empty<Nat, Event>(); var nextTrack : Nat = 0; var trackMust : Nat = 0; var trackOrd : Nat = 0; var trackUnlogged : Nat = 0;
  transient let MAX_TRACK_MUST : Nat = 20_000; transient let MAX_TRACK_ORD : Nat = 20_000;
  func tlog(who : Principal, what : Text, subject : Nat) {
    if (trackOrd >= MAX_TRACK_ORD) { trackUnlogged += 1; unlogged += 1; return };
    Map.add(trackJournal, Nat.compare, nextTrack, {at = Time.now(); who; what; subject; sensitive = false}); nextTrack += 1; trackOrd += 1 };
  func tMust(who : Principal, what : Text, subject : Nat) : Bool {
    if (trackMust >= MAX_TRACK_MUST) { trackUnlogged += 1; unlogged += 1; return false };
    Map.add(trackJournal, Nat.compare, nextTrack, {at = Time.now(); who; what; subject; sensitive = true}); nextTrack += 1; trackMust += 1; true };
  func k2(a : Nat, b : Nat) : Text { Nat.toText(a) # "/" # Nat.toText(b) };
  func k3(a : Nat, b : Nat, c : Nat) : Text { Nat.toText(a) # "/" # Nat.toText(b) # "/" # Nat.toText(c) };
  func versionsOf(id : Nat) : FileVersions { switch (Map.get(fileVersions, Nat.compare, id)) { case (?v) v; case null ({payments = 0; docs = 0; couples = 0; steps = 0}) } };
  func active(r : Reservation) : Bool { r.status == #sold };
  func inactive(r : Reservation) : ?Block { switch (r.status) { case (#sold) null; case (#reserved) ?#notSold; case (#cancelled) ?#cancelled } };

  // ----- Reserve de numeros de recu -----
  // UN tirage par remplissage (quatre numeros de 12 signes, 5 bits chacun, pris dans les 256 bits tires) : le service n'a un appel en vol que
  // brievement, et plus aucun quand la reserve est pleine. Chaque numero consomme relance un tirage.
  func refill() : async () {
    if (refilling or receiptPool.size() >= POOL_TARGET) return; refilling := true;
    try { let rnd = await (actor "aaaaa-aa" : actor { raw_rand : () -> async Blob }).raw_rand();
      if (rnd.size() == 32) { var acc : Nat = 0; for (x in rnd.vals()) acc := acc * 256 + Nat8.toNat(x);
        var fresh : [Text] = []; var k = 0;
        while (k < 4) { var t = "LBR-"; var i = 0; while (i < 12) { t #= Text.fromChar(CODE_ALPHABET[acc % 32]); acc /= 32; i += 1 }; fresh := Array.concat(fresh, [t]); k += 1 };
        receiptPool := Array.concat(receiptPool, fresh) } } catch (_) {};
    refilling := false };
  transient let _pool0 = Timer.setTimer<system>(#seconds 0, refill);
  transient let _poolEvery = Timer.recurringTimer<system>(#seconds REFRESH_S, refill);
  func takeReceipt<system>() : ?Text {
    var out : ?Text = null;
    label take while (receiptPool.size() > 0) {
      let n = receiptPool.size(); let c = receiptPool[n - 1 : Nat]; receiptPool := Array.tabulate<Text>(n - 1 : Nat, func(i : Nat) : Text { receiptPool[i] });
      if (Map.get(receiptIndex, Text.compare, c) == null and Map.get(codeIndex, Text.compare, c) == null) { out := ?c; break take } };
    if (receiptPool.size() < POOL_TARGET and not refilling) ignore Timer.setTimer<system>(#seconds 0, refill);
    out };

  // ----- Plan de suivi -----
  func planView(p : PlanRow) : Plan { {docs = p.docs; steps = p.steps; version = p.version; fromModel = p.fromModel} };
  func hasSale(offer : OfferId) : Bool { Map.any(reservations, func(_ : Nat, r : Reservation) : Bool { r.offer == offer and r.soldAt != null }) };
  // Le modele du proprietaire est copie dans l'offre a sa premiere vente. Pour une vente anterieure a cette version du service, la copie est prise
  // a la premiere lecture. Avant toute vente et sans reglage du vendeur : le modele en vigueur, version 0, rien n'est garde.
  func planOf(offer : OfferId) : PlanRow {
    switch (Map.get(offerPlans, Nat.compare, offer)) { case (?p) p; case null {
      if (hasSale(offer)) { let p = {modelPlan with version = 1; fromModel = true}; Map.add(offerPlans, Nat.compare, offer, p); p } else ({modelPlan with version = 0; fromModel = true}) } } };
  func checkPlan(cur : PlanRow, i : PlanInput) : {#ok : PlanRow; #err : TrackError} {
    if (i.docs.size() > setting("plan.docs") or i.steps.size() > setting("plan.steps")) return #err(#limit);
    var next = cur.nextItem; var docs : [DocDef] = []; var steps : [StepDef] = [];
    for (d in i.docs.vals()) { if (not okText(d.title, 120)) return #err(#invalid("title"));
      let id : ItemId = switch (d.id) { case (?n) { if (not Array.any(cur.docs, func(x : DocDef) : Bool { x.id == n }) or Array.any(docs, func(x : DocDef) : Bool { x.id == n })) return #err(#invalid("item")); n }; case null { let n = next; next += 1; n } };
      docs := Array.concat(docs, [{id; title = d.title}]) };
    for (s in i.steps.vals()) { if (not okText(s.title, 120)) return #err(#invalid("title"));
      let id : ItemId = switch (s.id) { case (?n) { if (not Array.any(cur.steps, func(x : StepDef) : Bool { x.id == n }) or Array.any(steps, func(x : StepDef) : Bool { x.id == n })) return #err(#invalid("item")); n }; case null { let n = next; next += 1; n } };
      steps := Array.concat(steps, [{id; title = s.title; required = s.required}]) };
    #ok({docs; steps; version = cur.version + 1; fromModel = false; nextItem = next}) };
  public query func planModel() : async Plan { planView(modelPlan) };
  public shared ({caller}) func setPlanModel(expected : Version, input : PlanInput) : async TrackResult<Version> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    if (modelPlan.version != expected) return #err(#stale);
    let n = switch (checkPlan(modelPlan, input)) { case (#ok p) p; case (#err e) return #err(e) };
    if (not logMust(caller, "plan.model", n.version, false)) return #err(#unavailable);   // acte du proprietaire : trace exigee, sur son budget
    modelPlan := {n with fromModel = true}; changeSeq += 1; #ok(n.version) };
  public shared ({caller}) func offerPlan(offer : OfferId) : async TrackResult<Plan> {
    let ?o0 = Map.get(offers, Nat.compare, offer) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, o0.seller, #readOffers)) { case (?e) return #err(e); case null {} };
    if (Map.get(offers, Nat.compare, offer) == null) return #err(#notFound); #ok(planView(planOf(offer))) };
  public shared ({caller}) func setOfferPlan(offer : OfferId, expected : Version, input : PlanInput) : async TrackResult<Version> {
    let ?o0 = Map.get(offers, Nat.compare, offer) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, o0.seller, #editOffer)) { case (?e) return #err(e); case null {} };
    if (Map.get(offers, Nat.compare, offer) == null) return #err(#notFound);
    let cur = planOf(offer); if (cur.version != expected) return #err(#stale);   // relu apres l'attente
    let n = switch (checkPlan(cur, input)) { case (#ok p) p; case (#err e) return #err(e) };
    Map.add(offerPlans, Nat.compare, offer, n); changeSeq += 1; tlog(caller, "plan.offer", offer); #ok(n.version) };

  // ----- Versements -----
  func rowsOf(id : Nat) : [PayRow] { switch (Map.get(payRows, Nat.compare, id)) { case (?x) x; case null [] } };
  // Montant saisi a « Vendu » pas encore repris comme ligne : ?montant. Il compte deja dans le paye (tableau de bord) ; son recu nait a la reprise.
  func pendingAtSale(r : Reservation) : ?Nat {
    if (r.soldAt == null) return null; let ?n = r.paidXaf else return null; if (n == 0) return null;
    if (Array.any(rowsOf(r.id), func(x : PayRow) : Bool { x.p.atSale })) null else ?n };
  func paidOf(r : Reservation) : Nat { var s : Nat = switch (pendingAtSale(r)) { case (?n) n; case null 0 }; for (x in rowsOf(r.id).vals()) { if (x.p.reversedAt == null) s += x.p.amountXaf }; s };
  func dueOf(r : Reservation) : Nat { let p = paidOf(r); if (p >= r.snapshot.totalXaf) 0 else (r.snapshot.totalXaf - p : Nat) };
  func bump(id : Nat, f : FileVersions -> FileVersions) : FileVersions { let v = f(versionsOf(id)); Map.add(fileVersions, Nat.compare, id, v); v };
  // Reprise, exactement une fois, du montant saisi a « Vendu » : ni date ni moyen inventes ; montant nul : aucune ligne, aucun recu.
  // Rend faux si la reserve de numeros est vide : l'appelant refuse (unavailable) plutot que de rendre un dossier sans cette ligne.
  func ensureAtSale<system>(r : Reservation) : Bool {
    let ?n = pendingAtSale(r) else return true; let ?receipt = takeReceipt<system>() else return false;
    let at : Time = switch (r.soldAt) { case (?t) t; case null Time.now() }; let id = nextPayment; nextPayment += 1;
    let p : Payment = {id; reservation = r.id; receipt; amountXaf = n; note = ""; at; atSale = true; paidOn = null; method = null; reversedAt = null; reverseReason = null};
    Map.add(payRows, Nat.compare, r.id, Array.concat(rowsOf(r.id), [{p; by = actsOf(r.id).soldBy; reversedBy = null}])); Map.add(receiptIndex, Text.compare, receipt, (r.id, id)); paymentCount += 1;
    ignore bump(r.id, func(v : FileVersions) : FileVersions { {v with payments = v.payments + 1} }); true };
  func ledgerOf(r : Reservation) : Ledger {
    {reservation = r.id; totalXaf = r.snapshot.totalXaf; paidXaf = paidOf(r); dueXaf = dueOf(r); payments = Array.map<PayRow, Payment>(rowsOf(r.id), func(x : PayRow) : Payment { x.p }); version = versionsOf(r.id).payments} };
  func activePayments(id : Nat) : Nat { var n = 0; for (x in rowsOf(id).vals()) { if (x.p.reversedAt == null) n += 1 }; n };
  func reversals(id : Nat) : Nat { var n = 0; for (x in rowsOf(id).vals()) { if (x.p.reversedAt != null) n += 1 }; n };
  // Noter et contre-passer un versement : le Chef et le Commercial, chacun (decision du proprietaire, 1er janvier 2027, 14 h 46) ; pas le Comptable.
  // Au registre, c'est le droit de decider d'une demande. Prestataire sans equipe : lui-meme.
  func asCashier(caller : Principal, s : Seller) : async* ?Error { await* asSeller(caller, s, #decideRequest) };
  public shared ({caller}) func addPayment(reservation : ReservationId, key : Text, expected : Version, input : PaymentInput) : async TrackResult<PaymentId> {
    if (not okText(key, 64)) return #err(#invalid("key")); if (input.amountXaf == 0 or input.amountXaf > AMOUNT_MAX * 100) return #err(#invalid("amountXaf"));
    if (not validDay(input.paidOn)) return #err(#invalid("paidOn")); if (input.note.size() > 300) return #err(#invalid("note")); if (anon(caller)) return #err(#unauthenticated);
    let ?r0 = Map.get(reservations, Nat.compare, reservation) else return #err(#forbidden);
    switch (await* asCashier(caller, r0.seller)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);   // relu apres l'attente
    // Rejeu : meme cle et meme contenu, meme numero de versement, pas de second recu ; contenu different, conflit.
    let content = to_candid (input); let op = "pay" # Nat.toText(r.id);
    switch (replay(r.seller, op, key, content)) { case (#same id) return #ok(id); case (#conflict) return #err(#conflict); case (#fresh) {} };
    if (not active(r)) return #err(#notSold);
    if (not ensureAtSale<system>(r)) return #err(#unavailable);
    if (versionsOf(r.id).payments != expected) return #err(#stale);   // deux versements simultanes sur le meme reste du : un seul passe
    if (activePayments(r.id) >= setting("payments.perReservation")) return #err(#limit);
    let due = dueOf(r); if (input.amountXaf > due) return #err(#overpaid(due));   // decision du proprietaire : refuse, le reste du est rendu
    if (receiptPool.size() == 0) { ignore takeReceipt<system>(); return #err(#unavailable) };
    if (trackMust >= MAX_TRACK_MUST) { trackUnlogged += 1; unlogged += 1; return #err(#unavailable) };   // A15 : un versement exige sa trace ; sinon rien ne change
    let ?receipt = takeReceipt<system>() else return #err(#unavailable);
    let id = nextPayment; nextPayment += 1; ignore tMust(caller, "payment.added", id);
    let p : Payment = {id; reservation = r.id; receipt; amountXaf = input.amountXaf; note = input.note; at = Time.now(); atSale = false; paidOn = ?input.paidOn; method = ?input.method; reversedAt = null; reverseReason = null};
    Map.add(payRows, Nat.compare, r.id, Array.concat(rowsOf(r.id), [{p; by = ?caller; reversedBy = null}])); Map.add(receiptIndex, Text.compare, receipt, (r.id, id)); paymentCount += 1;
    ignore bump(r.id, func(v : FileVersions) : FileVersions { {v with payments = v.payments + 1} }); remember(r.seller, op, key, content, id); changeSeq += 1; #ok(id) };
  // Contre-ecriture : une annotation de la ligne, motivee, non repetable. Rien n'est efface ; le recu devient « annule » et ne compte plus.
  public shared ({caller}) func reversePayment(reservation : ReservationId, payment : PaymentId, expected : Version, reason : Text) : async TrackResult<Version> {
    if (not okText(reason, 300)) return #err(#invalid("reason")); if (anon(caller)) return #err(#unauthenticated);
    let ?r0 = Map.get(reservations, Nat.compare, reservation) else return #err(#forbidden);
    switch (await* asCashier(caller, r0.seller)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);
    if (not active(r)) return #err(#notSold);
    if (not ensureAtSale<system>(r)) return #err(#unavailable);
    let rows = rowsOf(r.id); let ?x = Array.find(rows, func(y : PayRow) : Bool { y.p.id == payment }) else return #err(#notFound);
    if (versionsOf(r.id).payments != expected) return #err(#stale);
    if (x.p.reversedAt != null) return #err(#conflict);
    if (reversals(r.id) >= setting("payments.reversalsPerReservation")) return #err(#limit);
    if (not tMust(caller, "payment.reversed", payment)) return #err(#unavailable);   // A15 : trace exigee ; sinon rien ne change
    let now = Time.now();
    Map.add(payRows, Nat.compare, r.id, Array.map<PayRow, PayRow>(rows, func(y : PayRow) : PayRow { if (y.p.id == payment) ({p = {y.p with reversedAt = ?now; reverseReason = ?reason}; by = y.by; reversedBy = ?caller}) else y }));
    changeSeq += 1; #ok(bump(r.id, func(v : FileVersions) : FileVersions { {v with payments = v.payments + 1} }).payments) };
  // Verification publique d'un recu : ni nom, ni montant, ni numero de reservation.
  public query func verifyReceipt(receipt : Text) : async TrackResult<ReceiptCheck> {
    if (receipt.size() > 32) return #err(#invalid("receipt"));
    let ?(res, id) = Map.get(receiptIndex, Text.compare, receipt) else return #err(#notFound);
    let ?x = Array.find(rowsOf(res), func(y : PayRow) : Bool { y.p.id == id }) else return #err(#notFound);
    #ok({receipt; at = x.p.at; reversed = x.p.reversedAt != null}) };

  // ----- Pieces : un etat par voyageur et par piece, sans fichier -----
  public shared ({caller}) func setDocState(reservation : ReservationId, expected : Version, traveler : TravelerId, doc : ItemId, state : DocState, reason : Text) : async TrackResult<Version> {
    if (state == #redo) { if (not okText(reason, 300)) return #err(#invalid("reason")) } else if (reason.size() > 0) return #err(#invalid("reason"));
    if (anon(caller)) return #err(#unauthenticated);
    let ?r0 = Map.get(reservations, Nat.compare, reservation) else return #err(#forbidden);
    switch (await* asSeller(caller, r0.seller, #verifyDoc)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);
    if (not active(r)) return #err(#notSold);
    if (traveler >= r.travelers.size()) return #err(#invalid("traveler"));
    if (not Array.any(planOf(r.offer).docs, func(d : DocDef) : Bool { d.id == doc })) return #err(#notFound);
    if (versionsOf(r.id).docs != expected) return #err(#stale);
    Map.add(docRows, Text.compare, k3(r.id, traveler, doc), {traveler; doc; state; reason; at = Time.now()});
    changeSeq += 1; tlog(caller, "doc.state", r.id); #ok(bump(r.id, func(v : FileVersions) : FileVersions { {v with docs = v.docs + 1} }).docs) };
  func docsOf(r : Reservation, plan : PlanRow) : [DocStatus] {
    var out : [DocStatus] = []; var t = 0;
    while (t < r.travelers.size()) { for (d in plan.docs.vals()) { switch (Map.get(docRows, Text.compare, k3(r.id, t, d.id))) { case (?s) out := Array.concat(out, [s]); case null {} } }; t += 1 }; out };

  // ----- Liste de controle -----
  public shared ({caller}) func setStep(reservation : ReservationId, expected : Version, step : ItemId, done : Bool, note : Text) : async TrackResult<Version> {
    if (note.size() > 300) return #err(#invalid("note")); if (anon(caller)) return #err(#unauthenticated);
    let ?r0 = Map.get(reservations, Nat.compare, reservation) else return #err(#forbidden);
    switch (await* asSeller(caller, r0.seller, #manageTasks)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);
    if (not active(r)) return #err(#notSold);
    if (not Array.any(planOf(r.offer).steps, func(s : StepDef) : Bool { s.id == step })) return #err(#notFound);
    if (versionsOf(r.id).steps != expected) return #err(#stale);
    Map.add(stepRows, Text.compare, k2(r.id, step), {step; done; note; at = Time.now()});
    changeSeq += 1; tlog(caller, "step.set", r.id); #ok(bump(r.id, func(v : FileVersions) : FileVersions { {v with steps = v.steps + 1} }).steps) };
  func stepsOf(r : Reservation, plan : PlanRow) : [StepStatus] { Array.filterMap<StepDef, StepStatus>(plan.steps, func(s : StepDef) : ?StepStatus { Map.get(stepRows, Text.compare, k2(r.id, s.id)) }) };

  // ----- Chambres -----
  func occOf(room : RoomId) : [Occ] { switch (Map.get(roomOcc, Nat.compare, room)) { case (?x) x; case null [] } };
  func placeOf(res : Nat, trav : Nat, hotel : Nat) : PlaceRow { switch (Map.get(placeRows, Text.compare, k3(res, trav, hotel))) { case (?p) p; case null ({room = null; bed = 0; version = 0; changedAt = null}) } };
  func couplesOf(res : Nat) : [Couple] { switch (Map.get(coupleRows, Nat.compare, res)) { case (?c) c; case null [] } };
  func isCouple(res : Nat, a : Nat, b : Nat) : Bool { Array.any(couplesOf(res), func(c : Couple) : Bool { (c.a == a and c.b == b) or (c.a == b and c.b == a) }) };
  func genderOf(o : Occ) : ?Gender { switch (Map.get(reservations, Nat.compare, o.reservation)) { case (?r) { if (o.traveler < r.travelers.size()) ?r.travelers[o.traveler].gender else null }; case null null } };
  // A7 : hommes et femmes separes ; seule exception : un couple marie designe, seul dans une chambre de 2.
  func genderOk(beds : Nat8, occ : [Occ]) : Bool {
    if (occ.size() < 2) return true; let g0 = genderOf(occ[0]);
    if (Array.all(occ, func(o : Occ) : Bool { genderOf(o) == g0 })) return true;
    beds == 2 and occ.size() == 2 and occ[0].reservation == occ[1].reservation and isCouple(occ[0].reservation, occ[0].traveler, occ[1].traveler) };
  // Le type de chambre vendu borne la taille de la chambre de chaque occupant.
  func typeOk(beds : Nat8, occ : [Occ]) : Bool { Array.all(occ, func(o : Occ) : Bool { switch (Map.get(reservations, Nat.compare, o.reservation)) { case (?r) { switch (r.beds) { case (?b) beds <= b; case null true } }; case null true } }) };
  func setVersionOf(offer : Nat, hotel : Nat) : Nat { switch (Map.get(setVersions, Text.compare, k2(offer, hotel))) { case (?v) v; case null 0 } };
  func touchSet(offer : Nat, hotel : Nat) : Nat { let v = setVersionOf(offer, hotel) + 1; Map.add(setVersions, Text.compare, k2(offer, hotel), v); v };
  func roomsOf(offer : Nat, hotel : Nat) : [RoomRow] { Array.filter(Iter.toArray(Map.values(rooms)), func(m : RoomRow) : Bool { m.offer == offer and m.hotel == hotel }) };
  func hasBed(r : Reservation, traveler : Nat) : Bool { Array.any(r.hotels, func(h : HotelId) : Bool { placeOf(r.id, traveler, h).room != null }) };
  // Liberer le lit d'un voyageur dans un hotel : la chambre quittee change de version, son etat de publication est garde.
  func release(res : Nat, trav : Nat, hotel : Nat) : Bool {
    let cur = placeOf(res, trav, hotel); let ?old = cur.room else return false;
    Map.add(roomOcc, Nat.compare, old, Array.filter(occOf(old), func(o : Occ) : Bool { not (o.reservation == res and o.traveler == trav) }));
    switch (Map.get(rooms, Nat.compare, old)) { case (?m) { Map.add(rooms, Nat.compare, old, {m with version = m.version + 1; updatedAt = Time.now()}); ignore touchSet(m.offer, m.hotel) }; case null {} };
    Map.add(placeRows, Text.compare, k3(res, trav, hotel), {room = null; bed = 0 : Nat8; version = cur.version + 1; changedAt = ?Time.now()}); true };
  // Vente annulee : ses voyageurs quittent leurs chambres (jamais empeche, meme journal plein).
  func vacate(r : Reservation, who : Principal) { var any = false; var t = 0;
    while (t < r.travelers.size()) { for (h in r.hotels.vals()) { if (release(r.id, t, h)) any := true }; t += 1 }; if any tlog(who, "beds.vacated", r.id) };
  public shared ({caller}) func createRoom(offer : OfferId, key : Text, input : RoomInput) : async TrackResult<RoomId> {
    if (not okText(key, 64)) return #err(#invalid("key")); if (not okText(input.name, 60)) return #err(#invalid("name")); if (input.beds < 1 or input.beds > 8) return #err(#invalid("beds"));
    let ?o0 = Map.get(offers, Nat.compare, offer) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, o0.seller, #manageTasks)) { case (?e) return #err(e); case null {} };
    let ?o = Map.get(offers, Nat.compare, offer) else return #err(#notFound);
    let content = to_candid (input); let op = "room" # Nat.toText(offer);
    switch (replay(o.seller, op, key, content)) { case (#same id) return #ok(id); case (#conflict) return #err(#conflict); case (#fresh) {} };
    // L'hotel doit etre, ou avoir ete, un hotel de cette offre (sa ligne de places existe) : jamais l'hotel d'un autre vendeur ni d'une autre offre.
    if (not Array.any(o.lines, func(l : Line) : Bool { l.hotel == input.hotel })) return #err(#invalid("hotel"));
    if (Array.filter(Iter.toArray(Map.values(rooms)), func(m : RoomRow) : Bool { m.offer == offer }).size() >= setting("rooms.perOffer")) return #err(#limit);
    let id = nextRoom; nextRoom += 1;
    Map.add(rooms, Nat.compare, id, {id; offer; hotel = input.hotel; name = input.name; beds = input.beds; published = false; version = 1; updatedAt = Time.now()});
    remember(o.seller, op, key, content, id); ignore touchSet(offer, input.hotel); changeSeq += 1; tlog(caller, "room.created", id); #ok(id) };
  // Acces a une chambre : le droit manageTasks du vendeur de son offre, lu au registre ; la chambre est relue apres l'attente.
  func roomFor(caller : Principal, room : RoomId) : async* {#ok : (RoomRow, Seller); #err : TrackError} {
    if (anon(caller)) return #err(#unauthenticated);
    let ?m0 = Map.get(rooms, Nat.compare, room) else return #err(#forbidden); let ?o0 = Map.get(offers, Nat.compare, m0.offer) else return #err(#forbidden);
    switch (await* asSeller(caller, o0.seller, #manageTasks)) { case (?e) return #err(e); case null {} };
    let ?m = Map.get(rooms, Nat.compare, room) else return #err(#notFound); #ok((m, o0.seller)) };
  public shared ({caller}) func updateRoom(room : RoomId, expected : Version, name : Text, beds : Nat8) : async TrackResult<Version> {
    if (not okText(name, 60)) return #err(#invalid("name")); if (beds < 1 or beds > 8) return #err(#invalid("beds"));
    let (m, _) = switch (await* roomFor(caller, room)) { case (#ok x) x; case (#err e) return #err(e) };
    if (m.version != expected) return #err(#stale); let occ = occOf(room);
    if (Array.any(occ, func(o : Occ) : Bool { o.bed > beds })) return #err(#invalid("beds"));   // un lit occupe ne disparait pas
    if (not typeOk(beds, occ)) return #err(#roomType); if (not genderOk(beds, occ)) return #err(#mixedRoom);
    Map.add(rooms, Nat.compare, room, {m with name; beds; published = false; version = m.version + 1; updatedAt = Time.now()});   // etat non relu : plus publie
    ignore touchSet(m.offer, m.hotel); changeSeq += 1; tlog(caller, "room.updated", room); #ok(m.version + 1) };
  public shared ({caller}) func removeRoom(room : RoomId, expected : Version) : async TrackResult<()> {
    let (m, _) = switch (await* roomFor(caller, room)) { case (#ok x) x; case (#err e) return #err(e) };
    if (m.version != expected) return #err(#stale); if (occOf(room).size() > 0) return #err(#invalid("occupied"));   // chambre vide seulement
    ignore Map.delete(rooms, Nat.compare, room); ignore Map.delete(roomOcc, Nat.compare, room); ignore touchSet(m.offer, m.hotel); changeSeq += 1; tlog(caller, "room.removed", room); #ok(()) };
  // Affecter ou deplacer : deux preconditions (version de la chambre d'arrivee, version du placement du voyageur dans cet hotel), verifiees puis
  // appliquees dans la meme etape. Le lit de depart est libere dans la meme operation.
  public shared ({caller}) func assignBed(room : RoomId, expected : Version, reservation : ReservationId, traveler : TravelerId, placement : Version, bed : Nat8) : async TrackResult<Version> {
    let (m, seller) = switch (await* roomFor(caller, room)) { case (#ok x) x; case (#err e) return #err(e) };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);
    if (r.seller != seller or r.offer != m.offer) return #err(#notFound);   // jamais la reservation d'un autre vendeur ni d'une autre offre
    if (not active(r)) return #err(#notSold);
    if (not Array.any(r.hotels, func(h : HotelId) : Bool { h == m.hotel })) return #err(#invalid("hotel"));
    if (traveler >= r.travelers.size()) return #err(#invalid("traveler")); if (bed < 1 or bed > m.beds) return #err(#invalid("bed"));
    if (m.version != expected) return #err(#stale);
    let cur = placeOf(r.id, traveler, m.hotel); if (cur.version != placement) return #err(#stale);
    if (cur.room == ?room and cur.bed == bed) return #ok(m.version);   // deja a cette place : rien ne change
    let occ = occOf(room);
    if (Array.any(occ, func(o : Occ) : Bool { o.bed == bed and not (o.reservation == r.id and o.traveler == traveler) })) return #err(#bedTaken);
    let after = Array.concat(Array.filter(occ, func(o : Occ) : Bool { not (o.reservation == r.id and o.traveler == traveler) }), [{reservation = r.id; traveler; bed}]);
    if (not typeOk(m.beds, after)) return #err(#roomType); if (not genderOk(m.beds, after)) return #err(#mixedRoom);
    let now = Time.now();
    if (cur.room != null and cur.room != ?room) ignore release(r.id, traveler, m.hotel);   // la chambre de depart change de version
    Map.add(roomOcc, Nat.compare, room, after);
    Map.add(rooms, Nat.compare, room, {m with published = false; version = m.version + 1; updatedAt = now});   // etat non relu : plus publie
    Map.add(placeRows, Text.compare, k3(r.id, traveler, m.hotel), {room = ?room; bed; version = cur.version + 1; changedAt = ?now});
    ignore touchSet(m.offer, m.hotel); changeSeq += 1; tlog(caller, "bed.assigned", room); #ok(m.version + 1) };
  public shared ({caller}) func unassignBed(reservation : ReservationId, traveler : TravelerId, hotel : HotelId, placement : Version) : async TrackResult<Version> {
    if (anon(caller)) return #err(#unauthenticated);
    let ?r0 = Map.get(reservations, Nat.compare, reservation) else return #err(#forbidden);
    switch (await* asSeller(caller, r0.seller, #manageTasks)) { case (?e) return #err(e); case null {} };
    let cur = placeOf(reservation, traveler, hotel); if (cur.room == null) return #err(#notFound);
    if (cur.version != placement) return #err(#stale);
    ignore release(reservation, traveler, hotel); changeSeq += 1; tlog(caller, "bed.released", reservation); #ok(cur.version + 1) };   // A15 : liberer un lit passe toujours
  public shared ({caller}) func publishRooms(offer : OfferId, hotel : HotelId, expected : Version, published : Bool) : async TrackResult<Version> {
    let ?o0 = Map.get(offers, Nat.compare, offer) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, o0.seller, #manageTasks)) { case (?e) return #err(e); case null {} };
    if (not Array.any(o0.lines, func(l : Line) : Bool { l.hotel == hotel })) return #err(#invalid("hotel"));   // seulement un hotel de cette offre : aucune ligne creee pour un numero quelconque
    if (setVersionOf(offer, hotel) != expected) return #err(#stale);   // on ne publie jamais un etat que le vendeur n'a pas relu
    let now = Time.now();
    for (m in roomsOf(offer, hotel).vals()) { if (m.published != published) Map.add(rooms, Nat.compare, m.id, {m with published; version = m.version + 1; updatedAt = now}) };
    changeSeq += 1; tlog(caller, if published "rooms.published" else "rooms.unpublished", offer); #ok(touchSet(offer, hotel)) };
  func occupantView(o : Occ) : ?Occupant { let ?r = Map.get(reservations, Nat.compare, o.reservation) else return null; if (o.traveler >= r.travelers.size()) return null;
    ?{reservation = r.id; code = r.code; traveler = o.traveler; name = r.travelers[o.traveler].name; gender = r.travelers[o.traveler].gender; bed = o.bed} };
  public shared ({caller}) func offerRooms(offer : OfferId, hotel : HotelId, offset : Nat, limit : Nat) : async TrackResult<RoomPage> {
    let ?o0 = Map.get(offers, Nat.compare, offer) else return #err(if (anon(caller)) #unauthenticated else #forbidden);
    switch (await* asSeller(caller, o0.seller, #readRequests)) { case (?e) return #err(e); case null {} };
    let all = roomsOf(offer, hotel);
    #ok({items = Array.map<RoomRow, Room>(page(all, offset, limit), func(m : RoomRow) : Room { {id = m.id; offer = m.offer; hotel = m.hotel; name = m.name; beds = m.beds;
      occupants = Array.filterMap<Occ, Occupant>(occOf(m.id), occupantView); published = m.published; version = m.version; updatedAt = m.updatedAt} });
      total = all.size(); anchor = changeSeq; setVersion = setVersionOf(offer, hotel)}) };

  // ----- Couples : designes par le titulaire de la reservation -----
  func mineT(caller : Principal, reservation : ReservationId) : async* {#ok : Reservation; #err : TrackError} {
    let acc = switch (await* asAccount(caller)) { case (#ok a) a; case (#err e) return #err(e) };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound); if (acc != r.account) return #err(#notFound); #ok(r) };   // jamais le dossier d'un autre compte
  func samePair(x : Couple, y : Couple) : Bool { (x.a == y.a and x.b == y.b) or (x.a == y.b and x.b == y.a) };
  // Paires ajoutees, retirees ou changees entre deux listes.
  func changedPairs(before : [Couple], after : [Couple]) : [Couple] {
    Array.concat(Array.filter(before, func(x : Couple) : Bool { not Array.any(after, func(y : Couple) : Bool { samePair(x, y) }) }),
      Array.filter(after, func(x : Couple) : Bool { not Array.any(before, func(y : Couple) : Bool { samePair(x, y) }) })) };
  // Les chambres ou logent les voyageurs de cette reservation restent-elles conformes a A7 avec ces couples ? (coupleRows doit deja porter la nouvelle liste)
  func roomsStillOk(r : Reservation) : Bool { var t = 0;
    while (t < r.travelers.size()) { for (h in r.hotels.vals()) { switch (placeOf(r.id, t, h).room) { case (?room) { switch (Map.get(rooms, Nat.compare, room)) { case (?m) { if (not genderOk(m.beds, occOf(room))) return false }; case null {} } }; case null {} } }; t += 1 }; true };
  public shared ({caller}) func setCouples(reservation : ReservationId, expected : Version, couples : [Couple]) : async TrackResult<Version> {
    if (couples.size() > 25) return #err(#invalid("couples"));
    let r = switch (await* mineT(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    if (not active(r)) return #err(#notSold);
    if (versionsOf(r.id).couples != expected) return #err(#stale);
    let n = r.travelers.size(); if (couples.size() > Nat8.toNat(r.couples)) return #err(#invalid("couples"));   // au plus le nombre de couples annonce a la reservation
    var i = 0;
    while (i < couples.size()) { let c = couples[i];
      if (c.a >= n or c.b >= n or c.a == c.b or r.travelers[c.a].gender == r.travelers[c.b].gender) return #err(#invalid("couples"));   // un homme et une femme de la reservation
      var j = 0; while (j < i) { let d = couples[j]; if (d.a == c.a or d.a == c.b or d.b == c.a or d.b == c.b) return #err(#invalid("couples")); j += 1 }; i += 1 };   // chacun dans une seule paire
    let before = couplesOf(r.id); let changed = changedPairs(before, couples);
    if (changed.size() == 0) return #ok(versionsOf(r.id).couples);
    // Decision du proprietaire (1er janvier 2027, 19 h 17, ticket n° 37) : un couple ne se modifie plus tant qu'un de ses membres a un lit attribue,
    // dans l'un ou l'autre hotel ; l'agence retire d'abord le lit. Les autres paires restent modifiables. Construit comme INTERRUPTEUR du proprietaire,
    // couples.lockOnBed, a 1 au depart : toute paire ajoutee, retiree ou changee dont un membre a un lit est refusee (bedAssigned).
    // A 0 : seule la separation d'A7 est gardee, le changement est refuse s'il rendrait non conforme une chambre deja attribuee (mixedRoom).
    if (setting("couples.lockOnBed") == 1 and Array.any(changed, func(c : Couple) : Bool { hasBed(r, c.a) or hasBed(r, c.b) })) return #err(#bedAssigned);
    Map.add(coupleRows, Nat.compare, r.id, couples);
    if (not roomsStillOk(r)) { Map.add(coupleRows, Nat.compare, r.id, before); return #err(#mixedRoom) };
    changeSeq += 1; tlog(caller, "couples.set", r.id); #ok(bump(r.id, func(v : FileVersions) : FileVersions { {v with couples = v.couples + 1} }).couples) };

  // ----- Avancement, dossiers -----
  // forPilgrim (T5, decision du proprietaire, choix A, 1er janvier 2027, annexe A18) : dans le dossier du pelerin, un lit ne compte que si sa chambre est publiee.
  // Avant publication, ni le compteur ni « pret » ne dependent de ce que l'agence attribue ; le vendeur et le tableau de bord gardent le compte complet.
  func progressOf(r : Reservation, plan : PlanRow, forPilgrim : Bool) : Progress {
    let n = r.travelers.size(); var validated = 0; var beds = 0; var t = 0;
    while (t < n) {
      for (d in plan.docs.vals()) { switch (Map.get(docRows, Text.compare, k3(r.id, t, d.id))) { case (?s) { if (s.state == #validated) validated += 1 }; case null {} } };
      for (h in r.hotels.vals()) { let p = placeOf(r.id, t, h); if (forPilgrim) { switch (spotOf(p)) { case (?s) { if (s.published) beds += 1 }; case null {} } } else if (p.room != null) beds += 1 }; t += 1 };
    var required = 0; var done = 0;
    for (s in plan.steps.vals()) { if (s.required) { required += 1; switch (Map.get(stepRows, Text.compare, k2(r.id, s.id))) { case (?x) { if (x.done) done += 1 }; case null {} } } };
    let paymentComplete = dueOf(r) == 0; let docsTotal = n * plan.docs.size(); let bedsTotal = n * r.hotels.size();
    {paymentComplete; docsTotal; docsValidated = validated; bedsTotal; bedsAssigned = beds; stepsRequired = required; stepsDone = done;
     ready = active(r) and paymentComplete and validated == docsTotal and beds == bedsTotal and done == required} };
  func spotOf(p : PlaceRow) : ?Spot { let ?room = p.room else return null; let ?m = Map.get(rooms, Nat.compare, room) else return null; ?{room; roomName = m.name; bed = p.bed; published = m.published} };
  type Yes = {#yes; #no : Error; #registry};
  func yes(d : RResult<RDecision>) : Yes { switch d {
    case (#ok x) { if (x.allowed) { if (x.validUntil > Time.now()) #yes else #registry } else { switch (x.blockedBy) { case (?e) #no(mapErr(e)); case null #no(#forbidden) } } };
    case (#err e) #no(mapErr(e)) } };
  // Dossier du vendeur. Droit d'entree : readRequests. Les etats des pieces ne sont rendus qu'avec readFiles ; sinon le champ est absent (null).
  public shared ({caller}) func sellerFile(reservation : ReservationId) : async TrackResult<SellerFile> {
    if (anon(caller)) return #err(#unauthenticated);
    let ?r0 = Map.get(reservations, Nat.compare, reservation) else return #err(#forbidden);
    // Droits de l'appelant : cinq decisions du registre, demandees ensemble ; plus aucune attente apres elles. Prestataire sans equipe : lui-meme.
    var canFiles = true; var canPay = true; var canDoc = true; var canTasks = true;
    switch (r0.seller) {
      case (#provider _) { switch (await* asSeller(caller, r0.seller, #readRequests)) { case (?e) return #err(e); case null {} } };
      case (#agency a) { try {
          let f1 = reg.decide(a, caller, #readFiles); let f2 = reg.decide(a, caller, #decideRequest); let f3 = reg.decide(a, caller, #verifyDoc); let f4 = reg.decide(a, caller, #manageTasks); let f5 = reg.decide(a, caller, #readRequests);
          // Les cinq reponses sont d'abord toutes recues, PUIS jugees au meme instant, apres la derniere attente : un accord echu pendant
          // l'attente des suivantes ne vaut plus rien (registry), le dossier n'est pas construit. (Constat eleve de ChatGPT, demande n° 44.)
          let d1 = await f1; let d2 = await f2; let d3 = await f3; let d4 = await f4; let d5 = await f5;
          let y1 = yes(d1); let y2 = yes(d2); let y3 = yes(d3); let y4 = yes(d4); let y5 = yes(d5);
          switch y5 { case (#no e) return #err(e); case (#registry) { registryFailures += 1; return #err(#registry) }; case (#yes) {} };   // le droit d'entree d'abord : sans lui, rien n'est appris
          if (y1 == #registry or y2 == #registry or y3 == #registry or y4 == #registry) { registryFailures += 1; return #err(#registry) };
          canFiles := y1 == #yes; canPay := y2 == #yes; canDoc := y3 == #yes; canTasks := y4 == #yes
        } catch (_) { registryFailures += 1; return #err(#registry) } } };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);
    if (not ensureAtSale<system>(r)) return #err(#unavailable);
    let plan = planOf(r.offer); let off = inactive(r); let role : ?Block = ?#role;
    let payCap = setting("payments.perReservation"); let revCap = setting("payments.reversalsPerReservation"); let nPay = activePayments(r.id); let nRev = reversals(r.id);
    let allowed : SellerAllowed = {
      addPayment = if (not canPay) role else if (off != null) off else if (dueOf(r) == 0) ?#nothingDue else if (nPay >= payCap) ?#limit else null;
      paymentsLeft = if (nPay >= payCap) 0 else (payCap - nPay : Nat);
      reversePayment = if (not canPay) role else if (off != null) off else if (nRev >= revCap) ?#limit else null;
      reversible = if (canPay and off == null and nRev < revCap) Array.filterMap<PayRow, PaymentId>(rowsOf(r.id), func(x : PayRow) : ?PaymentId { if (x.p.reversedAt == null) ?x.p.id else null }) else [];
      reversalsLeft = if (nRev >= revCap) 0 else (revCap - nRev : Nat);
      setDocState = if (not canDoc) role else off; assignBed = if (not canTasks) role else off; setStep = if (not canTasks) role else off};
    var placements : [Placement] = []; var t = 0;
    while (t < r.travelers.size()) { for (h in r.hotels.vals()) { let p = placeOf(r.id, t, h); placements := Array.concat(placements, [{traveler = t; hotel = h; spot = spotOf(p); version = p.version; changedAt = p.changedAt}]) }; t += 1 };
    #ok({reservation = r.id; code = r.code; status = r.status; plan = planView(plan); ledger = ledgerOf(r);
      docs = if canFiles ?docsOf(r, plan) else null; couples = couplesOf(r.id); placements; steps = stepsOf(r, plan); progress = progressOf(r, plan, false);
      versions = versionsOf(r.id); allowed}) };
  // Dossier du pelerin : un type a part. Ni note interne, ni occupant, ni version de chambre ; son lit seulement quand la chambre est publiee.
  public shared ({caller}) func myFile(reservation : ReservationId) : async TrackResult<MyFile> {
    let r = switch (await* mineT(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    if (not ensureAtSale<system>(r)) return #err(#unavailable);
    let plan = planOf(r.offer); var beds : [MyBed] = []; var t = 0;
    while (t < r.travelers.size()) { for (h in r.hotels.vals()) { let p = placeOf(r.id, t, h);
        switch (spotOf(p), p.changedAt) { case (?s, ?at) { if (s.published) beds := Array.concat(beds, [{traveler = t; hotel = h; roomName = s.roomName; bed = s.bed; changedAt = at}]) }; case _ {} } }; t += 1 };
    #ok({reservation = r.id; code = r.code; status = r.status; plan = planView(plan); ledger = ledgerOf(r); docs = docsOf(r, plan); couples = couplesOf(r.id); beds;
      steps = Array.map<StepStatus, MyStep>(stepsOf(r, plan), func(s : StepStatus) : MyStep { {step = s.step; done = s.done; at = s.at} });
      progress = progressOf(r, plan, true); couplesVersion = versionsOf(r.id).couples;
      allowed = {setCouples = switch (inactive(r)) { case (?b) ?b; case null { if (r.couples == 0) ?#limit else null } }}}) };
  // Boite du pelerin : bon, confirmation, recus de toutes ses reservations, avec numero et validite.
  public shared ({caller}) func myBox(offset : Nat, limit : Nat) : async TrackResult<Page<BoxItem>> {
    let acc = switch (await* asAccount(caller)) { case (#ok a) a; case (#err e) return #err(e) };
    var all : [BoxItem] = [];
    for (r in reservationsWhere(func(r : Reservation) : Bool { r.account == acc }).vals()) {
      if (not ensureAtSale<system>(r)) return #err(#unavailable);
      let gone = r.status == #cancelled;
      all := Array.concat(all, [{kind = #voucher; reservation = r.id; number = r.code; at = r.createdAt; void = gone}]);
      switch (r.soldAt) { case (?at) all := Array.concat(all, [{kind = #confirmation; reservation = r.id; number = r.code; at; void = gone}]); case null {} };
      for (x in rowsOf(r.id).vals()) all := Array.concat(all, [{kind = #receipt(x.p.id); reservation = r.id; number = x.p.receipt; at = x.p.at; void = x.p.reversedAt != null}]) };
    #ok({items = page(all, offset, limit); total = all.size(); anchor = changeSeq}) };

  // ----- Tableau de bord du vendeur : chiffres calcules -----
  public shared ({caller}) func dashboard(seller : Seller) : async TrackResult<Dashboard> {
    switch (await* asSeller(caller, seller, #readRequests)) { case (?e) return #err(e); case null {} };
    let now = Time.now(); let today : Int = now / DAY_NS; let soonDays = setting("dashboard.soonDays");
    var openRequests = 0; var activeSales = 0; var cancelledSales = 0; var cancelledRequests = 0; var travelersSold = 0; var receivedXaf = 0; var dueXaf = 0;
    var incompleteFiles = 0; var readyFiles = 0; var departuresSoon = 0; var placeAlerts = 0; var placeAlertLastAt : ?Time = null; var placesChecks = 0; var placesCheckLastAt : ?Time = null;
    func later(a : ?Time, b : Time) : ?Time { switch a { case (?x) { if (x >= b) ?x else ?b }; case null ?b } };
    for (r in Map.values(reservations)) { if (r.seller == seller) {
      switch (r.status) {
        case (#reserved) openRequests += 1;
        case (#cancelled) { if (r.soldAt != null) cancelledSales += 1 else cancelledRequests += 1 };
        case (#sold) { activeSales += 1; travelersSold += r.travelers.size(); receivedXaf += paidOf(r); dueXaf += dueOf(r);
          if (progressOf(r, planOf(r.offer), false).ready) readyFiles += 1 else incompleteFiles += 1;
          switch (r.snapshot.departure) { case (?d) { let left = civilDays(d) - today; if (left >= 0 and left <= soonDays) departuresSoon += 1 }; case null {} } } };
      switch (r.placeAlertAt) { case (?t) { placeAlerts += 1; placeAlertLastAt := later(placeAlertLastAt, t) }; case null {} };
      switch (r.placesCheckAt) { case (?t) { placesChecks += 1; placesCheckLastAt := later(placesCheckLastAt, t) }; case null {} } } };
    #ok({at = now; openRequests; activeSales; cancelledSales; cancelledRequests; travelersSold; receivedXaf; dueXaf; incompleteFiles; readyFiles; departuresSoon; soonDays; placeAlerts; placeAlertLastAt; placesChecks; placesCheckLastAt}) };
  // Stock actuel d'une option : le plus petit nombre de places parmi ses hotels ; jamais la somme des deux hotels d'une paire.
  public shared ({caller}) func sellerStock(seller : Seller, offset : Nat, limit : Nat) : async TrackResult<Page<OptionStock>> {
    switch (await* asSeller(caller, seller, #readRequests)) { case (?e) return #err(e); case null {} };
    var all : [OptionStock] = [];
    for (o in offersOf(seller).vals()) { for (opt in o.options.vals()) {
      var available : ?Nat = null;
      for (h in opt.hotels.vals()) { let n : Nat = switch (Array.find(o.lines, func(l : Line) : Bool { l.cited and l.hotel == h })) { case (?l) l.places; case null 0 };
        available := switch available { case (?m) ?(if (n < m) n else m); case null ?n } };
      all := Array.concat(all, [{offer = o.id; offerTitle = o.title; option = opt.id; optionLabel = opt.optionLabel; available; full = available == ?0}]) } };
    #ok({items = page(all, offset, limit); total = all.size(); anchor = changeSeq}) };
  public shared ({caller}) func trackStatus() : async TrackResult<TrackStatus> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    #ok({payments = paymentCount; rooms = Map.size(rooms); plans = Map.size(offerPlans); events = Map.size(trackJournal); eventsMax = MAX_TRACK_MUST + MAX_TRACK_ORD; unlogged = trackUnlogged}) };
  // =============================== LOT 3b : avis, reclamations, agrement Hajj (contrat gele contrat/Commerce-lot3b.did) ===============================
  // EN CONSTRUCTION : une methode pas encore construite refuse (unavailable), sans rien lire ni ecrire.
  // ===== LOT 3b — Proprietaire =====
  // Cloture d'une reclamation du pelerin : conclusion ecrite, lisible du pelerin et de l'agence ; trace obligatoire. Met fin a la lecture
  // exceptionnelle du proprietaire et leve le verrou de la preuve pose par la reclamation (une preuve figee par « Vendu » le reste, A16).
  // Versements d'une reservation : seulement tant qu'une reclamation du pelerin est ouverte ; chaque lecture tracee, refusee si la trace est impossible.
  // hidden = false : avis visibles ayant au moins un signalement. hidden = true : TOUS les avis masques, signales ou non, avec leur version,
  // pour que le proprietaire puisse toujours relire et retablir ce qu'il a masque.
  // Masquer passe toujours (retrait de surete) ; retablir exige la trace. Un avis masque sort des listes publiques et des moyennes.
  // SEULE voie d'octroi : enregistrer ou renouveler l'agrement Hajj d'une agence, d'apres le document officiel ; trace obligatoire.
  // expected = HajjApprovalState.version (= SellerSheet.hajjVersion) ; une version perimee rend #stale.
  // SEULE voie de retrait : setHajjApproved(agence, version, false) du lot 1, jamais empeche ; il efface le detail et avance le meme compteur.
  // setHajjApproved(agence, version, true) n'accorde plus rien : #invalid("approval"), sans effet ni trace.
  // ===== LOT 3b — Vendeur : droits existants du registre, aucun droit nouveau =====
  // ===== LOT 3b — Pelerin : compte verifie au registre a chaque appel =====
  // Avis : expected = 0 pour le premier depot, sinon MyReview.version. Possible des « Vendu » ; modifiable 30 jours ; apres l'annulation d'une vente,
  // le premier depot reste possible pendant les 30 jours qui suivent l'annulation (A18). Un avis deja publie est garde apres l'annulation.
  // Refus : #notSold (jamais vendue), #tooLate (delai depasse), #stale (version perimee), #conflict (premier depot alors qu'un avis existe).
  // Nouvelle reclamation : openClaim du lot 2, signature inchangee. Refus rendus par cette methode : #conflict si une reclamation est deja ouverte,
  // #forbidden si le delai apres la derniere cloture est depasse. claimRight dit d'avance lequel s'applique, avec l'echeance.
  // ===== LOT 3b — Lectures publiques rapides (soumises au reglage de visite libre, comme le catalogue) =====
  // ----------------------------------------------------------------------------------------------------------------------------------
  // LOT 3b, partie 1 : avis, reponse de l'agence, signalement, moderation, notes affichees.
  // Apres la derniere attente du registre, plus aucune attente : tout est relu, verifie et ecrit dans la meme etape.
  // ----------------------------------------------------------------------------------------------------------------------------------
  // Ligne d'un avis. account, replyBy, hiddenBy : gardes avec la ligne, jamais rendus par une methode du contrat.
  type ReviewRow = {id : ReviewId; reservation : ReservationId; account : AccountId; seller : Seller; offer : OfferId; offerTitle : Text;
    rating : Nat8; comment : Text; displayName : Text; at : Time; editedAt : ?Time; reply : ?Reply; replyBy : ?Principal;
    hidden : Bool; version : Version; reports : Nat; lastReason : ?Text; lastAt : ?Time; hiddenReason : ?Text; hiddenAt : ?Time; hiddenBy : ?Principal};
  var nextReview : Nat = 1; var careSeq : Nat = 0;   // careSeq : repere des listes du lot 3b ; il ne touche pas celui des lots precedents
  let reviewRows = Map.empty<Nat, ReviewRow>();
  let reviewOfRes = Map.empty<Nat, Nat>();           // un avis par reservation : reservation -> avis
  let reportMarks = Map.empty<Text, Time>();         // (avis, compte) : ce compte a deja signale cet avis
  let reportDays = Map.empty<Nat, (Int, Nat)>();     // par compte : (jour, signalements ce jour-la)
  // Journal du lot 3b : a part des deux autres, pour qu'aucun avis ni signalement ne prive « Vendu », les versements ou le proprietaire de leurs traces.
  // Les actes du proprietaire (masquer, retablir, clore, agreer) vont au journal principal, budget de l'administration, comme bloquer et debloquer.
  // Ses lignes sont ordinaires (avis, reponse, signalement, ouverture d'un dossier vendeur) : journal plein, l'action passe et l'omission est comptee.
  let careJournal = Map.empty<Nat, Event>(); var nextCare : Nat = 0; var careOrd : Nat = 0; var careUnlogged : Nat = 0;
  transient let MAX_CARE_ORD : Nat = 20_000;
  func clog(who : Principal, what : Text, subject : Nat) {
    if (careOrd >= MAX_CARE_ORD) { careUnlogged += 1; unlogged += 1; return };
    Map.add(careJournal, Nat.compare, nextCare, {at = Time.now(); who; what; subject; sensitive = false}); nextCare += 1; careOrd += 1 };
  func daysNs(k : Text) : Int { setting(k) * DAY_NS };
  // Le pelerin et SA reservation : compte lu au registre a chaque appel ; la reservation d'un autre est « introuvable », jamais « interdite ».
  func mineC(caller : Principal, reservation : ReservationId) : async* {#ok : Reservation; #err : Error} {
    let acc = switch (await* asAccount(caller)) { case (#ok a) a; case (#err e) return #err(e) };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound); if (r.account == acc) #ok(r) else #err(#notFound) };
  func myReviewView(w : ReviewRow) : MyReview { {id = w.id; reservation = w.reservation; seller = w.seller; offer = w.offer; offerTitle = w.offerTitle; rating = w.rating; comment = w.comment;
    displayName = w.displayName; at = w.at; editedAt = w.editedAt; reply = w.reply; hidden = w.hidden; version = w.version} };
  // Droit de l'auteur, calcule a un seul endroit : myReview le rend, postReview l'applique. Une echeance atteinte reste permise ; depassee, c'est trop tard.
  func reviewState(r : Reservation) : (MyReviewState, ?ReviewRow) {
    let now = Time.now();
    let row : ?ReviewRow = switch (Map.get(reviewOfRes, Nat.compare, r.id)) { case (?id) Map.get(reviewRows, Nat.compare, id); case null null };
    switch row {
      case (?w) { let until = w.at + daysNs("review.editDays"); ({review = ?myReviewView(w); post = if (now > until) ?#tooLate else null; until = ?until}, row) };
      case null {
        if (r.soldAt == null) return ({review = null; post = ?#notSold; until = null}, null);   // jamais vendue
        switch (r.status, r.cancelledAt) {
          // Vente annulee : le premier avis reste possible pendant le delai regle apres l'annulation (A18).
          case (#cancelled, ?c) { let until = c + daysNs("review.afterCancelDays"); ({review = null; post = if (now > until) ?#tooLate else null; until = ?until}, null) };
          case _ ({review = null; post = null; until = null}, null) } } } };
  public shared ({caller}) func postReview(reservation : ReservationId, expected : Version, input : ReviewInput) : async CareResult<Version> {
    if (input.rating < 1 or input.rating > 5) return #err(#invalid("rating"));
    if (input.comment.size() > setting("review.commentMax")) return #err(#invalid("comment"));
    if (not okText(input.displayName, 40)) return #err(#invalid("displayName"));
    let r = switch (await* mineC(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    let (st, row) = reviewState(r); let now = Time.now();
    switch row {
      case null {
        switch (st.post) { case (?#notSold) return #err(#notSold); case (?#tooLate) return #err(#tooLate); case null {} };
        if (expected != 0) return #err(#stale);
        let id = nextReview; nextReview += 1;
        // Le titre est celui du bon, fige a la reservation : un changement de l'offre ne reecrit pas l'avis.
        Map.add(reviewRows, Nat.compare, id, {id; reservation = r.id; account = r.account; seller = r.seller; offer = r.offer; offerTitle = r.snapshot.offerTitle;
          rating = input.rating; comment = input.comment; displayName = input.displayName; at = now; editedAt = null; reply = null; replyBy = null;
          hidden = false; version = 1; reports = 0; lastReason = null; lastAt = null; hiddenReason = null; hiddenAt = null; hiddenBy = null});
        Map.add(reviewOfRes, Nat.compare, r.id, id); careSeq += 1; clog(caller, "review.posted", id); #ok(1) };
      case (?w) {
        if (expected == 0) return #err(#conflict);           // premier depot alors qu'un avis existe
        if (st.post != null) return #err(#tooLate);
        if (w.version != expected) return #err(#stale);
        // Repetition identique : meme reponse, rien d'ecrit, aucune ligne de journal.
        if (w.rating == input.rating and w.comment == input.comment and w.displayName == input.displayName) return #ok(w.version);
        let n = {w with rating = input.rating; comment = input.comment; displayName = input.displayName; editedAt = ?now; version = w.version + 1};
        Map.add(reviewRows, Nat.compare, w.id, n); careSeq += 1; clog(caller, "review.edited", w.id); #ok(n.version) } } };
  public shared ({caller}) func myReview(reservation : ReservationId) : async CareResult<MyReviewState> {
    let r = switch (await* mineC(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    #ok(reviewState(r).0) };
  func reviewsWhere(pred : ReviewRow -> Bool) : [ReviewRow] { Array.reverse(Array.filter(Iter.toArray(Map.values(reviewRows)), pred)) };   // les plus recents d'abord
  // ----- Vendeur : il lit tous les avis recus, masques compris ; il repond une fois ; il ne masque ni ne supprime -----
  public shared ({caller}) func sellerReviews(seller : Seller, offset : Nat, limit : Nat) : async CareResult<Page<SellerReview>> {
    switch (await* asSeller(caller, seller, #readRequests)) { case (?e) return #err(e); case null {} };
    let all = reviewsWhere(func(w : ReviewRow) : Bool { w.seller == seller });
    // Ni reservation, ni compte, ni numero public : l'avis ne designe pas son auteur a l'agence.
    #ok({items = Array.map<ReviewRow, SellerReview>(page(all, offset, limit), func(w : ReviewRow) : SellerReview { {id = w.id; offer = w.offer; offerTitle = w.offerTitle; rating = w.rating;
      comment = w.comment; displayName = w.displayName; at = w.at; editedAt = w.editedAt; reply = w.reply; hidden = w.hidden; version = w.version} }); total = all.size(); anchor = careSeq}) };
  public shared ({caller}) func replyReview(review : ReviewId, expected : Version, text : Text) : async CareResult<Version> {
    if (not okText(text, setting("review.commentMax"))) return #err(#invalid("text")); if (anon(caller)) return #err(#unauthenticated);
    let ?w0 = Map.get(reviewRows, Nat.compare, review) else return #err(#forbidden);   // avis inconnu : meme refus qu'a un appelant sans droit
    switch (await* asSeller(caller, w0.seller, #decideRequest)) { case (?e) return #err(e); case null {} };
    let ?w = Map.get(reviewRows, Nat.compare, review) else return #err(#notFound);
    if (w.version != expected) return #err(#stale); if (w.reply != null) return #err(#conflict);   // une seule reponse, non modifiable
    let n = {w with reply = ?{text; at = Time.now()}; replyBy = ?caller; version = w.version + 1};
    Map.add(reviewRows, Nat.compare, w.id, n); careSeq += 1; clog(caller, "review.replied", w.id); #ok(n.version) };
  // ----- Signalement : tout inscrit, une fois par personne et par avis, nombre par jour regle -----
  public shared ({caller}) func reportReview(review : ReviewId, reason : Text) : async CareResult<()> {
    if (not okText(reason, 300)) return #err(#invalid("reason"));
    let acc = switch (await* asAccount(caller)) { case (#ok a) a; case (#err e) return #err(e) };
    let ?w = Map.get(reviewRows, Nat.compare, review) else return #err(#notFound);
    if (w.hidden) return #err(#notFound);                 // un avis masque n'est plus public : il ne se signale pas et son existence n'est pas confirmee
    let mark = k2(review, acc); if (Map.get(reportMarks, Text.compare, mark) != null) return #err(#conflict);
    let now = Time.now(); let day : Int = now / DAY_NS;
    let today : Nat = switch (Map.get(reportDays, Nat.compare, acc)) { case (?(d, n)) { if (d == day) n else 0 }; case null 0 };
    if (today >= setting("reports.perDay")) return #err(#limit);
    Map.add(reportMarks, Text.compare, mark, now); Map.add(reportDays, Nat.compare, acc, (day, today + 1));
    // Un signalement ne change pas la version de l'avis : il ne peut pas perimer le geste du proprietaire.
    Map.add(reviewRows, Nat.compare, w.id, {w with reports = w.reports + 1; lastReason = ?reason; lastAt = ?now}); careSeq += 1; clog(caller, "review.reported", w.id); #ok(()) };
  // ----- Moderation par le proprietaire : deux listes distinctes (document du lot 3b, « Moderation, deux listes ») -----
  public shared ({caller}) func reviewReports(hidden : Bool, offset : Nat, limit : Nat) : async CareResult<Page<ReviewReport>> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let all = reviewsWhere(func(w : ReviewRow) : Bool { if hidden w.hidden else (not w.hidden and w.reports > 0) });
    #ok({items = Array.map<ReviewRow, ReviewReport>(page(all, offset, limit), func(w : ReviewRow) : ReviewReport {
      // A18 : un avis masque jamais signale ne rend que les metadonnees de moderation ; son contenu est vide (note a zero, aucune reponse).
      let bare = w.hidden and w.reports == 0;
      {review = w.id; seller = w.seller; offer = w.offer; offerTitle = w.offerTitle; rating = if bare 0 else w.rating; comment = if bare "" else w.comment;
        displayName = if bare "" else w.displayName; at = w.at; reply = if bare null else w.reply; hidden = w.hidden; version = w.version;
        reports = w.reports; lastReason = w.lastReason; lastAt = w.lastAt; hiddenReason = w.hiddenReason; hiddenAt = w.hiddenAt} }); total = all.size(); anchor = careSeq}) };
  public shared ({caller}) func setReviewHidden(review : ReviewId, expected : Version, hidden : Bool, reason : Text) : async CareResult<Version> {
    // Pour MASQUER seulement, expected = 0 vaut « sans version lue » (accord ecrit de ChatGPT, demande n° 58) : le proprietaire ne peut pas lire la
    // version d'un avis visible jamais signale, et le retrait de surete vise alors la derniere version. Toute version non nulle perimee reste refusee ;
    // retablir exige la version exacte (les versions commencent a 1 : zero est toujours perime).
    if (not okText(reason, 300)) return #err(#invalid("reason"));
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?w = Map.get(reviewRows, Nat.compare, review) else return #err(#notFound);
    if (w.version != expected and not (hidden and expected == 0)) return #err(#stale); if (w.hidden == hidden) return #err(#conflict);
    // Masquer est un retrait de surete : il passe toujours, l'omission de trace est comptee. Retablir exige sa trace (A15) : sinon refus, rien ne change.
    if (hidden) { logSensitive(caller, "review.hidden", review) } else { if (not logMust(caller, "review.restored", review, false)) return #err(#unavailable) };
    // hiddenReason et hiddenAt portent le DERNIER masquage ; un retablissement ne les efface pas.
    let n = if hidden ({w with hidden = true; hiddenReason = ?reason; hiddenAt = ?Time.now(); hiddenBy = ?caller; version = w.version + 1}) else ({w with hidden = false; version = w.version + 1});
    Map.add(reviewRows, Nat.compare, w.id, n); careSeq += 1; #ok(n.version) };
  // ----- Lectures publiques rapides : meme porte que le catalogue ; seulement les avis visibles d'un vendeur presentable -----
  // Meme regle que le profil public (sellerProfile), pour l'agence comme pour le prestataire : vendeur actif ET au moins une offre publiee, lue a
  // l'instant. L'observation du registre peut dater de quelques secondes ; la derniere offre retiree ferme donc avis, notes et agrement tout de suite.
  func hasPublished(s : Seller) : Bool { Map.any(offers, func(_ : Nat, r : OfferRow) : Bool { r.status == #published and r.seller == s }) };
  // Repere des listes dont le contenu depend aussi des offres, des reservations ou de l'observation du registre : il change quand l'un d'eux change.
  func careAnchor() : Nat { careSeq + changeSeq + snapGen };
  func sellerShown(s : Seller) : Bool { switch s {
    case (#agency a) { switch (Map.get(seen, Nat.compare, a)) { case (?x) x.state == #active and hasPublished(s); case null false } };
    // Prestataire : meme regle que son profil public (31 decembre 2026, 22 h 57) — actif ET au moins une offre publiee.
    case (#provider p) { switch (Map.get(providerRows, Nat.compare, p)) { case (?x) x.active and Map.any(offers, func(_ : Nat, r : OfferRow) : Bool { r.status == #published and r.seller == s }); case null false } } } };
  func ratingOf(pred : ReviewRow -> Bool) : ?Rating {
    var count : Nat = 0; var sum : Nat = 0;
    for (w in Map.values(reviewRows)) { if (not w.hidden and pred(w)) { count += 1; sum += Nat8.toNat(w.rating) } };
    // Sous le seuil regle : ni moyenne ni nombre. Moyenne x 100, arrondie au plus proche.
    if (count == 0 or count < setting("review.ratingMin")) null else ?{average100 = (sum * 100 + count / 2) / count; count} };
  public query ({caller}) func publicReviews(filter : ReviewFilter, offset : Nat, limit : Nat) : async CareResult<Page<PublicReview>> {
    switch (gate(caller)) { case (#err e) return #err(e); case (#ok _) {} };
    let all = reviewsWhere(func(w : ReviewRow) : Bool { not w.hidden and sellerShown(w.seller)
      and (switch (filter.seller) { case (?s) w.seller == s; case null true }) and (switch (filter.offer) { case (?o) w.offer == o; case null true }) });
    #ok({items = Array.map<ReviewRow, PublicReview>(page(all, offset, limit), func(w : ReviewRow) : PublicReview { {id = w.id; seller = w.seller; offer = w.offer; offerTitle = w.offerTitle;
      rating = w.rating; comment = w.comment; displayName = w.displayName; at = w.at; editedAt = w.editedAt; reply = w.reply} }); total = all.size(); anchor = careAnchor()}) };
  public query ({caller}) func sellerRating(seller : Seller) : async CareResult<?Rating> {
    switch (gate(caller)) { case (#err e) return #err(e); case (#ok _) {} };
    if (not sellerShown(seller)) return #ok(null);
    #ok(ratingOf(func(w : ReviewRow) : Bool { w.seller == seller })) };
  public query ({caller}) func offerRating(offer : OfferId) : async CareResult<?Rating> {
    switch (gate(caller)) { case (#err e) return #err(e); case (#ok _) {} };
    #ok(ratingOf(func(w : ReviewRow) : Bool { w.offer == offer and sellerShown(w.seller) })) };
  // ----------------------------------------------------------------------------------------------------------------------------------
  // LOT 3b, partie 2 : cloture d'une reclamation du pelerin, dossiers clos par destinataire, droit de reclamer, versements lus sous reclamation.
  // Ouverte, la reclamation reste dans Reservation.claim (lot 2). Close, elle passe ici et Reservation.claim redevient null :
  // la lecture exceptionnelle du proprietaire (dossier, preuve, versements) cesse d'elle-meme, et le verrou de la preuve tombe avec elle.
  // ----------------------------------------------------------------------------------------------------------------------------------
  // text : le texte du pelerin, garde pour LUI seul ; ni le vendeur ni le proprietaire ne le recoivent apres la cloture. closedBy : jamais rendu.
  type ClosedClaimRow = {id : CaseId; reservation : ReservationId; code : Text; seller : Seller; openedAt : Time; text : Text; closedAt : Time; conclusion : Text; closedBy : Principal};
  var nextCase : Nat = 1;   // un seul compteur pour les reclamations closes du pelerin et les dossiers du vendeur : un numero ne designe jamais deux dossiers
  let closedClaimRows = Map.empty<Nat, ClosedClaimRow>();
  let lastClaimClose = Map.empty<Nat, Time>();   // par reservation : date de la derniere cloture
  // Droit du pelerin d'ouvrir une reclamation, calcule a un seul endroit : claimRight le rend, openClaim (lot 2) l'applique.
  func claimRightOf(r : Reservation) : ClaimRight {
    if (r.claim != null) return {open = ?#alreadyOpen; until = null};
    switch (Map.get(lastClaimClose, Nat.compare, r.id)) {
      case null ({open = null; until = null});   // jamais de cloture : aucune echeance
      case (?t) { let until = t + daysNs("claim.reopenDays"); {open = if (Time.now() > until) ?#tooLate else null; until = ?until} } } };
  public shared ({caller}) func claimRight(reservation : ReservationId) : async CareResult<ClaimRight> {
    let r = switch (await* mineC(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    #ok(claimRightOf(r)) };
  public shared ({caller}) func closeClaim(reservation : ReservationId, expected : Version, conclusion : Text) : async CareResult<Version> {
    if (not okText(conclusion, 1000)) return #err(#invalid("conclusion"));
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);
    // Pas de reclamation ouverte : deja close (une cloture a eu lieu), ou jamais ouverte.
    let ?c = r.claim else return #err(if (Map.get(lastClaimClose, Nat.compare, r.id) != null) #closed else #noClaim);
    if (r.version != expected) return #err(#stale);
    // La cloture exige sa trace : ecrite d'abord, dans la meme etape ; sinon refus, rien ne change.
    if (not logMust(caller, "claim.closed", reservation, false)) return #err(#unavailable);
    let now = Time.now(); let id = nextCase; nextCase += 1;
    Map.add(closedClaimRows, Nat.compare, id, {id; reservation = r.id; code = r.code; seller = r.seller; openedAt = c.at; text = c.text; closedAt = now; conclusion; closedBy = caller});
    Map.add(lastClaimClose, Nat.compare, r.id, now);
    let n : Reservation = {r with claim = null; version = r.version + 1; updatedAt = now};
    Map.add(reservations, Nat.compare, r.id, n); changeSeq += 1; careSeq += 1; #ok(n.version) };
  func closedWhere(pred : ClosedClaimRow -> Bool) : [ClosedClaimRow] { Array.reverse(Array.filter(Iter.toArray(Map.values(closedClaimRows)), pred)) };
  // Le proprietaire relit ses conclusions, sans le texte du pelerin : sa lecture a cesse a la cloture.
  public shared ({caller}) func closedClaims(offset : Nat, limit : Nat) : async CareResult<Page<AdminClosedClaim>> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let all = closedWhere(func(_ : ClosedClaimRow) : Bool { true });
    #ok({items = Array.map<ClosedClaimRow, AdminClosedClaim>(page(all, offset, limit), func(x : ClosedClaimRow) : AdminClosedClaim {
      {id = x.id; reservation = x.reservation; code = x.code; seller = x.seller; openedAt = x.openedAt; closedAt = x.closedAt; conclusion = x.conclusion} }); total = all.size(); anchor = careSeq}) };
  public shared ({caller}) func sellerClosedClaims(seller : Seller, offset : Nat, limit : Nat) : async CareResult<Page<SellerClosedClaim>> {
    switch (await* asSeller(caller, seller, #readRequests)) { case (?e) return #err(e); case null {} };
    let all = closedWhere(func(x : ClosedClaimRow) : Bool { x.seller == seller });
    #ok({items = Array.map<ClosedClaimRow, SellerClosedClaim>(page(all, offset, limit), func(x : ClosedClaimRow) : SellerClosedClaim {
      {id = x.id; reservation = x.reservation; code = x.code; openedAt = x.openedAt; closedAt = x.closedAt; conclusion = x.conclusion} }); total = all.size(); anchor = careSeq}) };
  public shared ({caller}) func myClosedClaims(reservation : ReservationId, offset : Nat, limit : Nat) : async CareResult<Page<MyClosedClaim>> {
    let r = switch (await* mineC(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    let all = closedWhere(func(x : ClosedClaimRow) : Bool { x.reservation == r.id });
    #ok({items = Array.map<ClosedClaimRow, MyClosedClaim>(page(all, offset, limit), func(x : ClosedClaimRow) : MyClosedClaim {
      {id = x.id; reservation = x.reservation; code = x.code; openedAt = x.openedAt; text = x.text; closedAt = x.closedAt; conclusion = x.conclusion} }); total = all.size(); anchor = careSeq}) };
  // Versements lus par le proprietaire : seulement tant qu'une reclamation DU PELERIN est ouverte (une reclamation du vendeur n'ouvre rien).
  // Le droit et la reclamation, puis la reprise du montant saisi a « Vendu », puis la trace, puis la restitution, sans attente entre ces etapes.
  public shared ({caller}) func claimLedger(reservation : ReservationId) : async CareResult<Ledger> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);
    if (r.claim == null) return #err(#noClaim);
    if (not ensureAtSale<system>(r)) return #err(#unavailable);
    if (not logRead(caller, "ledger.readByAdmin", reservation)) return #err(#unavailable);
    #ok(ledgerOf(r)) };
  // ----------------------------------------------------------------------------------------------------------------------------------
  // LOT 3b, partie 3 : reclamation du VENDEUR. Dossier distinct : il n'ouvre aucune lecture de la reservation, du contact, de la preuve
  // ni des versements, et ne fige rien. Le pelerin n'en recoit que la date d'ouverture (A18).
  // ----------------------------------------------------------------------------------------------------------------------------------
  type CaseRow = {id : CaseId; reservation : ReservationId; code : Text; seller : Seller; at : Time; text : Text;
    closedAt : ?Time; conclusion : ?Text; version : Version; openedBy : Principal; closedBy : ?Principal};
  let caseRows = Map.empty<Nat, CaseRow>();
  func casesWhere(pred : CaseRow -> Bool) : [CaseRow] { Array.reverse(Array.filter(Iter.toArray(Map.values(caseRows)), pred)) };
  // A18 : le Chef seul agit pour l'agence (au registre, le droit de gerer l'equipe, que lui seul detient) ; le prestataire agit pour lui-meme.
  func asChief(caller : Principal, s : Seller) : async* ?Error { await* asSeller(caller, s, #manageTeam) };
  public shared ({caller}) func openSellerCase(reservation : ReservationId, key : Text, text : Text) : async CareResult<CaseId> {
    if (not okText(key, 64)) return #err(#invalid("key")); if (not okText(text, 1000)) return #err(#invalid("text")); if (anon(caller)) return #err(#unauthenticated);
    let ?r0 = Map.get(reservations, Nat.compare, reservation) else return #err(#forbidden);   // reservation inconnue : meme refus qu'a un appelant sans droit
    switch (await* asChief(caller, r0.seller)) { case (?e) return #err(e); case null {} };
    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);
    let content = to_candid (reservation, text);
    switch (replay(r.seller, "sellerCase", key, content)) { case (#same id) return #ok(id); case (#conflict) return #err(#conflict); case (#fresh) {} };
    var open : Nat = 0; for (x in Map.values(caseRows)) { if (x.seller == r.seller and x.closedAt == null) open += 1 };
    if (open >= setting("sellerCases.openPerSeller")) return #err(#limit);
    let id = nextCase; nextCase += 1;
    Map.add(caseRows, Nat.compare, id, {id; reservation = r.id; code = r.code; seller = r.seller; at = Time.now(); text; closedAt = null; conclusion = null; version = 1; openedBy = caller; closedBy = null});
    remember(r.seller, "sellerCase", key, content, id); careSeq += 1; clog(caller, "sellerCase.opened", id); #ok(id) };
  public shared ({caller}) func mySellerCases(seller : Seller, offset : Nat, limit : Nat) : async CareResult<Page<SellerCase>> {
    switch (await* asChief(caller, seller)) { case (?e) return #err(e); case null {} };
    let all = casesWhere(func(x : CaseRow) : Bool { x.seller == seller });
    #ok({items = Array.map<CaseRow, SellerCase>(page(all, offset, limit), func(x : CaseRow) : SellerCase {
      {id = x.id; reservation = x.reservation; code = x.code; at = x.at; text = x.text; closedAt = x.closedAt; conclusion = x.conclusion; version = x.version} }); total = all.size(); anchor = careSeq}) };
  public shared ({caller}) func sellerCases(open : Bool, offset : Nat, limit : Nat) : async CareResult<Page<AdminSellerCase>> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let all = casesWhere(func(x : CaseRow) : Bool { (x.closedAt == null) == open });
    // De la reservation, le proprietaire ne recoit que le numero, le numero public et l'etat : ni voyageurs, ni contact, ni montants.
    #ok({items = Array.map<CaseRow, AdminSellerCase>(page(all, offset, limit), func(x : CaseRow) : AdminSellerCase {
      let status : ReservationStatus = switch (Map.get(reservations, Nat.compare, x.reservation)) { case (?r) r.status; case null #cancelled };
      {id = x.id; reservation = x.reservation; code = x.code; seller = x.seller; status; at = x.at; text = x.text; closedAt = x.closedAt; conclusion = x.conclusion; version = x.version} }); total = all.size(); anchor = careAnchor()}) };
  public shared ({caller}) func closeSellerCase(id : CaseId, expected : Version, conclusion : Text) : async CareResult<Version> {
    if (not okText(conclusion, 1000)) return #err(#invalid("conclusion"));
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?x = Map.get(caseRows, Nat.compare, id) else return #err(#notFound);
    if (x.closedAt != null) return #err(#closed); if (x.version != expected) return #err(#stale);
    if (not logMust(caller, "sellerCase.closed", id, false)) return #err(#unavailable);
    let n = {x with closedAt = ?Time.now(); conclusion = ?conclusion; closedBy = ?caller; version = x.version + 1};
    Map.add(caseRows, Nat.compare, id, n); careSeq += 1; #ok(n.version) };
  // Vue du pelerin : une date par dossier du vendeur sur SA reservation, dans l'ordre d'ouverture. Rien ne distingue un dossier ouvert d'un dossier clos :
  // la reponse est la meme avant et apres la cloture.
  public shared ({caller}) func caseNotices(reservation : ReservationId) : async CareResult<[CaseNotice]> {
    let r = switch (await* mineC(caller, reservation)) { case (#ok r) r; case (#err e) return #err(e) };
    #ok(Array.filterMap<CaseRow, CaseNotice>(Iter.toArray(Map.values(caseRows)), func(x : CaseRow) : ?CaseNotice { if (x.reservation == r.id) ?{at = x.at} else null })) };
  // ----------------------------------------------------------------------------------------------------------------------------------
  // LOT 3b, partie 4 : agrement Hajj. Labbayk ne le delivre pas : il enregistre et affiche la decision de l'autorite du pays (ticket n° 42, etape 2).
  // UNE voie pour accorder ou renouveler (setHajjApproval), UNE pour retirer (setHajjApproved(…, false), lot 1), UN compteur (SellerSheet.hajjVersion).
  // A18 : l'indicateur seul ne vaut pas agrement ; il faut le document complet, non echu. Les ventes deja faites ne sont jamais touchees.
  // ----------------------------------------------------------------------------------------------------------------------------------
  func countryOk(t : Text) : Bool { if (t.size() != 2) return false; for (c in t.chars()) { if (c < 'A' or c > 'Z') return false }; true };   // deux lettres majuscules
  public shared ({caller}) func setHajjApproval(agency : AgencyId, expected : Version, input : HajjApprovalInput) : async CareResult<Version> {
    if (anon(caller)) return #err(#unauthenticated);
    if (not countryOk(input.country)) return #err(#invalid("country"));
    if (not okText(input.authority, 120)) return #err(#invalid("authority")); if (not okText(input.number, 60)) return #err(#invalid("number"));
    if (input.season < 1400 or input.season > 1600) return #err(#invalid("season"));
    if (not validDay(input.validUntil) or hajjPast(input.validUntil)) return #err(#invalid("validUntil"));   // on n'enregistre pas un agrement deja echu
    let t0 = Time.now();
    let found : Bool = try { let fa = reg.isAdmin(caller); let fb = reg.agenciesBrief([agency]); let ra = await fa; let rb = await fb;
      if (late(t0)) { registryFailures += 1; return #err(#registry) };
      switch ra { case (#ok true) {}; case (#ok false) return #err(#forbidden); case (#err e) return #err(mapErr(e)) };
      switch rb { case (#ok x) x.items.size() == 1; case (#err e) return #err(mapErr(e)) } } catch (_) { return #err(#registry) };
    if (not found) return #err(#notFound);   // jamais d'agrement pose d'avance sur un numero d'agence qui n'existe pas
    let s = #agency agency; let r = sellerRow(s); if (r.hajjVersion != expected) return #err(#stale);
    if (hajjPast(input.validUntil)) return #err(#invalid("validUntil"));   // relu apres l'attente : le jour a pu changer
    if (not logMust(caller, "hajj.approved", agency, false)) return #err(#unavailable);   // accorder exige sa trace
    let n = {r with hajjApproved = true; hajjVersion = r.hajjVersion + 1}; Map.add(sellers, Text.compare, sellerKey(s), n);
    Map.add(hajjRows, Nat.compare, agency, {country = input.country; authority = input.authority; number = input.number; season = input.season; validUntil = input.validUntil; recordedAt = Time.now(); by = caller});
    changeSeq += 1; #ok(n.hajjVersion) };
  // L'agence concernee (droit de lire ses offres) et le proprietaire. La version reste lisible quand il n'y a pas, ou plus, d'agrement.
  public shared ({caller}) func sellerHajjApproval(agency : AgencyId) : async CareResult<HajjApprovalState> {
    if (anon(caller)) return #err(#unauthenticated);
    switch (await* asAdmin(caller)) { case null {}; case (?#registry) return #err(#registry);
      case _ { switch (await* asSeller(caller, #agency agency, #readOffers)) { case (?e) return #err(e); case null {} } } };
    let r = sellerRow(#agency agency);
    let approval : ?HajjApproval = if (not r.hajjApproved) null else { switch (Map.get(hajjRows, Nat.compare, agency)) {
      case (?h) ?{agency; country = h.country; authority = h.authority; number = h.number; season = h.season; validUntil = h.validUntil; expired = hajjPast(h.validUntil); recordedAt = h.recordedAt};
      case null null } };
    #ok({version = r.hajjVersion; approval}) };
  // Lecture publique : seulement un agrement EN COURS d'une agence presentable ; absent, retire ou echu : null.
  public query ({caller}) func hajjApproval(agency : AgencyId) : async CareResult<?PublicHajjApproval> {
    switch (gate(caller)) { case (#err e) return #err(e); case (#ok _) {} };
    if (not sellerShown(#agency agency) or not hajjOk(#agency agency)) return #ok(null);
    let ?h = Map.get(hajjRows, Nat.compare, agency) else return #ok(null);
    #ok(?{authority = h.authority; country = h.country; number = h.number; season = h.season; validUntil = h.validUntil}) };
  // Compteurs du proprietaire : aucune donnee personnelle.
  public shared ({caller}) func careStatus() : async CareResult<CareStatus> {
    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };
    var hiddenReviews = 0; var reported = 0; for (w in Map.values(reviewRows)) { if (w.hidden) hiddenReviews += 1 else if (w.reports > 0) reported += 1 };
    var openClaims = 0; for (r in Map.values(reservations)) { if (r.claim != null) openClaims += 1 };
    var openSellerCases = 0; for (x in Map.values(caseRows)) { if (x.closedAt == null) openSellerCases += 1 };
    var hajjApprovals = 0; var hajjExpired = 0; for ((a, h) in Map.entries(hajjRows)) { if (sellerRow(#agency a).hajjApproved) { if (hajjPast(h.validUntil)) hajjExpired += 1 else hajjApprovals += 1 } };
    // reviewReports : avis visibles ayant au moins un signalement, c'est-a-dire le total de la liste 1 de la moderation.
    #ok({reviews = Map.size(reviewRows); hiddenReviews; reviewReports = reported; openClaims; closedClaims = Map.size(closedClaimRows);
      openSellerCases; closedSellerCases = Map.size(caseRows) - openSellerCases; hajjApprovals; hajjExpired}) };
};
