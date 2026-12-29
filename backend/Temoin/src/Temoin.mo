// Labbayk V8 LAB — Service TEMOIN, factice. Il represente n'importe quel service metier (Commerce, plus tard Dossiers ou Messagerie)
// qui interroge le registre Entreprise avant chaque operation (A2). Il ne contient aucune regle metier. Jamais installe sur le reseau.
import Principal "mo:core/Principal";
import Time "mo:core/Time";
import Array "mo:core/Array";
persistent actor class Temoin(registry : Principal) {
  public type Operation = {#createDraft; #editOffer; #submitOffer; #resumeOffer; #publishOffer; #decideRequest; #suspendOffer; #cancelRequest; #safetyRead; #readOffers; #readRequests; #supportReply; #supportManage; #readFiles; #depositDoc; #verifyDoc; #deleteDoc; #exportFiles; #manageTeam; #manageTasks};
  public type Error = {#unauthenticated; #forbidden; #notFound; #conflict; #stale; #expired; #suspended; #notOperational; #policyRequired; #recoveryRequired; #alreadyLinked; #limit; #unavailable; #invalid : Text};
  public type Decision = {allowed : Bool; stateSeq : Nat; decidedAt : Int; validUntil : Int; blockedBy : ?Error};
  public type Refus = {#refuse : Error; #indisponible; #tropTard; #obsolete};
  public type Res = {#ok : {stateSeq : Nat; total : Nat}; #err : Refus};
  type Api = actor { decide : shared query (Nat, Principal, Operation) -> async {#ok : Decision; #err : Error} };
  type Prepared = {id : Nat; who : Principal; agency : Nat; op : Operation; stateSeq : Nat; validUntil : Int};
  var total : Nat = 0; var prepared : [Prepared] = []; var nextId : Nat = 1; var derniere : ?Decision = null;
  func ask(agency : Nat, who : Principal, op : Operation) : async {#ok : Decision; #err : Refus} {
    try { switch (await (actor (Principal.toText(registry)) : Api).decide(agency, who, op)) {
        case (#err e) #err(#refuse e);
        case (#ok d) { derniere := ?d; if (not d.allowed) return #err(#refuse(switch (d.blockedBy) { case (?e) e; case null #forbidden }));
          if (Time.now() >= d.validUntil) return #err(#tropTard);             // autorisation recue a ou apres sa limite : refusee (A1)
          #ok d } } }
    catch _ { #err(#indisponible) } };                                          // registre injoignable : refus, jamais d'autorisation par defaut
  // Operation en un temps : verification puis effet dans le meme appel.
  public shared ({caller}) func agir(agency : Nat, op : Operation) : async Res {
    switch (await ask(agency, caller, op)) { case (#err r) #err r; case (#ok d) { if (Time.now() >= d.validUntil) return #err(#tropTard); total += 1; #ok({stateSeq = d.stateSeq; total}) } } };
  // Operation en deux temps (R9) : l'autorisation obtenue a la preparation n'est JAMAIS reutilisee telle quelle a la fin.
  public shared ({caller}) func preparer(agency : Nat, op : Operation) : async {#ok : Nat; #err : Refus} {
    switch (await ask(agency, caller, op)) { case (#err r) #err r; case (#ok d) { if (Time.now() >= d.validUntil) return #err(#tropTard); let id = nextId; nextId += 1;
      prepared := Array.concat(prepared, [{id; who = caller; agency; op; stateSeq = d.stateSeq; validUntil = d.validUntil}]); #ok id } } };
  public shared ({caller}) func terminer(id : Nat) : async Res {
    let ?p = Array.find(prepared, func(x : Prepared) : Bool { x.id == id and x.who == caller }) else return #err(#refuse(#notFound));
    // Consommer avant le premier await empêche deux fins concurrentes du même acte.
    prepared := Array.filter(prepared, func(x : Prepared) : Bool { x.id != id });
    switch (await ask(p.agency, caller, p.op)) {                                  // nouvelle verification obligatoire
      case (#err r) #err r;
      case (#ok d) { if (Time.now() >= d.validUntil) return #err(#tropTard); total += 1; #ok({stateSeq = d.stateSeq; total}) } } };
  public query func vue() : async {total : Nat; enAttente : Nat; derniere : ?Decision} { {total; enAttente = prepared.size(); derniere} };
}
