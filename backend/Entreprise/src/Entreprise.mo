// Labbayk V8 LAB — Registre Entreprise, tranche 1 « Compte et agence » (contrat v3.0).
// Developpement LOCAL (etapes 1A/1B). Jamais installe sur le reseau ICP. Donnees fictives uniquement.
// Decisions appliquees : plan directeur V1.6 (B2 compte permanent, B3 identifiants permanents, B4 perimetre agence, B6 versions,
// B7 cles de rejeu et pagination), D2/D3 (22A), F2 (24A), D8 (second moyen de recuperation), A1 (retrait des droits), A2 (interrogation directe).
import Array "mo:core/Array";
import Principal "mo:core/Principal";
import Time "mo:core/Time";
import Text "mo:core/Text";
import Nat "mo:core/Nat";
import Set "mo:core/Set";
import VarArray "mo:core/VarArray";
import Blob "mo:core/Blob";
import Nat8 "mo:core/Nat8";

persistent actor class Entreprise(installer : Principal) {
  public type AccountId = Nat; public type AgencyId = Nat; public type NominationId = Nat; public type Version = Nat; public type Time = Int;
  public type Role = {#chief; #sales; #files; #accounting; #logistics; #readOnly};
  public type Direction = {#none; #acting; #suspended};
  public type AgencyState = {#pending; #active; #suspended; #expired; #closed};
  public type PendingReason = {#neverActivated; #noActingChief; #chiefSuspended};
  public type Permission = {#manageTeam; #acceptPolicy; #editProfile; #sell; #decide; #readRequests; #manageTasks; #readProfile; #readLog; #safety; #safetyRead; #readOffers; #supportReply; #supportManage; #readFiles; #depositDoc; #verifyDoc; #deleteDoc; #exportFiles};
  public type Operation = {#createDraft; #editOffer; #submitOffer; #resumeOffer; #publishOffer; #decideRequest; #suspendOffer; #cancelRequest; #safetyRead; #readOffers; #readRequests; #supportReply; #supportManage; #readFiles; #depositDoc; #verifyDoc; #deleteDoc; #exportFiles; #manageTeam; #manageTasks};
  public type Error = {#unauthenticated; #forbidden; #notFound; #conflict; #stale; #expired; #suspended; #notOperational; #policyRequired; #recoveryRequired; #alreadyLinked; #limit; #unavailable; #invalid : Text};
  public type Result<T> = {#ok : T; #err : Error};
  // ---- Donnees enregistrees (chaque type porte sa version ; le schema global est SCHEMA)
  public type Account = {id : AccountId; version : Version; keys : [Principal]; recovery : [Principal]; createdAt : Time};
  public type AgencyRow = {id : AgencyId; version : Version; seq : Nat; name : Text; country : Text; city : Text; reference : Text; validUntil : Time; activated : Bool; hold : Bool; closed : Bool; chiefSuspended : Bool; about : Text; contact : Text; createdAt : Time; key : Text; policyAccepted : ?{version : Nat; at : Time}};
  public type MemberRow = {agency : AgencyId; account : AccountId; role : Role; active : Bool; version : Version; since : Time};
  public type NominationRow = {id : NominationId; agency : AgencyId; candidate : AccountId; expiresAt : Time; key : Text; status : {#open; #accepted; #declined; #cancelled}};
  public type PolicyVersion = {version : Nat; policyLabel : Text; documentHash : Text; at : Time};
  public type Event = {seq : Nat; at : Time; action : Text; author : ?AccountId; agency : ?AgencyId; ref : Nat};
  public type Meta = {schema : Nat; contract : Nat; nextAccount : Nat; nextAgency : Nat; nextNomination : Nat; nextEvent : Nat; changeSeq : Nat; decisionTtl : Int; services : [Principal]; unlogged : Nat; writeLimit : Nat};
  // ---- Vues
  public type AgencyInput = {name : Text; country : Text; city : Text; reference : Text; validUntil : Time; key : Text};
  public type RecordUpdate = {name : Text; city : Text; reference : Text; validUntil : Time};
  public type AgencyRecord = {id : AgencyId; version : Version; seq : Nat; name : Text; country : Text; city : Text; reference : Text; validUntil : Time; state : AgencyState; pendingReason : ?PendingReason; activated : Bool; hold : Bool; direction : Direction; closed : Bool; expired : Bool; operational : Bool; about : Text; contact : Text; createdAt : Time; chief : ?AccountId};
  public type Member = {account : AccountId; role : Role; active : Bool; version : Version; since : Time};
  public type Membership = {agency : AgencyId; name : Text; role : Role; active : Bool; agencyState : AgencyState; agencySeq : Nat; permissions : [Permission]};
  public type Nomination = {id : NominationId; agency : AgencyId; candidate : AccountId; expiresAt : Time};
  public type PolicyStatus = {current : Nat; accepted : ?{version : Nat; at : Time}};
  public type Decision = {allowed : Bool; stateSeq : Nat; decidedAt : Time; validUntil : Time; blockedBy : ?Error};
  public type AccountView = {id : AccountId; version : Version; keys : [Principal]; recovery : [Principal]; createdAt : Time; recoveryReady : Bool};
  public type RegistryQuery = {state : ?AgencyState; country : ?Text; text : ?Text; sort : {#id; #name; #validUntil}; descending : Bool; offset : Nat; limit : Nat};
  public type MembersQuery = {role : ?Role; activeOnly : Bool; offset : Nat; limit : Nat};
  public type Page<T> = {total : Nat; items : [T]; changeSeq : Nat};

  transient let SCHEMA : Nat = 1; transient let CONTRACT : Nat = 3;
  transient let MAX_KEYS : Nat = 5; transient let MAX_RECOVERY : Nat = 2; transient let MAX_ACCOUNTS : Nat = 20_000; transient let MAX_AGENCIES : Nat = 2_000;
  transient let MAX_MEMBERS : Nat = 200; transient let MAX_EVENTS : Nat = 20_000; transient let MAX_POLICIES : Nat = 500; transient let MAX_SERVICES : Nat = 20; transient let PAGE_MAX : Nat = 100;
  transient let NOMINATION_TTL : Int = 7 * 86_400_000_000_000; transient let DECISION_TTL_MAX : Int = 60_000_000_000;

  var admin : Principal = installer; var pendingAdmin : ?Principal = null;
  var accounts : [Account] = []; var agencies : [AgencyRow] = []; var memberRows : [MemberRow] = []; var nominations : [NominationRow] = [];
  var policies : [PolicyVersion] = []; var events : [Event] = []; var services : [Principal] = [];
  var nextAccount : Nat = 1; var nextAgency : Nat = 1; var nextNomination : Nat = 1; var nextEvent : Nat = 1; var changeSeq : Nat = 0; var unlogged : Nat = 0;
  var decisionTtl : Int = 5_000_000_000; var restoring : Bool = false;
  // v3.1 — Limite de debit : ecritures par cle et par jour. Reglage de la plateforme, jamais un nombre fige (plan directeur, 3.1).
  // v3.2 — Acces par code (decision du proprietaire, annexe A4). Les codes en attente ne sont pas exportes : ils expirent en 24 heures.
  public type CodeKind = {#invite : {agency : AgencyId; role : Role}; #relink : {agency : AgencyId; account : AccountId}; #device : {account : AccountId}};
  public type CodeRow = {code : Text; kind : CodeKind; issuer : AccountId; expiresAt : Time};
  public type Sponsor = {account : AccountId; agency : AgencyId};
  public type Issued = {code : Text; expiresAt : Time};
  public type Access = {#none; #open; #sponsored : AgencyId; #independent};
  var codes : [CodeRow] = []; var sponsors : [Sponsor] = [];
  // v3.3 — Reglages (A6), numeros de telephone (A5), service de verification.
  public type Setting = {key : Text; value : Nat};
  public type SettingInfo = {key : Text; value : Nat; min : Nat; max : Nat; default : Nat};
  public type PhoneLevel = {#declared; #confirmed : AgencyId; #verified};
  public type PhoneRow = {account : AccountId; phone : Text; level : PhoneLevel; at : Time};
  public type PublicAgency = {id : AgencyId; name : Text; country : Text; city : Text; reference : Text; about : Text; contact : ?Text};
  public type PublicQuery = {country : ?Text; text : ?Text; offset : Nat; limit : Nat};
  var settingRows : [Setting] = []; var phones : [PhoneRow] = []; var verifiers : [Principal] = [];
  var writeLimit : Nat = 500; var usageDay : Int = 0; var usage : [{who : Principal; n : Nat}] = [];
  // R3 (revue de securite, ticket 23). Le quota appartient au COMPTE et non plus a la cle : `usage` reste declaree pour la
  // compatibilite de mise a jour mais n'est plus alimentee. Compteurs du jour : comptes libres crees, codes faux presentes.
  var usageAcc : [{acc : Nat; n : Nat}] = []; var signupDay : Int = 0; var signupsToday : Nat = 0; var badCodeDay : Int = 0; var badCodes : Nat = 0;

  // ================= Outils =================
  func anon(p : Principal) : Bool { Principal.isAnonymous(p) };
  func hasP(xs : [Principal], p : Principal) : Bool { Array.any(xs, func(x : Principal) : Bool { x == p }) };
  func acct(p : Principal) : ?Account { Array.find(accounts, func(a : Account) : Bool { hasP(a.keys, p) }) };
  func recOf(p : Principal) : ?Account { Array.find(accounts, func(a : Account) : Bool { hasP(a.recovery, p) }) };
  func linked(p : Principal) : Bool { acct(p) != null or recOf(p) != null };
  // Une identité de service ou d'administration ne sert jamais de clé personnelle.
  func reserved(p : Principal) : Bool {
    p == admin or pendingAdmin == ?p or hasP(services, p) or hasP(verifiers, p) or p == Principal.fromText("aaaaa-aa")
  };
  func account(id : AccountId) : ?Account { Array.find(accounts, func(a : Account) : Bool { a.id == id }) };
  func putAccount(n : Account) { accounts := Array.map(accounts, func(a : Account) : Account { if (a.id == n.id) n else a }) };
  func ag(id : AgencyId) : ?AgencyRow { Array.find(agencies, func(a : AgencyRow) : Bool { a.id == id }) };
  func putAgency(n : AgencyRow) { agencies := Array.map(agencies, func(a : AgencyRow) : AgencyRow { if (a.id == n.id) n else a }) };
  // Toute modification qui touche les droits avance le numero d'etat de l'agence et le compteur global.
  func bump(a : AgencyRow) : AgencyRow { changeSeq += 1; {a with version = a.version + 1; seq = a.seq + 1} };
  func touch(id : AgencyId) { switch (ag(id)) { case (?a) putAgency(bump(a)); case null {} } };
  func member(agency : AgencyId, who : AccountId) : ?MemberRow { Array.find(memberRows, func(m : MemberRow) : Bool { m.agency == agency and m.account == who }) };
  func chiefOf(agency : AgencyId) : ?MemberRow { Array.find(memberRows, func(m : MemberRow) : Bool { m.agency == agency and m.role == #chief }) };
  func putMember(n : MemberRow) { memberRows := Array.map(memberRows, func(m : MemberRow) : MemberRow { if (m.agency == n.agency and m.account == n.account) n else m }) };
  func dropMember(agency : AgencyId, who : AccountId) { memberRows := Array.filter(memberRows, func(m : MemberRow) : Bool { not (m.agency == agency and m.account == who) }) };
  func countMembers(agency : AgencyId) : Nat { Array.filter(memberRows, func(m : MemberRow) : Bool { m.agency == agency }).size() };
  transient let CODE_TTL : Int = 86_400_000_000_000; transient let MAX_CODES : Nat = 2_000;
  // 32 signes sans 0, O, 1, I. 256 est un multiple de 32 : chaque octet du hasard donne un signe sans biais.
  transient let ALPHABET : [Char] = ['A','B','C','D','E','F','G','H','J','K','L','M','N','P','Q','R','S','T','U','V','W','X','Y','Z','2','3','4','5','6','7','8','9'];
  func sponsorOf(id : AccountId) : ?AgencyId { switch (Array.find(sponsors, func(x : Sponsor) : Bool { x.account == id })) { case (?x) ?x.agency; case null null } };
  // Un compte sans moyen de recuperation n'est admis dans une agence que s'il est parraine par CETTE agence.
  func admissible(acc : Account, a : AgencyId) : ?Error {
    if (acc.recovery.size() > 0) return null;
    switch (sponsorOf(acc.id)) { case (?x) { if (x == a) null else ?#forbidden }; case null ?#recoveryRequired } };
  func purgeCodes() { let now = Time.now(); codes := Array.filter(codes, func(c : CodeRow) : Bool { now < c.expiresAt }) };
  // Tire un code avec le hasard du reseau. Appel asynchrone : tout controle fait avant doit etre refait apres.
  func mint() : async* Text {
    let rnd = await (actor "aaaaa-aa" : actor { raw_rand : () -> async Blob }).raw_rand();
    let b = Blob.toArray(rnd); var t = ""; var i = 0;
    while (i < 8) { t #= Text.fromChar(ALPHABET[Nat8.toNat(b[i]) % 32]); i += 1 }; t };
  func store(kind : CodeKind, issuer : AccountId, code : Text) : Result<Issued> {
    purgeCodes(); if (codes.size() >= MAX_CODES) return #err(#limit);
    if (Array.any(codes, func(c : CodeRow) : Bool { c.code == code })) return #err(#conflict);
    let expiresAt = Time.now() + CODE_TTL; codes := Array.concat(codes, [{code; kind; issuer; expiresAt}]); #ok({code; expiresAt}) };
  // Table des reglages : cle, minimum, maximum, valeur de depart. Ajouter une ligne ici ajoute une option, sans toucher aux donnees.
  transient let SETTINGS : [(Text, Nat, Nat, Nat)] = [
    ("signup.phone", 0, 1, 1),                 // inscription par numero de telephone
    ("signup.free", 0, 1, 1),                  // inscription libre du grand public
    ("signup.dailyMax", 0, 20000, 500),        // R3 (S4) : comptes libres crees par jour, au plus
    ("phone.agencyConfirm", 0, 1, 1),          // confirmation du numero par une agence
    ("phone.autoVerify", 0, 1, 0),             // verification automatique (WhatsApp) : fermee tant que la passerelle n'existe pas
    ("public.agencyContact", 0, 1, 0),         // contact direct de l'agence visible des visiteurs
    ("public.prices", 0, 1, 1),                // prix visibles des visiteurs
    ("public.browse", 0, 1, 1),                // R4 (A10) : visite libre ; a 0, il faut un compte pour voir les agences
    ("messages.beforeBooking", 0, 1, 0),       // question a une agence avant reservation
    ("assistant.visitor", 0, 1, 1),            // assistant ouvert aux visiteurs
    ("assistant.visitorDaily", 0, 1000, 20),   // questions par visiteur et par jour
    ("lock.idleSeconds", 30, 86400, 300),      // inactivite avant verrouillage de l'application
    ("pin.minDigits", 6, 12, 6)];              // longueur minimale du code secret
  func settingDef(k : Text) : ?(Text, Nat, Nat, Nat) { Array.find(SETTINGS, func(d : (Text, Nat, Nat, Nat)) : Bool { d.0 == k }) };
  func setting(k : Text) : Nat { switch (Array.find(settingRows, func(x : Setting) : Bool { x.key == k })) { case (?x) x.value; case null { switch (settingDef(k)) { case (?d) d.3; case null 0 } } } };
  // Numero au format international : « + » puis 8 a 15 chiffres.
  func phoneOk(t : Text) : Bool {
    let cs = Text.toArray(t); if (cs.size() < 9 or cs.size() > 16 or cs[0] != '+') return false; var i = 1;
    while (i < cs.size()) { if (cs[i] < '0' or cs[i] > '9') return false; i += 1 }; true };
  func phoneOf(id : AccountId) : ?PhoneRow { Array.find(phones, func(x : PhoneRow) : Bool { x.account == id }) };
  func strong(l : PhoneLevel) : Bool { switch l { case (#declared) false; case _ true } };
  // Un numero confirme ou verifie n'appartient qu'a UN compte. Un numero seulement declare ne reserve rien.
  func owner(phone : Text) : ?PhoneRow { Array.find(phones, func(x : PhoneRow) : Bool { x.phone == phone and strong(x.level) }) };
  func setPhone(id : AccountId, phone : Text, level : PhoneLevel) {
    // Les declarations concurrentes du meme numero tombent quand il devient confirme ou verifie pour un compte.
    phones := Array.filter(phones, func(x : PhoneRow) : Bool { x.account != id and not (strong(level) and x.phone == phone) });
    phones := Array.concat(phones, [{account = id; phone; level; at = Time.now()}]); changeSeq += 1 };
  // Candidat v3.2 T1. Seule la direction en exercice peut engager une agence.
  func issuedByChief(a : AgencyId, issuer : AccountId) : Bool {
    let ?x = ag(a) else return false;
    let ?head = chiefOf(a) else return false;
    not x.closed and not x.chiefSuspended and head.active and head.account == issuer
  };
  // Une succession ou une suspension personnelle ferme les codes de cette agence.
  // Une révocation individuelle ne ferme que les rattachements de ce membre.
  func cancelAgencyCodes(a : AgencyId, target : ?AccountId) {
    codes := Array.filter(codes, func(c : CodeRow) : Bool {
      switch (c.kind) {
        case (#invite k) (k.agency != a or target != null);
        case (#relink k) (k.agency != a or (target != null and target != ?k.account));
        case (#device _) true
      }
    })
  };
  // Après un changement sensible, aucun code émis par l'ancienne identité ne subsiste.
  func cancelIssued(id : AccountId) {
    codes := Array.filter(codes, func(c : CodeRow) : Bool { c.issuer != id })
  };
  func holdsRole(who : AccountId) : Bool { Array.any(memberRows, func(m : MemberRow) : Bool { m.account == who }) or Array.any(nominations, func(n : NominationRow) : Bool { n.candidate == who and n.status == #open and Time.now() < n.expiresAt }) };
  func log(author : ?AccountId, action : Text, agency : ?AgencyId, ref : Nat) {
    if (events.size() >= MAX_EVENTS) { unlogged += 1; return };
    events := Array.concat(events, [{seq = nextEvent; at = Time.now(); action; author; agency; ref}]); nextEvent += 1 };
  func page<T>(xs : [T], offset : Nat, limit : Nat) : [T] {
    let n = xs.size(); if (offset >= n or limit == 0) return [];
    let l = Nat.min(Nat.min(limit, PAGE_MAX), n - offset : Nat); Array.tabulate<T>(l, func(i : Nat) : T { xs[offset + i] }) };
  transient let DAY_NS : Int = 86_400_000_000_000;
  // R3 (S1) — Compte une ecriture pour le COMPTE de cette cle : tous ses appareils et ses moyens de recuperation partagent le
  // meme plafond. Une cle sans compte ne prend AUCUNE ligne : des cles jetables ne peuvent plus remplir la table et bloquer les
  // autres. La table est bornee par le nombre de comptes ; elle est videe a chaque changement de jour. La plateforme n'est pas limitee.
  func spend(p : Principal) : Bool {
    if (p == admin) return true; let d = Time.now() / DAY_NS; if (d != usageDay) { usageDay := d; usage := []; usageAcc := [] };
    let id : Nat = switch (acct(p)) { case (?a) a.id; case null { switch (recOf(p)) { case (?a) a.id; case null return true } } };
    type U = {acc : Nat; n : Nat};
    switch (Array.find(usageAcc, func(u : U) : Bool { u.acc == id })) {
      case (?u) { if (u.n >= writeLimit) return false; usageAcc := Array.map(usageAcc, func(x : U) : U { if (x.acc == id) ({acc = x.acc; n = x.n + 1}) else x }); true };
      case null { usageAcc := Array.concat(usageAcc, [{acc = id; n = 1}]); true } } };
  // R3 (S4) — Plafond du jour pour les comptes crees par inscription LIBRE. Les comptes crees par une invitation n'y entrent pas.
  func signupRoom() : Bool { let d = Time.now() / DAY_NS; if (d != signupDay) { signupDay := d; signupsToday := 0 }; signupsToday < setting("signup.dailyMax") };
  // R3 (S3) — Suivi agrege des codes faux : un nombre par jour, jamais le code. Il ne bloque personne ; il rend une attaque visible.
  func noteBadCode() { let d = Time.now() / DAY_NS; if (d != badCodeDay) { badCodeDay := d; badCodes := 0 }; badCodes += 1 };
  // Entree commune des ecritures : appelant identifie, service ouvert, debit respecte.
  func enter(caller : Principal, count : Bool) : ?Error { if (anon(caller)) return ?#unauthenticated; if (restoring) return ?#unavailable; if (count and not spend(caller)) return ?#limit; null };
  func okText(t : Text, max : Nat) : Bool { t.size() >= 1 and t.size() <= max };

  func direction(a : AgencyRow) : Direction { switch (chiefOf(a.id)) { case null #none; case (?_) { if (a.chiefSuspended) #suspended else #acting } } };
  func expired(a : AgencyRow) : Bool { Time.now() >= a.validUntil };
  func stateOf(a : AgencyRow) : AgencyState {
    if (a.closed) return #closed; if (a.hold) return #suspended;
    if (not a.activated or direction(a) != #acting) return #pending;
    if (expired(a)) return #expired; #active };
  func reason(a : AgencyRow) : ?PendingReason {
    if (stateOf(a) != #pending) return null;
    if (not a.activated) return ?#neverActivated;
    switch (direction(a)) { case (#none) ?#noActingChief; case (#suspended) ?#chiefSuspended; case (#acting) null } };
  func view(a : AgencyRow) : AgencyRecord {
    {id = a.id; version = a.version; seq = a.seq; name = a.name; country = a.country; city = a.city; reference = a.reference; validUntil = a.validUntil; state = stateOf(a); pendingReason = reason(a);
     activated = a.activated; hold = a.hold; direction = direction(a); closed = a.closed; expired = expired(a); operational = stateOf(a) == #active; about = a.about; contact = a.contact; createdAt = a.createdAt;
     chief = switch (chiefOf(a.id)) { case (?m) ?m.account; case null null }} };

  // ---- Permissions par role. La direction a tout. Les six roles lisent les offres de leur agence (F1).
  func perms(r : Role) : [Permission] {
    switch r {
      case (#chief) [#manageTeam, #acceptPolicy, #editProfile, #sell, #decide, #readRequests, #manageTasks, #readProfile, #readLog, #safety, #safetyRead, #readOffers, #supportReply, #supportManage, #readFiles, #depositDoc, #verifyDoc, #deleteDoc, #exportFiles];
      case (#sales) [#sell, #decide, #readRequests, #readProfile, #safety, #safetyRead, #readOffers, #supportReply];
      case (#files) [#readRequests, #readProfile, #readOffers, #supportReply, #readFiles, #depositDoc, #verifyDoc];
      case (#accounting) [#readRequests, #readProfile, #readLog, #readOffers];
      case (#logistics) [#readRequests, #readProfile, #readOffers, #manageTasks];
      case (#readOnly) [#readProfile, #readOffers] } };
  func can(r : Role, p : Permission) : Bool { Array.any(perms(r), func(x : Permission) : Bool { x == p }) };
  func need(op : Operation) : Permission {
    switch op {
      case (#createDraft or #editOffer or #submitOffer or #resumeOffer or #publishOffer) #sell; case (#decideRequest) #decide;
      case (#suspendOffer or #cancelRequest) #safety; case (#safetyRead) #safetyRead; case (#readOffers) #readOffers; case (#readRequests) #readRequests;
      case (#supportReply) #supportReply; case (#supportManage) #supportManage; case (#readFiles) #readFiles; case (#depositDoc) #depositDoc;
      case (#verifyDoc) #verifyDoc; case (#deleteDoc) #deleteDoc; case (#exportFiles) #exportFiles; case (#manageTeam) #manageTeam; case (#manageTasks) #manageTasks } };
  func currentPolicyVersion() : Nat { policies.size() };
  func policyOk(a : AgencyRow) : Bool { switch (a.policyAccepted) { case (?p) { p.version == currentPolicyVersion() and p.version > 0 }; case null false } };
  // Decision unique, utilisee par decide() et par les controles internes. Ordre : cloture > appartenance > permission > suspension > etat > conditions.
  func judge(a : AgencyRow, who : ?AccountId, op : Operation) : ?Error {
    if (a.closed) return ?#notOperational;
    let ?w = who else return ?#forbidden; let ?m = member(a.id, w) else return ?#forbidden;
    if (not m.active) return ?#forbidden;
    if (m.role == #chief and a.chiefSuspended) return ?#forbidden;
    if (not can(m.role, need(op))) return ?#forbidden;
    // Une suspension ne doit pas élargir les permissions d'une agence déjà non opérationnelle.
    if (expired(a) or not a.activated or direction(a) != #acting) return ?#notOperational;
    if (a.hold) {
      // Suspension simple. D1 : retrait d'offre et annulation (direction et commercial). F2 : reponse aux pelerins. Rien d'autre.
      switch op { case (#suspendOffer or #cancelRequest or #safetyRead or #supportReply) return null; case _ return ?#suspended } };
    if (stateOf(a) != #active) return ?#notOperational;
    switch op { case (#submitOffer or #resumeOffer or #publishOffer) { if (not policyOk(a)) return ?#policyRequired }; case _ {} };
    null };
  // Direction en exercice de l'agence (pour les actes de direction).
  func asChief(caller : Principal, agency : AgencyId, count : Bool) : {#ok : (AgencyRow, Account); #err : Error} {
    switch (enter(caller, count)) { case (?e) return #err(e); case null {} };
    let ?me = acct(caller) else return #err(#forbidden); let ?a = ag(agency) else return #err(#forbidden);
    let ?c = chiefOf(agency) else return #err(#forbidden);
    if (c.account != me.id or not c.active or a.chiefSuspended) return #err(#forbidden); if (a.closed) return #err(#notOperational);
    #ok((a, me)) };
  func asAdmin(caller : Principal) : ?Error { if (anon(caller)) return ?#unauthenticated; if (caller != admin) return ?#forbidden; if (restoring) return ?#unavailable; null };
  func canSee(caller : Principal, agency : AgencyId) : Bool {
    if (restoring or anon(caller)) return false;
    if (caller == admin) return true;
    let ?a = ag(agency) else return false;
    let ?me = acct(caller) else return false;
    let ?m = member(agency, me.id) else return false;
    not a.closed and m.active and not (m.role == #chief and a.chiefSuspended)
  };
  func canManage(caller : Principal, agency : AgencyId) : Bool {
    if (restoring or anon(caller)) return false;
    if (caller == admin) return true;
    switch (asChief(caller, agency, false)) { case (#ok _) true; case _ false }
  };
  func effective(a : AgencyRow, m : MemberRow) : [Permission] {
    if (not m.active or a.closed or (m.role == #chief and a.chiefSuspended)) return [];
    if (stateOf(a) == #active) return perms(m.role);
    let simple = a.hold and a.activated and direction(a) == #acting and not expired(a);
    Array.filter(perms(m.role), func(p : Permission) : Bool {
      switch p {
        case (#readProfile or #acceptPolicy) true;
        case (#safety or #safetyRead or #supportReply) simple;
        case _ false
      }
    })
  };
  func keyChanged(id : AccountId) {
    changeSeq += 1;
    for (m in memberRows.vals()) { if (m.account == id) touch(m.agency) }
  };

  // ================= Comptes (B2, D8) =================
  public shared ({caller}) func register() : async Result<AccountId> {
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} };
    if (reserved(caller)) return #err(#forbidden);
    switch (acct(caller)) { case (?a) return #ok(a.id); case null {} };
    if (recOf(caller) != null) return #err(#alreadyLinked);
    if (setting("signup.free") == 0) return #err(#unavailable);
    if (accounts.size() >= MAX_ACCOUNTS or not signupRoom()) return #err(#limit);
    let id = nextAccount; nextAccount += 1; changeSeq += 1; signupsToday += 1; accounts := Array.concat(accounts, [{id; version = 1; keys = [caller]; recovery = []; createdAt = Time.now()}]);
    log(?id, "account.registered", null, id); #ok(id) };
  public shared ({caller}) func addKey(p : Principal) : async Result<Version> {
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} }; let ?me = acct(caller) else return #err(#forbidden);
    if (anon(p)) return #err(#invalid("key")); if (reserved(p)) return #err(#forbidden); if (linked(p)) return #err(#alreadyLinked); if (me.keys.size() >= MAX_KEYS) return #err(#limit);
    let n = {me with keys = Array.concat(me.keys, [p]); version = me.version + 1}; putAccount(n); keyChanged(me.id); log(?me.id, "account.keyAdded", null, me.id); #ok(n.version) };
  // R3 : retirer une de ses cles reduit l'exposition du compte ; l'acte reste possible quota atteint.
  public shared ({caller}) func removeKey(p : Principal) : async Result<Version> {
    switch (enter(caller, false)) { case (?e) return #err(e); case null {} }; let ?me = acct(caller) else return #err(#forbidden);
    if (not hasP(me.keys, p)) return #err(#notFound); if (me.keys.size() <= 1) return #err(#conflict);
    let n = {me with keys = Array.filter(me.keys, func(x : Principal) : Bool { x != p }); version = me.version + 1}; putAccount(n); keyChanged(me.id); cancelIssued(me.id); log(?me.id, "account.keyRemoved", null, me.id); #ok(n.version) };
  public shared ({caller}) func setRecovery(p : Principal) : async Result<Version> {
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} }; let ?me = acct(caller) else return #err(#forbidden);
    if (anon(p)) return #err(#invalid("recovery")); if (reserved(p)) return #err(#forbidden); if (linked(p)) return #err(#alreadyLinked); if (me.recovery.size() >= MAX_RECOVERY) return #err(#limit);
    let n = {me with recovery = Array.concat(me.recovery, [p]); version = me.version + 1}; putAccount(n); changeSeq += 1; cancelIssued(me.id); log(?me.id, "account.recoverySet", null, me.id);
    // v3.2 : avec son propre moyen de recuperation, le compte ne depend plus de l'agence qui l'a fait entrer.
    switch (sponsorOf(me.id)) { case (?ag_) { sponsors := Array.filter(sponsors, func(x : Sponsor) : Bool { x.account != me.id });
        codes := Array.filter(codes, func(c : CodeRow) : Bool { switch (c.kind) { case (#relink k) k.account != me.id; case _ true } }); log(?me.id, "account.independent", ?ag_, me.id) }; case null {} };
    #ok(n.version) };
  // D8 : le dernier moyen de recuperation ne peut pas etre retire tant que le compte porte un role ou une nomination.
  public shared ({caller}) func removeRecovery(p : Principal) : async Result<Version> {
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} }; let ?me = acct(caller) else return #err(#forbidden);
    if (not hasP(me.recovery, p)) return #err(#notFound); if (me.recovery.size() <= 1 and holdsRole(me.id)) return #err(#recoveryRequired);
    let n = {me with recovery = Array.filter(me.recovery, func(x : Principal) : Bool { x != p }); version = me.version + 1}; putAccount(n); changeSeq += 1; cancelIssued(me.id); log(?me.id, "account.recoveryRemoved", null, me.id); #ok(n.version) };
  // Recuperation : seul un moyen de recuperation enregistre PAR LE TITULAIRE peut la faire. Ni l'agence ni la plateforme.
  // Effet : toutes les anciennes cles de connexion sont retirees d'un coup ; le compte, ses roles et son numero sont conserves.
  public shared ({caller}) func recover(newKey : Principal) : async Result<AccountId> {
    // R3 : la recuperation reste possible quota atteint, sinon une cle volee pourrait l'empecher pour la journee.
    switch (enter(caller, false)) { case (?e) return #err(e); case null {} }; let ?a = recOf(caller) else return #err(#forbidden);
    if (anon(newKey)) return #err(#invalid("key")); if (reserved(caller) or reserved(newKey)) return #err(#forbidden); if (linked(newKey)) return #err(#alreadyLinked);
    putAccount({a with keys = [newKey]; version = a.version + 1}); keyChanged(a.id);
    cancelIssued(a.id); log(?a.id, "account.recovered", null, a.id); #ok(a.id) };
  public query ({caller}) func myAccount() : async Result<AccountView> { if (restoring) return #err(#unavailable);
    if (anon(caller)) return #err(#unauthenticated); let ?a = acct(caller) else return #err(#notFound);
    #ok({id = a.id; version = a.version; keys = a.keys; recovery = a.recovery; createdAt = a.createdAt; recoveryReady = a.recovery.size() > 0}) };

  // ================= Plateforme =================
  func validAgency(name : Text, country : Text, city : Text, reference : Text, validUntil : Time) : ?Error {
    if (not okText(name, 120)) return ?#invalid("name"); if (country.size() != 2) return ?#invalid("country"); if (not okText(city, 80)) return ?#invalid("city");
    if (not okText(reference, 80)) return ?#invalid("reference"); if (validUntil <= Time.now()) return ?#invalid("validUntil"); null };
  public shared ({caller}) func registerAgency(i : AgencyInput) : async Result<AgencyId> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} };
    if (not okText(i.key, 64)) return #err(#invalid("key"));
    switch (Array.find(agencies, func(a : AgencyRow) : Bool { a.key == i.key })) {
      case (?a) { if (a.name == i.name and a.country == i.country and a.city == i.city and a.validUntil == i.validUntil and a.reference == i.reference) return #ok(a.id) else return #err(#conflict) }; case null {} };
    switch (validAgency(i.name, i.country, i.city, i.reference, i.validUntil)) { case (?e) return #err(e); case null {} };
    if (agencies.size() >= MAX_AGENCIES) return #err(#limit);
    let id = nextAgency; nextAgency += 1; changeSeq += 1;
    agencies := Array.concat(agencies, [{id; version = 1; seq = 1; name = i.name; country = i.country; city = i.city; reference = i.reference; validUntil = i.validUntil; activated = false; hold = false; closed = false; chiefSuspended = false; about = ""; contact = ""; createdAt = Time.now(); key = i.key; policyAccepted = null}]);
    log(null, "agency.registered", ?id, id); #ok(id) };
  func adminEdit(caller : Principal, a : AgencyId, expected : Version, action : Text, f : AgencyRow -> {#ok : AgencyRow; #err : Error}) : Result<Version> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?x = ag(a) else return #err(#notFound); if (x.version != expected) return #err(#stale);
    switch (f(x)) { case (#err e) #err(e); case (#ok n) { let b = bump(n); putAgency(b); log(null, action, ?a, a); #ok(b.version) } } };
  public shared ({caller}) func updateRecord(a : AgencyId, expected : Version, u : RecordUpdate) : async Result<Version> {
    adminEdit(caller, a, expected, "agency.recordUpdated", func(x : AgencyRow) : {#ok : AgencyRow; #err : Error} {
      if (x.closed) return #err(#notOperational);
      switch (validAgency(u.name, x.country, u.city, u.reference, u.validUntil)) { case (?e) #err(e); case null #ok({x with name = u.name; city = u.city; reference = u.reference; validUntil = u.validUntil}) } }) };
  public shared ({caller}) func activate(a : AgencyId, expected : Version) : async Result<Version> {
    adminEdit(caller, a, expected, "agency.activated", func(x : AgencyRow) : {#ok : AgencyRow; #err : Error} { if (x.closed) #err(#notOperational) else if (x.activated) #err(#conflict) else #ok({x with activated = true}) }) };
  public shared ({caller}) func setHold(a : AgencyId, suspended : Bool, expected : Version) : async Result<Version> {
    adminEdit(caller, a, expected, if (suspended) "agency.holdSet" else "agency.holdLifted", func(x : AgencyRow) : {#ok : AgencyRow; #err : Error} { if (x.closed) #err(#notOperational) else if (x.hold == suspended) #err(#conflict) else #ok({x with hold = suspended}) }) };
  public shared ({caller}) func closeAgency(a : AgencyId, expected : Version) : async Result<Version> {
    let result = adminEdit(caller, a, expected, "agency.closed", func(x : AgencyRow) : {#ok : AgencyRow; #err : Error} { if (x.closed) #err(#conflict) else #ok({x with closed = true}) });
    switch result { case (#ok _) { cancelOpen(a, null); cancelAgencyCodes(a, null) }; case _ {} };
    result };
  public shared ({caller}) func suspendChief(a : AgencyId, expected : Version) : async Result<Version> {
    adminEdit(caller, a, expected, "agency.chiefSuspended", func(x : AgencyRow) : {#ok : AgencyRow; #err : Error} { if (x.closed) #err(#notOperational) else if (chiefOf(x.id) == null) #err(#notFound) else if (x.chiefSuspended) #err(#conflict) else { cancelAgencyCodes(a, null); #ok({x with chiefSuspended = true}) } }) };
  public shared ({caller}) func liftChiefSuspension(a : AgencyId, expected : Version) : async Result<Version> {
    adminEdit(caller, a, expected, "agency.chiefSuspensionLifted", func(x : AgencyRow) : {#ok : AgencyRow; #err : Error} { if (x.closed) #err(#notOperational) else if (not x.chiefSuspended) #err(#conflict) else #ok({x with chiefSuspended = false}) }) };
  // Nomination en deux temps. La bascule est ATOMIQUE dans ce registre : il n'existe aucun etat intermediaire a synchroniser (A2).
  func openNomination(a : AgencyId) : ?NominationRow { Array.find(nominations, func(n : NominationRow) : Bool { n.agency == a and n.status == #open and Time.now() < n.expiresAt }) };
  public shared ({caller}) func proposeChief(a : AgencyId, who : AccountId, key : Text) : async Result<NominationId> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} };
    if (not okText(key, 64)) return #err(#invalid("key")); let ?x = ag(a) else return #err(#notFound); if (x.closed) return #err(#notOperational);
    if (account(who) == null) return #err(#notFound);
    switch (Array.find(nominations, func(n : NominationRow) : Bool { n.key == key })) { case (?n) { if (n.agency == a and n.candidate == who) return #ok(n.id) else return #err(#conflict) }; case null {} };
    switch (member(a, who)) { case (?m) { if (not m.active) return #err(#conflict) }; case null {} };
    if (openNomination(a) != null) return #err(#conflict);
    switch (chiefOf(a)) { case (?c) { if (c.account == who) return #err(#conflict) }; case null {} };
    let id = nextNomination; nextNomination += 1; nominations := Array.concat(nominations, [{id; agency = a; candidate = who; expiresAt = Time.now() + NOMINATION_TTL; key; status = #open}]);
    changeSeq += 1; log(null, "chief.proposed", ?a, id); #ok(id) };
  func setNomination(id : NominationId, s : {#open; #accepted; #declined; #cancelled}) { nominations := Array.map(nominations, func(n : NominationRow) : NominationRow { if (n.id == id) ({n with status = s}) else n }) };
  func cancelOpen(a : AgencyId, target : ?AccountId) {
    switch (openNomination(a)) {
      case (?n) {
        if (target == null or target == ?n.candidate) {
          setNomination(n.id, #cancelled);
          log(null, "chief.nominationCancelled", ?a, n.id)
        }
      };
      case null {}
    }
  };
  public shared ({caller}) func cancelNomination(n : NominationId) : async Result<Bool> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?x = Array.find(nominations, func(y : NominationRow) : Bool { y.id == n }) else return #err(#notFound);
    if (x.status != #open) return #ok(false); setNomination(n, #cancelled); changeSeq += 1; log(null, "chief.nominationCancelled", ?x.agency, n); #ok(true) };
  public shared ({caller}) func acceptChief(n : NominationId) : async Result<Bool> {
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} }; let ?me = acct(caller) else return #err(#forbidden);
    let ?x = Array.find(nominations, func(y : NominationRow) : Bool { y.id == n }) else return #err(#notFound);
    if (x.candidate != me.id) return #err(#forbidden);
    if (x.status == #accepted) return #ok(false);                       // rejeu apres reponse perdue : aucun second effet
    if (x.status != #open) return #err(#conflict); if (Time.now() >= x.expiresAt) return #err(#expired);
    let ?a = ag(x.agency) else return #err(#notFound); if (a.closed) return #err(#notOperational);
    if (me.recovery.size() == 0) return #err(#recoveryRequired);          // D8
    switch (member(a.id, me.id)) { case (?m) { if (not m.active) return #err(#conflict) }; case null {} };
    // D2 : l'ancienne direction perd TOUT acces a cette agence. Sa ligne est supprimee, pas desactivee.
    cancelAgencyCodes(a.id, null);
    switch (chiefOf(a.id)) { case (?old) dropMember(a.id, old.account); case null {} };
    switch (member(a.id, me.id)) { case (?m) putMember({m with role = #chief; active = true; version = m.version + 1; since = Time.now()});
      case null { memberRows := Array.concat(memberRows, [{agency = a.id; account = me.id; role = #chief; active = true; version = 1; since = Time.now()}]) } };
    // D3 : la nouvelle direction doit reaccepter les conditions. La suspension de l'ancienne direction ne se transmet pas.
    putAgency(bump({a with policyAccepted = null; chiefSuspended = false})); setNomination(n, #accepted);
    log(?me.id, "chief.accepted", ?a.id, n); #ok(true) };
  public shared ({caller}) func declineChief(n : NominationId) : async Result<Bool> {
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} }; let ?me = acct(caller) else return #err(#forbidden);
    let ?x = Array.find(nominations, func(y : NominationRow) : Bool { y.id == n }) else return #err(#notFound);
    if (x.candidate != me.id) return #err(#forbidden); if (x.status != #open) return #ok(false);
    setNomination(n, #declined); changeSeq += 1; log(?me.id, "chief.declined", ?x.agency, n); #ok(true) };
  public shared ({caller}) func publishPolicy(policyLabel : Text, documentHash : Text) : async Result<Nat> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} };
    if (not okText(policyLabel, 120)) return #err(#invalid("policyLabel")); if (not okText(documentHash, 128)) return #err(#invalid("documentHash"));
    switch (Array.find(policies, func(p : PolicyVersion) : Bool { p.documentHash == documentHash })) { case (?p) return #ok(p.version); case null {} };
    if (policies.size() >= MAX_POLICIES) return #err(#limit);
    let v = policies.size() + 1; policies := Array.concat(policies, [{version = v; policyLabel; documentHash; at = Time.now()}]);
    // Une nouvelle version change la decision de publication de TOUTES les agences : leur numero d'etat avance.
    agencies := Array.map(agencies, func(a : AgencyRow) : AgencyRow { {a with seq = a.seq + 1} }); changeSeq += 1;
    log(null, "policy.published", null, v); #ok(v) };
  public shared ({caller}) func setService(p : Principal, enabled : Bool) : async Result<Bool> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} };
    if (enabled and (anon(p) or p == admin or pendingAdmin == ?p or hasP(verifiers, p) or linked(p) or p == Principal.fromText("aaaaa-aa"))) return #err(#forbidden);
    let others = Array.filter(services, func(x : Principal) : Bool { x != p });
    if (enabled) { if (others.size() >= MAX_SERVICES) return #err(#limit); services := Array.concat(others, [p]) } else services := others;
    changeSeq += 1; log(null, if (enabled) "service.enabled" else "service.disabled", null, 0); #ok(enabled) };
  public shared ({caller}) func setDecisionTtl(ns : Int) : async Result<Int> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} };
    if (ns < 0 or ns > DECISION_TTL_MAX) return #err(#invalid("ttl")); decisionTtl := ns; changeSeq += 1; log(null, "setting.decisionTtl", null, 0); #ok(ns) };
  public shared ({caller}) func setWriteLimit(n : Nat) : async Result<Nat> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} };
    if (n == 0 or n > 100_000) return #err(#invalid("limit")); writeLimit := n; changeSeq += 1; log(null, "setting.writeLimit", null, n); #ok(n) };
  public shared ({caller}) func proposeAdmin(p : Principal) : async Result<Bool> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} }; if (anon(p) or p == admin) return #err(#invalid("admin")); if (linked(p) or hasP(services, p) or hasP(verifiers, p) or p == Principal.fromText("aaaaa-aa")) return #err(#forbidden); pendingAdmin := ?p; changeSeq += 1; log(null, "admin.proposed", null, 0); #ok(true) };
  public shared ({caller}) func acceptAdmin() : async Result<Bool> {
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} };
    switch pendingAdmin { case (?p) { if (p != caller) return #err(#forbidden); if (linked(caller) or hasP(services, caller) or hasP(verifiers, caller)) return #err(#forbidden); admin := caller; pendingAdmin := null; changeSeq += 1; log(null, "admin.accepted", null, 0); #ok(true) }; case null #err(#notFound) } };
  public shared ({caller}) func cancelAdminProposal() : async Result<Bool> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} }; let had = pendingAdmin != null; pendingAdmin := null; if (had) changeSeq += 1; #ok(had) };

  // ================= Direction =================
  public shared ({caller}) func setMember(a : AgencyId, who : AccountId, r : Role, expected : Version) : async Result<Version> {
    let (x, me) = switch (asChief(caller, a, true)) { case (#err e) return #err(e); case (#ok v) v };
    if (stateOf(x) != #active) return #err(if (x.hold) #suspended else #notOperational);
    if (r == #chief) return #err(#invalid("role")); if (who == me.id) return #err(#invalid("member"));
    let ?target = account(who) else return #err(#notFound); switch (admissible(target, a)) { case (?e) return #err(e); case null {} };   // D8, precisee par A4
    switch (member(a, who)) {
      case (?m) { if (m.version != expected) return #err(#stale); let n = {m with role = r; version = m.version + 1}; putMember(n); touch(a); log(?me.id, "member.set", ?a, who); #ok(n.version) };
      case null { if (expected != 0) return #err(#stale); if (countMembers(a) >= MAX_MEMBERS) return #err(#limit);
        memberRows := Array.concat(memberRows, [{agency = a; account = who; role = r; active = true; version = 1; since = Time.now()}]); touch(a); log(?me.id, "member.set", ?a, who); #ok(1) } } };
  func switchMember(caller : Principal, a : AgencyId, who : AccountId, expected : Version, to : Bool, action : Text, needActive : Bool) : Result<Version> {
    // v3.1 R1 : les deux retraits sont exempts du quota. Le rétablissement le consomme.
    let (x, me) = switch (asChief(caller, a, to)) { case (#err e) return #err(e); case (#ok v) v };
    if (needActive and stateOf(x) != #active) return #err(if (x.hold) #suspended else #notOperational);
    let ?m = member(a, who) else return #err(#notFound); if (m.role == #chief) return #err(#invalid("member")); if (m.version != expected) return #err(#stale);
    if (m.active == to) return #err(#conflict);
    if (to) {
      let ?target = account(who) else return #err(#notFound);
      switch (admissible(target, a)) { case (?e) return #err(e); case null {} }
    } else { cancelOpen(a, ?who); cancelAgencyCodes(a, ?who) };
    let n = {m with active = to; version = m.version + 1}; putMember(n); touch(a); log(?me.id, action, ?a, who); #ok(n.version) };
  public shared ({caller}) func revokeMember(a : AgencyId, who : AccountId, expected : Version) : async Result<Version> { switchMember(caller, a, who, expected, false, "member.revoked", true) };
  // Acte restrictif : ne peut QUE retirer ; reste possible quand la societe est suspendue ou non operationnelle.
  public shared ({caller}) func restrictMember(a : AgencyId, who : AccountId, expected : Version) : async Result<Version> { switchMember(caller, a, who, expected, false, "member.restricted", false) };
  // Le retablissement exige une agence active ; il n'est jamais automatique.
  public shared ({caller}) func restoreMember(a : AgencyId, who : AccountId, expected : Version) : async Result<Version> { switchMember(caller, a, who, expected, true, "member.restored", true) };
  public shared ({caller}) func updateProfile(a : AgencyId, expected : Version, about : Text, contact : Text) : async Result<Version> {
    let (x, me) = switch (asChief(caller, a, true)) { case (#err e) return #err(e); case (#ok v) v };
    if (stateOf(x) != #active) return #err(if (x.hold) #suspended else #notOperational); if (x.version != expected) return #err(#stale);
    if (about.size() > 1000) return #err(#invalid("about")); if (contact.size() > 200) return #err(#invalid("contact"));
    changeSeq += 1; let n = {x with about; contact; version = x.version + 1}; putAgency(n); log(?me.id, "agency.profileUpdated", ?a, a); #ok(n.version) };
  public shared ({caller}) func acceptPolicy(a : AgencyId, version : Nat) : async Result<Bool> {
    let (x, me) = switch (asChief(caller, a, true)) { case (#err e) return #err(e); case (#ok v) v };
    if (version == 0 or version != currentPolicyVersion()) return #err(#stale);
    switch (x.policyAccepted) { case (?p) { if (p.version == version) return #ok(false) }; case null {} };
    putAgency(bump({x with policyAccepted = ?{version; at = Time.now()}})); log(?me.id, "policy.accepted", ?a, version); #ok(true) };

  // ================= Lectures =================
  public query func info() : async {service : Text; contract : Nat; schema : Nat} { {service = "entreprise"; contract = CONTRACT; schema = SCHEMA} };
  public query ({caller}) func myAdmin() : async Bool { caller == admin };
  // R3 (S5, S3, S4) — Surveillance, plateforme seule : journal, codes faux et inscriptions libres du jour. Aucune donnee personnelle.
  public query ({caller}) func journalStatus() : async Result<{events : Nat; eventsMax : Nat; unlogged : Nat; badCodesToday : Nat; signupsToday : Nat; signupDailyMax : Nat; quotaLines : Nat}> {
    if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden); let d = Time.now() / DAY_NS;
    #ok({events = events.size(); eventsMax = MAX_EVENTS; unlogged; badCodesToday = if (d == badCodeDay) badCodes else 0; signupsToday = if (d == signupDay) signupsToday else 0; signupDailyMax = setting("signup.dailyMax"); quotaLines = if (d == usageDay) usageAcc.size() else 0}) };
  // R3 (S2) — Filtre a l'entree : un argument demesure est refuse AVANT execution, sauf pour la plateforme (pages de reprise).
  transient let MAX_ARG_BYTES : Nat = 16_384;
  system func inspect({caller : Principal; arg : Blob}) : Bool { caller == admin or arg.size() <= MAX_ARG_BYTES };
  // Repere de fraicheur : un appareil redemande ses donnees seulement si ce nombre a change (A3).
  public query func changes() : async Nat { changeSeq };
  public query ({caller}) func myMemberships() : async [Membership] { if (restoring) return [];
    let ?me = acct(caller) else return [];
    Array.filterMap<MemberRow, Membership>(memberRows, func(m : MemberRow) : ?Membership {
      if (m.account != me.id) return null; let ?a = ag(m.agency) else return null;
      ?{agency = a.id; name = a.name; role = m.role; active = m.active; agencyState = stateOf(a); agencySeq = a.seq; permissions = effective(a, m)} }) };
  public query ({caller}) func myNominations() : async [Nomination] { if (restoring) return [];
    let ?me = acct(caller) else return [];
    Array.filterMap<NominationRow, Nomination>(nominations, func(n : NominationRow) : ?Nomination { if (n.candidate == me.id and n.status == #open and Time.now() < n.expiresAt) ?{id = n.id; agency = n.agency; candidate = n.candidate; expiresAt = n.expiresAt} else null }) };
  public query ({caller}) func agency(a : AgencyId) : async Result<AgencyRecord> { if (restoring) return #err(#unavailable);
    if (anon(caller)) return #err(#unauthenticated); if (not canSee(caller, a)) return #err(#forbidden); let ?x = ag(a) else return #err(#notFound); #ok(view(x)) };
  public query ({caller}) func registry(q : RegistryQuery) : async Result<Page<AgencyRecord>> { if (restoring) return #err(#unavailable);
    if (anon(caller)) return #err(#unauthenticated); if (caller != admin) return #err(#forbidden);
    let needle = switch (q.text) { case (?t) ?Text.toLower(t); case null null };
    let all = Array.filter(Array.map(agencies, view), func(r : AgencyRecord) : Bool {
      (switch (q.state) { case (?s) r.state == s; case null true }) and (switch (q.country) { case (?c) r.country == c; case null true })
      and (switch needle { case (?t) { Text.contains(Text.toLower(r.name), #text t) or Text.contains(Text.toLower(r.city), #text t) or Text.contains(Text.toLower(r.reference), #text t) }; case null true }) });
    let sorted = Array.sort(all, func(x : AgencyRecord, y : AgencyRecord) : {#less; #equal; #greater} {
      let o = switch (q.sort) { case (#id) Nat.compare(x.id, y.id); case (#name) { switch (Text.compare(Text.toLower(x.name), Text.toLower(y.name))) { case (#equal) Nat.compare(x.id, y.id); case z z } };
        case (#validUntil) { if (x.validUntil < y.validUntil) #less else if (x.validUntil > y.validUntil) #greater else Nat.compare(x.id, y.id) } };
      if (q.descending) { switch o { case (#less) #greater; case (#greater) #less; case (#equal) #equal } } else o });
    #ok({total = sorted.size(); items = page(sorted, q.offset, q.limit); changeSeq}) };
  public query ({caller}) func members(a : AgencyId, q : MembersQuery) : async Result<Page<Member>> { if (restoring) return #err(#unavailable);
    if (anon(caller)) return #err(#unauthenticated); if (not canManage(caller, a)) return #err(#forbidden);
    let all = Array.filterMap<MemberRow, Member>(memberRows, func(m : MemberRow) : ?Member {
      if (m.agency != a) return null; if (q.activeOnly and not m.active) return null; switch (q.role) { case (?r) { if (m.role != r) return null }; case null {} };
      ?{account = m.account; role = m.role; active = m.active; version = m.version; since = m.since} });
    #ok({total = all.size(); items = page(all, q.offset, q.limit); changeSeq}) };
  public query ({caller}) func pendingNomination(a : AgencyId) : async Result<?Nomination> { if (restoring) return #err(#unavailable);
    if (anon(caller)) return #err(#unauthenticated); if (not canManage(caller, a)) return #err(#forbidden);
    #ok(switch (openNomination(a)) { case (?n) ?{id = n.id; agency = n.agency; candidate = n.candidate; expiresAt = n.expiresAt}; case null null }) };
  public query func currentPolicy() : async ?PolicyVersion { if (restoring) return null; if (policies.size() == 0) null else ?policies[policies.size() - 1 : Nat] };
  public query func policy(version : Nat) : async ?PolicyVersion { if (restoring) return null; if (version == 0 or version > policies.size()) null else ?policies[version - 1 : Nat] };
  public query ({caller}) func policyStatus(a : AgencyId) : async Result<PolicyStatus> { if (restoring) return #err(#unavailable);
    if (anon(caller)) return #err(#unauthenticated); if (not canSee(caller, a)) return #err(#forbidden); let ?x = ag(a) else return #err(#notFound);
    #ok({current = currentPolicyVersion(); accepted = x.policyAccepted}) };
  public query ({caller}) func agencyLog(a : AgencyId, offset : Nat, limit : Nat) : async Result<Page<Event>> { if (restoring) return #err(#unavailable);
    if (anon(caller)) return #err(#unauthenticated);
    let allowed = caller == admin or (switch (acct(caller), ag(a)) { case (?me, ?agency) { switch (member(a, me.id)) { case (?m) { stateOf(agency) == #active and m.active and can(m.role, #readLog) }; case null false } }; case _ false });
    if (not allowed) return #err(#forbidden);
    let all = Array.filter(events, func(e : Event) : Bool { e.agency == ?a }); #ok({total = all.size(); items = page(all, offset, limit); changeSeq}) };
  public query ({caller}) func platformLog(offset : Nat, limit : Nat) : async Result<Page<Event>> { if (restoring) return #err(#unavailable);
    if (anon(caller)) return #err(#unauthenticated); if (caller != admin) return #err(#forbidden); #ok({total = events.size(); items = page(events, offset, limit); changeSeq}) };

  // ================= v3.1 — Aide par regles pour l'assistant (D2) : des CODES, jamais de phrases (B9) =================
  public type AgencyHint = {#notActivated; #noChief; #chiefSuspended; #onHold; #closed; #expired; #expiresSoon; #policyNotAccepted; #nominationPending; #noTeam; #inactiveMembers};
  public type AccountHint = {#noAccount; #noRecovery; #singleKey; #nominationWaiting; #noMembership};
  transient let SOON : Int = 30 * 86_400_000_000_000;
  // Memes droits de lecture que la fiche de l'agence. Les codes qui decrivent l'equipe ou une nomination ne sont rendus qu'a la direction en exercice et a la plateforme.
  public query ({caller}) func agencyHints(a : AgencyId) : async Result<[AgencyHint]> {
    if (restoring) return #err(#unavailable); if (anon(caller)) return #err(#unauthenticated);
    let ?x = ag(a) else return #err(if (caller == admin) #notFound else #forbidden);
    if (x.closed and caller == admin) return #ok([#closed]);
    if (not canSee(caller, a)) return #err(#forbidden);
    var h : [AgencyHint] = []; func add(c : AgencyHint) { h := Array.concat(h, [c]) };
    if (not x.activated) add(#notActivated);
    switch (direction(x)) { case (#none) add(#noChief); case (#suspended) add(#chiefSuspended); case (#acting) {} };
    if (x.hold) add(#onHold);
    if (expired(x)) add(#expired) else if (x.validUntil - Time.now() < SOON) add(#expiresSoon);
    if (not policyOk(x)) add(#policyNotAccepted);
    if (canManage(caller, a)) {
      if (openNomination(a) != null) add(#nominationPending);
      let team = Array.filter(memberRows, func(m : MemberRow) : Bool { m.agency == a and m.role != #chief });
      if (team.size() == 0) add(#noTeam) else if (Array.any(team, func(m : MemberRow) : Bool { not m.active })) add(#inactiveMembers) };
    #ok(h) };
  public query ({caller}) func myHints() : async [AccountHint] {
    if (restoring) return []; let ?me = acct(caller) else return [#noAccount];
    var h : [AccountHint] = []; func add(c : AccountHint) { h := Array.concat(h, [c]) };
    if (me.recovery.size() == 0) add(#noRecovery); if (me.keys.size() == 1) add(#singleKey);
    if (Array.any(nominations, func(n : NominationRow) : Bool { n.candidate == me.id and n.status == #open and Time.now() < n.expiresAt })) add(#nominationWaiting);
    if (not Array.any(memberRows, func(m : MemberRow) : Bool { m.account == me.id })) add(#noMembership);
    h };

  // ================= Interrogation directe (A2) =================
  // Reservee aux services enregistres et a la plateforme. La reponse porte le numero d'etat et une limite de validite courte (A1).
  public query ({caller}) func decide(a : AgencyId, who : Principal, op : Operation) : async Result<Decision> {
    if (anon(caller)) return #err(#unauthenticated); if (caller != admin and not hasP(services, caller)) return #err(#forbidden);
    if (restoring) return #err(#unavailable); let ?x = ag(a) else return #err(#notFound);
    let w = switch (acct(who)) { case (?acc) ?acc.id; case null null }; let now = Time.now(); let e = judge(x, w, op);
    let until = now + decisionTtl;
    #ok({allowed = e == null; stateSeq = x.seq; decidedAt = now; validUntil = if (e == null and x.validUntil < until) x.validUntil else until; blockedBy = e}) };

  // ================= R4 — Lectures pour les services enregistres (tranche 2, service Commerce) =================
  // Memes regles d'acces que decide : services enregistres et plateforme seulement. Aucune donnee personnelle au-dela du numero de compte.
  func asService(caller : Principal) : ?Error {
    if (anon(caller)) return ?#unauthenticated; if (caller != admin and not hasP(services, caller)) return ?#forbidden; if (restoring) return ?#unavailable; null };
  // Compte auquel appartient une cle d'appareil, ou aucun. Une cle de recuperation n'est pas une cle d'appareil.
  public query ({caller}) func accountOf(who : Principal) : async Result<?AccountId> {
    switch (asService(caller)) { case (?e) return #err(e); case null {} };
    #ok(switch (acct(who)) { case (?a) ?a.id; case null null }) };
  // La cle donnee est-elle celle de l'administrateur de la plateforme ? Un administrateur propose mais non accepte ne l'est pas.
  public query ({caller}) func isAdmin(who : Principal) : async Result<Bool> {
    switch (asService(caller)) { case (?e) return #err(e); case null {} }; #ok(not anon(who) and who == admin) };
  // Ces numeros de compte existent-ils ? Une reponse par numero, dans l'ordre. Sert a refuser l'agrement d'un compte qui n'existe pas
  // encore (une future personne en heriterait). Rien d'autre n'est revele : ni cle, ni numero de telephone, ni agence.
  public query ({caller}) func accountsExist(ids : [AccountId]) : async Result<[Bool]> {
    switch (asService(caller)) { case (?e) return #err(e); case null {} }; if (ids.size() > 200) return #err(#limit);
    #ok(Array.map<AccountId, Bool>(ids, func(i : AccountId) : Bool { account(i) != null })) };
  // Nom et etat de plusieurs agences, avec le numero de sequence du registre : pour tenir a jour un catalogue sans ecriture du vendeur.
  public type AgencyBrief = {id : AgencyId; name : Text; state : AgencyState; seq : Nat};
  public query ({caller}) func agenciesBrief(ids : [AgencyId]) : async Result<{changeSeq : Nat; at : Time; items : [AgencyBrief]}> {
    switch (asService(caller)) { case (?e) return #err(e); case null {} }; if (ids.size() > 200) return #err(#limit);
    #ok({changeSeq; at = Time.now(); items = Array.filterMap<AgencyId, AgencyBrief>(ids, func(i : AgencyId) : ?AgencyBrief {
      switch (ag(i)) { case (?x) ?{id = x.id; name = x.name; state = stateOf(x); seq = x.seq}; case null null } })}) };

  // ================= v3.2 — Acces par code (annexe A4) =================
  // Invitation : la direction fait entrer un membre du personnel. Le code porte l'agence et le role.
  public shared ({caller}) func inviteMember(a : AgencyId, r : Role) : async Result<Issued> {
    let check = func() : {#ok : (AccountId, Version, Version); #err : Error} {
      let (x, me) = switch (asChief(caller, a, false)) { case (#err e) return #err(e); case (#ok v) v };
      if (stateOf(x) != #active) return #err(if (x.hold) #suspended else #notOperational);
      if (r == #chief) return #err(#invalid("role")); if (countMembers(a) >= MAX_MEMBERS) return #err(#limit); #ok((me.id, me.version, x.version)) };
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} };
    let before = switch (check()) { case (#err e) return #err(e); case (#ok v) v };
    let code = await* mint();
    let after = switch (check()) { case (#err e) return #err(e); case (#ok v) v };
    if (before != after) return #err(#stale);
    let me = after.0;
    let res = store(#invite({agency = a; role = r}), me, code); switch res { case (#ok _) log(?me, "code.invite", ?a, 0); case _ {} }; res };
  // Rattachement : seule l'agence qui a fait entrer le compte peut lui donner un nouveau telephone. Possible sous suspension, jamais apres cloture.
  public shared ({caller}) func issueRelink(a : AgencyId, who : AccountId) : async Result<Issued> {
    let check = func() : {#ok : (AccountId, Version, Version, Version); #err : Error} {
      let (x, me) = switch (asChief(caller, a, false)) { case (#err e) return #err(e); case (#ok v) v };
      if (sponsorOf(who) != ?a) return #err(#forbidden);
      switch (member(a, who)) { case (?m) { if (not m.active) return #err(#conflict) }; case null return #err(#notFound) };
      let ?target = account(who) else return #err(#notFound); #ok((me.id, me.version, x.version, target.version)) };
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} };
    let before = switch (check()) { case (#err e) return #err(e); case (#ok v) v };
    let code = await* mint();
    let after = switch (check()) { case (#err e) return #err(e); case (#ok v) v };
    if (before != after) return #err(#stale);
    let me = after.0;
    codes := Array.filter(codes, func(c : CodeRow) : Bool { switch (c.kind) { case (#relink k) k.account != who; case _ true } });   // un seul code de rattachement a la fois par compte
    let res = store(#relink({agency = a; account = who}), me, code); switch res { case (#ok _) log(?me, "code.relink", ?a, who); case _ {} }; res };
  // Second telephone : le titulaire genere lui-meme le code sur un appareil deja reconnu.
  public shared ({caller}) func issueDeviceCode() : async Result<Issued> {
    let check = func() : {#ok : (AccountId, Version); #err : Error} { switch (enter(caller, false)) { case (?e) return #err(e); case null {} }; let ?me = acct(caller) else return #err(#forbidden); if (me.keys.size() >= MAX_KEYS) return #err(#limit); #ok((me.id, me.version)) };
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} };
    let before = switch (check()) { case (#err e) return #err(e); case (#ok v) v };
    let code = await* mint();
    let after = switch (check()) { case (#err e) return #err(e); case (#ok v) v };
    if (before != after) return #err(#stale);
    let me = after.0;
    codes := Array.filter(codes, func(c : CodeRow) : Bool { switch (c.kind) { case (#device k) k.account != me; case _ true } });
    let res = store(#device({account = me}), me, code); switch res { case (#ok _) log(?me, "code.device", null, me); case _ {} }; res };
  // Utilisation d'un code : usage unique. Un code inconnu, expire ou deja utilise rend la meme reponse.
  public shared ({caller}) func redeem(code : Text) : async Result<AccountId> {
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} };
    if (reserved(caller) or recOf(caller) != null) return #err(#forbidden);
    purgeCodes(); let ?c = Array.find(codes, func(x : CodeRow) : Bool { x.code == code }) else { noteBadCode(); return #err(#notFound) };
    let burn = func() { codes := Array.filter(codes, func(x : CodeRow) : Bool { x.code != code }) };
    switch (c.kind) {
      case (#invite k) {
        if (not issuedByChief(k.agency, c.issuer) or k.role == #chief) { burn(); return #err(#notFound) };
        let ?x = ag(k.agency) else return #err(#notFound); if (stateOf(x) != #active) return #err(if (x.hold) #suspended else #notOperational);
        if (countMembers(k.agency) >= MAX_MEMBERS) return #err(#limit);
        // L'appelant a deja un compte (inscription libre) ou en recoit un maintenant.
        let acc : Account = switch (acct(caller)) { case (?a_) a_; case null {
            if (accounts.size() >= MAX_ACCOUNTS) return #err(#limit);
            let id = nextAccount; nextAccount += 1; let n = {id; version = 1; keys = [caller]; recovery = []; createdAt = Time.now()};
            accounts := Array.concat(accounts, [n]); log(?id, "account.registered", null, id); n } };
        if (member(k.agency, acc.id) != null) return #err(#conflict);
        if (acc.recovery.size() == 0) { switch (sponsorOf(acc.id)) {
            case (?other) { if (other != k.agency) return #err(#forbidden) };
            case null { sponsors := Array.concat(sponsors, [{account = acc.id; agency = k.agency}]) } } };
        memberRows := Array.concat(memberRows, [{agency = k.agency; account = acc.id; role = k.role; active = true; version = 1; since = Time.now()}]);
        burn(); touch(k.agency); log(?acc.id, "code.inviteUsed", ?k.agency, acc.id); #ok(acc.id) };
      case (#relink k) {
        if (not issuedByChief(k.agency, c.issuer) or sponsorOf(k.account) != ?k.agency) { burn(); return #err(#notFound) };
        let ?m = member(k.agency, k.account) else { burn(); return #err(#notFound) };
        if (not m.active or m.role == #chief) { burn(); return #err(#notFound) };
        if (linked(caller)) return #err(#alreadyLinked);
        let ?acc = account(k.account) else return #err(#notFound);
        if (acc.recovery.size() > 0) { burn(); return #err(#notFound) };
        // Le nouveau telephone remplace TOUS les anciens : ils sont coupes dans le meme acte.
        putAccount({acc with keys = [caller]; version = acc.version + 1}); burn(); cancelIssued(acc.id); keyChanged(acc.id); log(?acc.id, "code.relinkUsed", ?k.agency, acc.id); #ok(acc.id) };
      case (#device k) {
        if (linked(caller)) return #err(#alreadyLinked);
        let ?acc = account(k.account) else return #err(#notFound); if (acc.keys.size() >= MAX_KEYS) return #err(#limit);
        putAccount({acc with keys = Array.concat(acc.keys, [caller]); version = acc.version + 1}); burn(); keyChanged(acc.id); log(?acc.id, "code.deviceUsed", null, acc.id); #ok(acc.id) } } };
  // Situation du compte de l'appelant : aucun, libre, parraine par une agence, ou independant (moyen de recuperation personnel).
  public query ({caller}) func myAccess() : async Access {
    if (restoring) return #none; let ?me = acct(caller) else return #none;
    if (me.recovery.size() > 0) return #independent; switch (sponsorOf(me.id)) { case (?a) #sponsored a; case null #open } };
  // Comptes que cette agence peut rattacher. Direction en exercice et plateforme.
  public query ({caller}) func sponsored(a : AgencyId) : async Result<[AccountId]> {
    if (restoring) return #err(#unavailable); if (anon(caller)) return #err(#unauthenticated); if (not canManage(caller, a)) return #err(#forbidden);
    #ok(Array.map<Sponsor, AccountId>(Array.filter(sponsors, func(x : Sponsor) : Bool { x.agency == a }), func(x : Sponsor) : AccountId { x.account })) };

  // ================= v3.3 — Reglages du proprietaire (A6) =================
  // Lecture publique : les ecrans et l'assistant s'y conforment. Aucun secret n'y figure.
  public query func settings() : async [SettingInfo] {
    Array.map<(Text, Nat, Nat, Nat), SettingInfo>(SETTINGS, func(d : (Text, Nat, Nat, Nat)) : SettingInfo { {key = d.0; value = setting(d.0); min = d.1; max = d.2; default = d.3} }) };
  public shared ({caller}) func setSetting(key : Text, value : Nat) : async Result<Nat> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} };
    let ?d = settingDef(key) else return #err(#notFound); if (value < d.1 or value > d.2) return #err(#invalid("value"));
    settingRows := Array.concat(Array.filter(settingRows, func(x : Setting) : Bool { x.key != key }), [{key; value}]); changeSeq += 1;
    log(null, "setting." # key, null, value); #ok(value) };

  // ================= v3.3 — Numero de telephone (A5) =================
  // Inscription simple : le compte est cree s'il n'existe pas, et le numero est declare. Niveau « non confirme ».
  public shared ({caller}) func declarePhone(phone : Text) : async Result<AccountId> {
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} };
    if (setting("signup.phone") == 0) return #err(#unavailable); if (not phoneOk(phone)) return #err(#invalid("phone"));
    if (reserved(caller) or recOf(caller) != null) return #err(#forbidden);
    // Aucun nouvel identifiant ni evenement en cas de conflit sur le numero.
    let existing = acct(caller);
    switch (owner(phone)) {
      case (?o) { switch existing { case (?x) { if (o.account != x.id) return #err(#conflict) }; case null return #err(#conflict) } };
      case null {}
    };
    let me : Account = switch existing { case (?a) a; case null {
        if (setting("signup.free") == 0) return #err(#unavailable); if (accounts.size() >= MAX_ACCOUNTS or not signupRoom()) return #err(#limit);
        let id = nextAccount; nextAccount += 1; signupsToday += 1; let n = {id; version = 1; keys = [caller]; recovery = []; createdAt = Time.now()};
        accounts := Array.concat(accounts, [n]); log(?id, "account.registered", null, id); n } };
    switch (phoneOf(me.id)) { case (?p) { if (p.phone == phone) return #ok(me.id) }; case null {} };
    setPhone(me.id, phone, #declared); log(?me.id, "phone.declared", null, me.id); #ok(me.id) };
  public query ({caller}) func myPhone() : async ?{phone : Text; level : PhoneLevel} {
    if (restoring) return null; let ?me = acct(caller) else return null; switch (phoneOf(me.id)) { case (?p) ?{phone = p.phone; level = p.level}; case null null } };
  // Confirmation par une agence : elle doit CONNAITRE le numero. Le registre ne le lui montre jamais ; il compare seulement.
  public shared ({caller}) func confirmPhone(a : AgencyId, who : AccountId, phone : Text) : async Result<Bool> {
    switch (enter(caller, true)) { case (?e) return #err(e); case null {} };
    if (setting("phone.agencyConfirm") == 0) return #err(#unavailable);
    let ?me = acct(caller) else return #err(#forbidden); let ?x = ag(a) else return #err(#forbidden);
    switch (judge(x, ?me.id, #supportReply)) { case (?e) return #err(e); case null {} }; if (stateOf(x) != #active) return #err(#notOperational);
    let ?p = phoneOf(who) else return #err(#notFound); if (p.phone != phone) return #err(#notFound);
    switch (p.level) { case (#verified) return #ok(false); case (#confirmed _) return #ok(false); case (#declared) {} };
    switch (owner(phone)) { case (?o) { if (o.account != who) return #err(#conflict) }; case null {} };
    setPhone(who, phone, #confirmed a); log(?me.id, "phone.confirmed", ?a, who); #ok(true) };
  // Service de verification (passerelle WhatsApp, plus tard). Lui seul atteste qu'un appareil controle un numero.
  public shared ({caller}) func setVerifier(p : Principal, enabled : Bool) : async Result<Bool> {
    switch (asAdmin(caller)) { case (?e) return #err(e); case null {} };
    if (enabled and (anon(p) or p == admin or pendingAdmin == ?p or linked(p) or hasP(services, p) or p == Principal.fromText("aaaaa-aa"))) return #err(#invalid("verifier"));
    let others = Array.filter(verifiers, func(x : Principal) : Bool { x != p });
    if (enabled) { if (others.size() >= MAX_SERVICES) return #err(#limit); verifiers := Array.concat(others, [p]) } else verifiers := others;
    changeSeq += 1; log(null, if (enabled) "verifier.enabled" else "verifier.disabled", null, 0); #ok(enabled) };
  // Le service atteste que CET appareil controle CE numero. C'est la seule voie par laquelle un numero donne acces a un compte.
  // Regles : (1) un compte n'est retrouve par son numero que si ce numero y etait deja VERIFIE ; une simple confirmation d'agence
  // ne donne jamais acces a un dossier existant. (2) Une preuve verifiee l'emporte sur une declaration ou une confirmation :
  // l'autre compte perd le numero, garde ses acces, et rien ne lui est transfere. (3) Un compte independant n'est jamais repris.
  public shared ({caller}) func phoneSignIn(phone : Text, device : Principal) : async Result<AccountId> {
    if (anon(caller)) return #err(#unauthenticated); if (restoring) return #err(#unavailable);
    if (not hasP(verifiers, caller)) return #err(#forbidden); if (setting("phone.autoVerify") == 0) return #err(#unavailable);
    if (not phoneOk(phone)) return #err(#invalid("phone")); if (anon(device) or reserved(device) or recOf(device) != null) return #err(#invalid("device"));
    let verifiedOwner : ?PhoneRow = switch (owner(phone)) { case (?o) { switch (o.level) { case (#verified) ?o; case _ null } }; case null null };
    switch (acct(device)) {
      case (?mine) {                                   // l'appareil a deja un compte : le numero verifie s'y attache
        switch verifiedOwner { case (?o) { if (o.account != mine.id) return #err(#conflict) }; case null {} };
        setPhone(mine.id, phone, #verified); log(?mine.id, "phone.verified", null, mine.id); #ok(mine.id) };
      case null {
        switch verifiedOwner {
          case (?o) { let ?acc = account(o.account) else return #err(#notFound);
            if (acc.recovery.size() > 0) return #err(#forbidden);
            putAccount({acc with keys = [device]; version = acc.version + 1}); cancelIssued(acc.id); keyChanged(acc.id); setPhone(acc.id, phone, #verified);
            log(?acc.id, "phone.signIn", null, acc.id); #ok(acc.id) };
          case null {
            // Les deux interrupteurs concernent la creation, sans fermer un compte existant.
            if (setting("signup.free") == 0 or setting("signup.phone") == 0) return #err(#unavailable);
            if (accounts.size() >= MAX_ACCOUNTS or not signupRoom()) return #err(#limit);
            let id = nextAccount; nextAccount += 1; signupsToday += 1; accounts := Array.concat(accounts, [{id; version = 1; keys = [device]; recovery = []; createdAt = Time.now()}]);
            setPhone(id, phone, #verified); log(?id, "account.registered", null, id); log(?id, "phone.verified", null, id); #ok(id) } } } } };

  // ================= v3.3 — Vitrine publique (A6) : sans connexion =================
  func showcase(a : AgencyRow) : PublicAgency { {id = a.id; name = a.name; country = a.country; city = a.city; reference = a.reference; about = a.about; contact = if (setting("public.agencyContact") == 1) ?a.contact else null} };
  // R4 (A10) — Visite libre fermee : sans compte, la vitrine est vide. L'ecran lit le reglage public.browse pour l'expliquer.
  func mayBrowse(p : Principal) : Bool { setting("public.browse") == 1 or p == admin or hasP(services, p) or acct(p) != null };
  public query ({caller}) func publicAgencies(q : PublicQuery) : async Page<PublicAgency> {
    // Reponse refusee : la sequence du registre n'est pas montree (elle revelerait le rythme des modifications).
    if (restoring or not mayBrowse(caller)) return {total = 0; items = []; changeSeq = 0};
    let needle = switch (q.text) { case (?t) ?Text.toLower(t); case null null };
    let all = Array.filterMap<AgencyRow, PublicAgency>(agencies, func(a : AgencyRow) : ?PublicAgency {
      if (stateOf(a) != #active) return null; switch (q.country) { case (?c) { if (a.country != c) return null }; case null {} };
      switch needle { case (?t) { if (not (Text.contains(Text.toLower(a.name), #text t) or Text.contains(Text.toLower(a.city), #text t))) return null }; case null {} };
      ?showcase(a) });
    {total = all.size(); items = page(all, q.offset, q.limit); changeSeq} };
  public query ({caller}) func publicAgency(a : AgencyId) : async ?PublicAgency {
    if (restoring or not mayBrowse(caller)) return null; let ?x = ag(a) else return null; if (stateOf(x) != #active) return null; ?showcase(x) };

  // ================= Export et reprise (B6, regle « portabilite ») =================
  public query ({caller}) func exportPhones(offset : Nat, limit : Nat) : async Result<Page<PhoneRow>> { if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden); #ok({total = phones.size(); items = page(phones, offset, limit); changeSeq}) };
  public query ({caller}) func exportSettings() : async Result<{settings : [Setting]; verifiers : [Principal]}> { if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden); #ok({settings = settingRows; verifiers}) };
  public shared ({caller}) func restorePhones(xs : [PhoneRow]) : async Result<Nat> { if (caller != admin) return #err(#forbidden); if (not restoring) return #err(#conflict); if (xs.size() > PAGE_MAX or phones.size() + xs.size() > MAX_ACCOUNTS) return #err(#limit); phones := Array.concat(phones, xs); #ok(phones.size()) };
  public shared ({caller}) func restoreSettings(xs : [Setting], vs : [Principal]) : async Result<Nat> { if (caller != admin) return #err(#forbidden); if (not restoring) return #err(#conflict); if (xs.size() > SETTINGS.size() or vs.size() > MAX_SERVICES) return #err(#limit); settingRows := xs; verifiers := vs; #ok(xs.size()) };
  public query ({caller}) func exportSponsors(offset : Nat, limit : Nat) : async Result<Page<Sponsor>> { if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden); #ok({total = sponsors.size(); items = page(sponsors, offset, limit); changeSeq}) };
  public shared ({caller}) func restoreSponsors(xs : [Sponsor]) : async Result<Nat> { if (caller != admin) return #err(#forbidden); if (not restoring) return #err(#conflict); if (xs.size() > PAGE_MAX or sponsors.size() + xs.size() > MAX_ACCOUNTS) return #err(#limit); sponsors := Array.concat(sponsors, xs); #ok(sponsors.size()) };
  public query ({caller}) func exportMeta() : async Result<Meta> { if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden);
    #ok({schema = SCHEMA; contract = CONTRACT; nextAccount; nextAgency; nextNomination; nextEvent; changeSeq; decisionTtl; services; unlogged; writeLimit}) };
  public query ({caller}) func exportAccounts(offset : Nat, limit : Nat) : async Result<Page<Account>> { if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden); #ok({total = accounts.size(); items = page(accounts, offset, limit); changeSeq}) };
  public query ({caller}) func exportAgencies(offset : Nat, limit : Nat) : async Result<Page<AgencyRow>> { if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden); #ok({total = agencies.size(); items = page(agencies, offset, limit); changeSeq}) };
  public query ({caller}) func exportMembers(offset : Nat, limit : Nat) : async Result<Page<MemberRow>> { if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden); #ok({total = memberRows.size(); items = page(memberRows, offset, limit); changeSeq}) };
  public query ({caller}) func exportNominations(offset : Nat, limit : Nat) : async Result<Page<NominationRow>> { if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden); #ok({total = nominations.size(); items = page(nominations, offset, limit); changeSeq}) };
  public query ({caller}) func exportPolicies(offset : Nat, limit : Nat) : async Result<Page<PolicyVersion>> { if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden); #ok({total = policies.size(); items = page(policies, offset, limit); changeSeq}) };
  public query ({caller}) func exportEvents(offset : Nat, limit : Nat) : async Result<Page<Event>> { if (restoring) return #err(#unavailable); if (caller != admin) return #err(#forbidden); #ok({total = events.size(); items = page(events, offset, limit); changeSeq}) };
  // Reprise : uniquement sur une instance VIERGE. Pendant la reprise, tout le reste est refuse.
  func pristine() : Bool { phones.size() == 0 and settingRows.size() == 0 and verifiers.size() == 0 and sponsors.size() == 0 and codes.size() == 0 and accounts.size() == 0 and agencies.size() == 0 and memberRows.size() == 0 and nominations.size() == 0 and policies.size() == 0 and events.size() == 0 };
  public shared ({caller}) func restoreBegin(schema : Nat) : async Result<Bool> {
    if (caller != admin) return #err(#forbidden); if (schema != SCHEMA) return #err(#invalid("schema")); if (restoring) return #ok(false); if (not pristine()) return #err(#conflict); restoring := true; #ok(true) };
  public shared ({caller}) func restoreAccounts(xs : [Account]) : async Result<Nat> { if (caller != admin) return #err(#forbidden); if (not restoring) return #err(#conflict); if (xs.size() > PAGE_MAX or accounts.size() + xs.size() > MAX_ACCOUNTS) return #err(#limit); accounts := Array.concat(accounts, xs); #ok(accounts.size()) };
  public shared ({caller}) func restoreAgencies(xs : [AgencyRow]) : async Result<Nat> { if (caller != admin) return #err(#forbidden); if (not restoring) return #err(#conflict); if (xs.size() > PAGE_MAX or agencies.size() + xs.size() > MAX_AGENCIES) return #err(#limit); agencies := Array.concat(agencies, xs); #ok(agencies.size()) };
  public shared ({caller}) func restoreMembers(xs : [MemberRow]) : async Result<Nat> { if (caller != admin) return #err(#forbidden); if (not restoring) return #err(#conflict); if (xs.size() > PAGE_MAX or memberRows.size() + xs.size() > MAX_AGENCIES * MAX_MEMBERS) return #err(#limit); memberRows := Array.concat(memberRows, xs); #ok(memberRows.size()) };
  public shared ({caller}) func restoreNominations(xs : [NominationRow]) : async Result<Nat> { if (caller != admin) return #err(#forbidden); if (not restoring) return #err(#conflict); if (xs.size() > PAGE_MAX) return #err(#limit); nominations := Array.concat(nominations, xs); #ok(nominations.size()) };
  public shared ({caller}) func restorePolicies(xs : [PolicyVersion]) : async Result<Nat> { if (caller != admin) return #err(#forbidden); if (not restoring) return #err(#conflict); if (xs.size() > PAGE_MAX or policies.size() + xs.size() > MAX_POLICIES) return #err(#limit); policies := Array.concat(policies, xs); #ok(policies.size()) };
  public shared ({caller}) func restoreEvents(xs : [Event]) : async Result<Nat> { if (caller != admin) return #err(#forbidden); if (not restoring) return #err(#conflict); if (xs.size() > PAGE_MAX or events.size() + xs.size() > MAX_EVENTS) return #err(#limit); events := Array.concat(events, xs); #ok(events.size()) };
  public shared ({caller}) func restoreFinish(m : Meta) : async Result<Bool> {
    if (caller != admin) return #err(#forbidden); if (not restoring) return #err(#conflict); if (m.schema != SCHEMA) return #err(#invalid("schema"));
    // Schéma v3.0 conservé. Contrôler les tables avant de rouvrir l'instance.
    if (m.writeLimit == 0 or m.writeLimit > 100_000 or m.contract != CONTRACT or m.decisionTtl < 0 or m.decisionTtl > DECISION_TTL_MAX or m.services.size() > MAX_SERVICES)
      return #err(#invalid("meta"));
    if (m.nextAccount != accounts.size() + 1 or m.nextAgency != agencies.size() + 1 or m.nextNomination != nominations.size() + 1 or m.nextEvent != events.size() + 1)
      return #err(#invalid("counters"));
    // v3.3 : reglages connus et dans leurs bornes ; numeros bien formes, un par compte, un seul compte par numero confirme ou verifie.
    let settingKeys = Set.empty<Text>();
    for (x in settingRows.vals()) {
      if (not Set.insert(settingKeys, Text.compare, x.key)) return #err(#invalid("settings"));
      switch (settingDef(x.key)) { case (?d) { if (x.value < d.1 or x.value > d.2) return #err(#invalid("settings")) }; case null return #err(#invalid("settings")) } };
    // Un meme numero peut etre declare plusieurs fois avant sa confirmation.
    let seenAcc = Set.empty<Nat>();
    let seenStrong = Set.empty<Text>();
    let seenNumbers = Set.empty<Text>();
    for (x in phones.vals()) {
      if (x.account == 0 or x.account >= m.nextAccount or not phoneOk(x.phone)) return #err(#invalid("phones"));
      if (not Set.insert(seenAcc, Nat.compare, x.account)) return #err(#invalid("phones"));
      switch (x.level) { case (#confirmed g) { if (g == 0 or g >= m.nextAgency) return #err(#invalid("phones")) }; case _ {} };
      if (Set.contains(seenStrong, Text.compare, x.phone)) return #err(#invalid("phones"));
      let first = Set.insert(seenNumbers, Text.compare, x.phone);
      if (strong(x.level)) {
        if (not first) return #err(#invalid("phones"));
        ignore Set.insert(seenStrong, Text.compare, x.phone)
      } };
    // v3.2 : un parrainage vise un compte et une agence repris, un compte sans moyen de recuperation, et un compte n'a qu'un parrain.
    var seenSp : [AccountId] = [];
    for (x in sponsors.vals()) {
      if (x.account == 0 or x.account >= m.nextAccount or x.agency == 0 or x.agency >= m.nextAgency) return #err(#invalid("sponsors"));
      if (accounts[x.account - 1 : Nat].recovery.size() > 0 or Array.any(seenSp, func(i : AccountId) : Bool { i == x.account })) return #err(#invalid("sponsors"));
      seenSp := Array.concat(seenSp, [x.account]) };
    let identities = Set.empty<Principal>();
    ignore Set.insert(identities, Principal.compare, admin);
    ignore Set.insert(identities, Principal.compare, Principal.fromText("aaaaa-aa"));
    func unique(p : Principal) : Bool { not anon(p) and Set.insert(identities, Principal.compare, p) };
    for (p in m.services.vals()) { if (not unique(p)) return #err(#invalid("services")) };
    for (p in verifiers.vals()) { if (not unique(p)) return #err(#invalid("verifiers")) };
    var i = 0;
    for (a in accounts.vals()) {
      i += 1;
      if (a.id != i or a.version == 0 or a.keys.size() == 0 or a.keys.size() > MAX_KEYS or a.recovery.size() > MAX_RECOVERY)
        return #err(#invalid("accounts"));
      for (p in a.keys.vals()) { if (not unique(p)) return #err(#invalid("keys")) };
      for (p in a.recovery.vals()) { if (not unique(p)) return #err(#invalid("recovery")) }
    };
    let hashes = Set.empty<Text>(); i := 0;
    for (p in policies.vals()) {
      i += 1;
      if (p.version != i or not okText(p.policyLabel, 120) or not okText(p.documentHash, 128) or not Set.insert(hashes, Text.compare, p.documentHash))
        return #err(#invalid("policies"))
    };
    let agencyKeys = Set.empty<Text>(); i := 0;
    for (a in agencies.vals()) {
      i += 1;
      if (a.id != i or a.seq == 0 or a.version == 0 or a.country.size() != 2 or not okText(a.name,120) or not okText(a.city,80)
         or not okText(a.reference,80) or not okText(a.key,64) or not Set.insert(agencyKeys, Text.compare, a.key) or a.validUntil <= a.createdAt
         or a.about.size() > 1000 or a.contact.size() > 200) return #err(#invalid("agencies"));
      switch (a.policyAccepted) { case (?p) { if (p.version == 0 or p.version > policies.size()) return #err(#invalid("policyAccepted")) }; case null {} }
    };
    let counts = VarArray.repeat<Nat>(0,m.nextAgency);
    let chiefs = VarArray.repeat<Nat>(0,m.nextAgency);
    let pairs = Set.empty<Nat>(); let inactive = Set.empty<Nat>();
    func pair(a : Nat, u : Nat) : Nat { a * m.nextAccount + u };
    for (r in memberRows.vals()) {
      if (r.agency == 0 or r.agency >= m.nextAgency or r.account == 0 or r.account >= m.nextAccount or r.version == 0
        or not Set.insert(pairs, Nat.compare, pair(r.agency,r.account))) return #err(#invalid("members"));
      counts[r.agency] += 1;
      if (counts[r.agency] > MAX_MEMBERS or admissible(accounts[r.account-1], r.agency) != null or (r.role == #chief and accounts[r.account-1].recovery.size() == 0)) return #err(#invalid("memberRecovery"));
      if (not r.active) Set.add(inactive, Nat.compare, pair(r.agency,r.account));
      if (r.role == #chief) {
        if (not r.active or chiefs[r.agency] != 0) return #err(#invalid("chief"));
        chiefs[r.agency] := r.account
      }
    };
    // Le parrainage et le membre sont gardés ensemble, même après un retrait.
    for (s in sponsors.vals()) {
      if (not Set.contains(pairs, Nat.compare, pair(s.agency, s.account))) return #err(#invalid("sponsorMember"))
    };
    let nominationKeys = Set.empty<Text>(); let pending = Set.empty<Nat>();
    let lastChief = VarArray.repeat<Nat>(0,m.nextAgency); i := 0;
    for (n in nominations.vals()) {
      i += 1;
      if (n.id != i or n.agency == 0 or n.agency >= m.nextAgency or n.candidate == 0 or n.candidate >= m.nextAccount
        or not okText(n.key,64) or not Set.insert(nominationKeys,Text.compare,n.key)) return #err(#invalid("nominations"));
      if (n.status == #accepted) lastChief[n.agency] := n.candidate;
      if (n.status == #open and Time.now() < n.expiresAt) {
        if (not Set.insert(pending,Nat.compare,n.agency) or chiefs[n.agency] == n.candidate or agencies[n.agency-1].closed
          or Set.contains(inactive,Nat.compare,pair(n.agency,n.candidate))) return #err(#invalid("pendingNomination"))
      }
    };
    for (a in agencies.vals()) {
      if (lastChief[a.id] != chiefs[a.id] or (chiefs[a.id] == 0 and (a.chiefSuspended or a.policyAccepted != null or counts[a.id] > 0)))
        return #err(#invalid("chiefHistory"))
    };
    i := 0;
    for (e in events.vals()) {
      i += 1;
      if (e.seq != i or not okText(e.action,120)) return #err(#invalid("events"));
      switch (e.author) { case (?id) { if (id == 0 or id >= m.nextAccount) return #err(#invalid("author")) }; case null {} };
      switch (e.agency) { case (?id) { if (id == 0 or id >= m.nextAgency) return #err(#invalid("eventAgency")) }; case null {} }
    };
    nextAccount := m.nextAccount; nextAgency := m.nextAgency; nextNomination := m.nextNomination; nextEvent := m.nextEvent; changeSeq := m.changeSeq; decisionTtl := m.decisionTtl; services := m.services; unlogged := m.unlogged; writeLimit := m.writeLimit;
    restoring := false; #ok(true) };
}
