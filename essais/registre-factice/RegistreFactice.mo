// REGISTRE FACTICE — pour les essais seulement. Jamais installe ailleurs que sous PocketIC, jamais livre.
// Il repond a Commerce comme le registre (decide, accountOf, isAdmin, accountsExist, agenciesBrief, settings), mais l'essai commande
// ce qui change ENTRE deux reponses : etat de l'agence apres la prochaine lecture, date d'observation rendue, reponse retenue.
// Une seule agence, numero 1. Tout appelant a le compte 1. Ici ces methodes sont des ecritures, pour pouvoir changer d'etat en repondant.
import Time "mo:core/Time";
import Array "mo:core/Array";
persistent actor class RegistreFactice(admin : Principal) {
  type RError = {#recoveryRequired; #conflict; #expired; #notOperational; #invalid : Text; #forbidden; #limit; #alreadyLinked; #stale; #notFound; #unauthenticated; #policyRequired; #suspended; #unavailable};
  type RResult<T> = {#ok : T; #err : RError};
  type ROperation = {#createDraft; #editOffer; #publishOffer; #suspendOffer; #resumeOffer; #readOffers; #safetyRead; #manageTeam; #readRequests; #decideRequest; #cancelRequest; #readFiles; #verifyDoc; #manageTasks};
  type RDecision = {allowed : Bool; blockedBy : ?RError; decidedAt : Int; stateSeq : Nat; validUntil : Int};
  type RAgencyState = {#active; #closed; #expired; #pending; #suspended};
  type RBrief = {id : Nat; name : Text; state : RAgencyState; seq : Nat};
  type RSetting = {key : Text; value : Nat; min : Nat; max : Nat; default : Nat};
  var state : RAgencyState = #active; var seq : Nat = 1;
  var next : ?RAgencyState = null;   // etat que prendra l'agence juste APRES la prochaine reponse (decide, ou agenciesBrief sur l'agence)
  var atFixed : ?Int = null;         // si elle est posee : date d'observation rendue par agenciesBrief, a la place de l'heure courante
  var decides : Nat = 0; var briefs : Nat = 0;
  var exists : Nat = 0; var dropAdmin : Bool = false; var adminGone : Bool = false;
  var accounts : [(Principal, Nat)] = []; var without : [Principal] = [];
  var validFor : Int = 60_000_000_000;   // duree de validite d'un accord de decide ; l'essai peut la mettre a zero ou en negatif (accord deja echu)
  var existsMode : Nat = 0;   // lecture d'existence : 0 repond ; 1 rend l'erreur unavailable ; 2 rend forbidden (service non enregistre) ; 3 s'arrete (panne)
  // Retenue : la prochaine reponse de decide ou de accountsExist (une seule) n'est rendue qu'apres release(). L'essai impose ainsi l'ordre de deux ecritures.
  var holdAcc : Bool = false; var holdAdm : Bool = false;
  var hold : Bool = false; var holding : Bool = false; var released : Bool = false;
  // Lot 3a, par operation : echeance absolue imposee a l'accord d'UNE operation ; retenue de la reponse d'UNE operation ; refus d'UNE operation.
  var opUntil : ?(ROperation, Int) = null; var opHold : ?ROperation = null; var opDeny : ?ROperation = null;
  public func setOpUntil(x : ?(ROperation, Int)) : async () { opUntil := x };
  public func holdOp(op : ROperation) : async () { opHold := ?op; released := false };
  public func denyOp(x : ?ROperation) : async () { opDeny := x };
  func step() { switch next { case (?s) { state := s; seq += 1; next := null }; case null {} } };
  // ----- commandes de l'essai -----
  public func setState(s : RAgencyState) : async () { state := s; seq += 1; next := null };
  public func afterNextAnswer(s : RAgencyState) : async () { next := ?s };
  public func setAtFixed(ns : ?Int) : async () { atFixed := ns };
  public func adminGoneAfterNextExists() : async () { dropAdmin := true };
  public func setAdminGone(b : Bool) : async () { adminGone := b; dropAdmin := false };
  public func setExistsMode(n : Nat) : async () { existsMode := n };
  public func setValidFor(ns : Int) : async () { validFor := ns };
  public func holdNext() : async () { hold := true; released := false };
  public func release() : async () { released := true };
  public query func isHolding() : async Bool { holding };
  public func noop() : async () {};
  func retain() : async* () { if (hold) { hold := false; holding := true; while (not released) { await noop() }; holding := false } };
  public query func existsCalls() : async Nat { exists };
  public query func counters() : async {decides : Nat; briefs : Nat; state : RAgencyState} { {decides; briefs; state} };
  // ----- ce que Commerce appelle -----
  public func decide(agency : Nat, _who : Principal, op : ROperation) : async RResult<RDecision> {
    await* retain();
    decides += 1; let now = Time.now();
    let until : Int = switch opUntil { case (?(o, t)) { if (o == op) t else now + validFor }; case null now + validFor };
    let r0 : RResult<RDecision> = if (agency != 1) #err(#notFound)
      else if (opDeny == ?op) #ok({allowed = false; blockedBy = ?#forbidden; decidedAt = now; stateSeq = seq; validUntil = now + 60_000_000_000})
      else if (state == #active or (state == #suspended and (op == #suspendOffer or op == #safetyRead))) #ok({allowed = true; blockedBy = null; decidedAt = now; stateSeq = seq; validUntil = until})
      else #ok({allowed = false; blockedBy = ?(if (state == #suspended) #suspended else #notOperational); decidedAt = now; stateSeq = seq; validUntil = now + 60_000_000_000});
    step();
    // La reponse est calculee a l'arrivee, puis retenue si l'essai l'a demande pour cette operation.
    if (opHold == ?op) { opHold := null; holding := true; while (not released) { await noop() }; holding := false };
    r0 };
  // Tout appelant a le compte 1, sauf ceux que l'essai a designes (lot 2 : un pelerin distinct du vendeur).
  public func setAccount(p : Principal, n : Nat) : async () { accounts := Array.concat(Array.filter<(Principal, Nat)>(accounts, func(x : (Principal, Nat)) : Bool { x.0 != p }), [(p, n)]) };
  // Retenue de la prochaine reponse de accountOf (une seule), a part de l'autre : elle impose l'ordre quand la premiere ecriture est celle d'un prestataire.
  public func holdNextAccount() : async () { holdAcc := true; released := false };
  // La reponse est CALCULEE a l'arrivee de l'appel, puis eventuellement retenue : l'essai peut retirer le compte entre-temps et faire
  // repondre « aucun compte » a l'appel suivant, pendant que la premiere reponse, favorable, attend.
  public func setNoAccount(p : Principal, b : Bool) : async () { without := Array.concat(Array.filter<Principal>(without, func(x : Principal) : Bool { x != p }), if b [p] else []) };
  public func accountOf(p : Principal) : async RResult<?Nat> {
    let r : RResult<?Nat> = if (Array.any<Principal>(without, func(x : Principal) : Bool { x == p })) #ok(null) else switch (Array.find<(Principal, Nat)>(accounts, func(x : (Principal, Nat)) : Bool { x.0 == p })) { case (?x) #ok(?x.1); case null #ok(?1) };
    if (holdAcc) { holdAcc := false; holding := true; while (not released) { await noop() }; holding := false }; r };
  // Retenue de la prochaine reponse de isAdmin (une seule) : pour l'essai d'une autorisation du proprietaire arrivee trop tard.
  public func holdNextAdmin() : async () { holdAdm := true; released := false };
  public func isAdmin(p : Principal) : async RResult<Bool> { if (holdAdm) { holdAdm := false; holding := true; while (not released) { await noop() }; holding := false }; #ok(p == admin and not adminGone) };
  // Le compte 1 existe, aucun autre. Si l'essai l'a commande, le proprietaire perd son droit juste APRES cette reponse.
  public func accountsExist(ids : [Nat]) : async RResult<[Bool]> { await* retain(); exists += 1;
    if (existsMode == 1) return #err(#unavailable); if (existsMode == 2) return #err(#forbidden); if (existsMode == 3) { assert false };
    let r = #ok(Array.map<Nat, Bool>(ids, func(i : Nat) : Bool { i == 1 })); if (dropAdmin) { adminGone := true; dropAdmin := false }; r };
  public func agenciesBrief(ids : [Nat]) : async RResult<{changeSeq : Nat; at : Int; items : [RBrief]}> {
    briefs += 1;
    let items = Array.filterMap<Nat, RBrief>(ids, func(i : Nat) : ?RBrief { if (i == 1) ?{id = 1; name = "Agence Factice"; state; seq} else null });
    let r = #ok({changeSeq = seq; at = (switch atFixed { case (?t) t; case null Time.now() }); items});
    if (items.size() > 0) step();   // la relecture periodique sans agence publiee ne consomme pas la commande
    r };
  public func settings() : async [RSetting] { [{key = "public.browse"; value = 1; min = 0; max = 1; default = 1}, {key = "public.prices"; value = 1; min = 0; max = 1; default = 1}] };
};
