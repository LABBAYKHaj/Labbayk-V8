import Array "mo:core/Array";
import Principal "mo:core/Principal";
import Time "mo:core/Time";
import Map "mo:core/Map";
import Text "mo:core/Text";
import Char "mo:core/Char";
import Nat32 "mo:core/Nat32";
import VarArray "mo:core/VarArray";
// Pilot only. No external calls, V7 identifiers, actual bookings or money.
// Lot 3 - proposition P2.1 (Claude) : U19, motif d'annulation nettoye comme String.trim (message n° 19 de ChatGPT). NON INTEGRE.
// Lot 3 - proposition P2 (Claude) : corrections du message n° 17 (annulation = action de surete, motif nettoye, habilitations prolongees sans suspension, resoumission).
// Lot 3 - proposition P1 (Claude) : B4 (habilitations identiques, reprise des offres) et I1 (annulation d'une demande acceptee). NON INTEGRE.
// Lot 2 RC1 (Claude) : version candidate consolidee = 2C-ISO + declareIntent sans changement (message n° 11).
// Lot 2C (Claude) : validation ISO 3166-1 alpha-2 des codes pays (I6). Donnees historiques conservees, sans conversion.
// Lot 2B (Claude) : rotation admin en deux etapes, myUsage, journalStatus (ajouts Candid additifs).
// Lot 2A-R2 (Claude) : une action de surete ne consomme plus le quota (anomalie du message n° 9).
// Lot 2A-R1 (Claude) : B3 administrateur en etat stable, B1 journal protege et quota par principal, I8 filtrage a l'entree. Interface Candid inchangee.
persistent actor class Commerce(admin: Principal) {
  assert not Principal.isAnonymous(admin);
  // B3. Stable : initialise a la premiere installation ou a la migration depuis la V8 d'origine, puis conserve.
  // Les arguments des mises a jour suivantes sont ignores.
  var currentAdmin : Principal = admin;
  // B1. Journal : les utilisateurs s'arretent a USER_CAP, l'administration a ADMIN_CAP, les actions de surete ne sont jamais refusees.
  transient let USER_CAP : Nat = 50_000;
  transient let ADMIN_CAP : Nat = 54_000;
  transient let HARD_CAP : Nat = 55_000;
  transient let MAX_WRITES_PER_DAY : Nat = 200;
  transient let DAY : Int = 86_400_000_000_000;
  transient let MAX_ARG_BYTES : Nat = 8192;
  type Usage = {start:Int; count:Nat};
  let usage = Map.empty<Principal,Usage>();
  // Actions de surete executees alors que le journal etait plein (jamais attendu avant l'archivage du Lot 3).
  var unlogged : Nat = 0;
  func under(p:Principal):Bool{if(p==currentAdmin)return true;switch(Map.get(usage,Principal.compare,p)){case null true;case(?u)Time.now()-u.start >= DAY or u.count < MAX_WRITES_PER_DAY}};
  func charge(p:Principal){if(p==currentAdmin)return;let now=Time.now();let u=switch(Map.get(usage,Principal.compare,p)){case(?x){if(now-x.start >= DAY){{start=now;count=1}}else{{start=x.start;count=x.count+1}}};case null{{start=now;count=1}}};Map.add(usage,Principal.compare,p,u)};
  func limited(p:Principal):Bool{not under(p)};
  func room(p:Principal):Bool{if(p==currentAdmin)events.size() < ADMIN_CAP else events.size() < USER_CAP};
  public type Result<T> = {#ok:T;#err:Text};
  public type Kind = {#hajj;#omra};
  public type Service = {#hotel;#flight;#transport;#package};
  public type Unit = {#person;#roomNight;#seat};
  public type Rule = {country:Text;season:Text;kind:Kind;enabled:Bool;version:Nat};
  public type Grant = {who:Principal;agencyLabel:Text;country:Text;season:Text;kind:Kind;expires:Int;active:Bool};
  public type Supplier = {who:Principal;service:Service;expires:Int;active:Bool};
  public type OfferInput = {country:Text;season:Text;kind:Kind;title:Text;description:Text;departure:Int;priceXaf:Nat;capacity:Nat;validUntil:Int};
  public type Offer = {id:Nat;owner:Principal;key:Text;input:OfferInput;version:Nat;ruleVersion:Nat;status:{#draft;#submitted;#approved;#published;#suspended};allocated:Nat};
  public type PublicOffer = {id:Nat;agencyLabel:Text;input:OfferInput;version:Nat;available:Nat};
  public type Request = {id:Nat;offer:Nat;buyer:Principal;agency:Principal;version:Nat;quantity:Nat;unitXaf:Nat;key:Text;status:{#pending;#accepted;#declined;#withdrawn;#cancelled}};
  // Lot 3 (I1) : trace privee d'une annulation. Le motif n'est lisible que par l'acheteur et l'agence de la demande.
  public type Cancellation = {request:Nat;by:{#buyer;#agency};at:Int;reason:Text};
  public type PoolInput = {service:Service;unit:Unit;description:Text;country:Text;season:Text;start:Int;end:Int;minimum:Nat;maximum:Nat;intentDeadline:Int;quoteDeadline:Int};
  public type Award = {quoteId:Nat;unitXaf:Nat;quantity:Nat;terms:Text;reason:Text;selectedAt:Int};
  public type Pool = {id:Nat;key:Text;input:PoolInput;status:{#open;#quoting;#selected;#cancelled};quantity:Nat;award:?Award};
  public type PoolView = {id:Nat;input:PoolInput;status:{#open;#quoting;#selected;#cancelled};quantity:Nat;award:?Award};
  public type Intent = {pool:Nat;buyer:Principal;quantity:Nat;revision:Nat};
  public type QuoteInput = {pool:Nat;unitXaf:Nat;capacity:Nat;validUntil:Int;terms:Text;key:Text};
  public type Quote = {id:Nat;supplier:Principal;input:QuoteInput;quantity:Nat};
  public type Event = {seq:Nat;actorId:Principal;action:Text;ref:Nat;at:Int};
  var rules:[Rule]=[];var grants:[Grant]=[];var suppliers:[Supplier]=[];var invalidQuotes:[Nat]=[];var offers:[Offer]=[];var requests:[Request]=[];var pools:[Pool]=[];var intents:[Intent]=[];var quotes:[Quote]=[];var events:[Event]=[];var next:Nat=0;
  var cancellations:[Cancellation]=[];
  func signed(p:Principal):Bool{not Principal.isAnonymous(p)};
  func textOk(t:Text,max:Nat):Bool{t.size() > 0 and t.size() <= max};
  // P2.1 (U19) : ensemble exact des caracteres retires par String.prototype.trim (ECMA-262 : WhiteSpace et LineTerminator).
  func blancJs(c:Char):Bool{let n=Char.toNat32(c);
    (n>=0x09 and n<=0x0D) or n==0x20 or n==0xA0 or n==0x1680 or (n>=0x2000 and n<=0x200A) or n==0x2028 or n==0x2029 or n==0x202F or n==0x205F or n==0x3000 or n==0xFEFF};
  func future(t:Int):Bool{t > Time.now()};
  func fresh():Nat{next+=1;next};
  func log(p:Principal,action:Text,ref:Nat){if(events.size() >= HARD_CAP){unlogged+=1;return};events:=Array.concat(events,[{seq=events.size()+1;actorId=p;action;ref;at=Time.now()}])};
  // 2A-R2 : journalisation et debit du quota separes. logw = ecriture ordinaire (debitee) ; log seul = action de surete ou rotation d'admin (jamais debitee).
  func logw(p:Principal,action:Text,ref:Nat){charge(p);log(p,action,ref)};
  func rule(c:Text,s:Text,k:Kind):?Rule{Array.find(rules,func(r:Rule):Bool{r.country==c and r.season==s and r.kind==k})};
  func enabled(c:Text,s:Text,k:Kind):?Nat{switch(rule(c,s,k)){case(?r){if(r.enabled)?r.version else null};case null null}};
  func grant(p:Principal,c:Text,s:Text,k:Kind):Bool{Array.any(grants,func(g:Grant):Bool{g.who==p and g.country==c and g.season==s and g.kind==k and g.active and future(g.expires)})};
  func supplier(p:Principal,s:Service):Bool{Array.any(suppliers,func(x:Supplier):Bool{x.who==p and x.service==s and x.active and future(x.expires)})};
  func findOffer(id:Nat):?Offer{Array.find(offers,func(o:Offer):Bool{o.id==id})};
  func findRequest(id:Nat):?Request{Array.find(requests,func(r:Request):Bool{r.id==id})};
  func findPool(id:Nat):?Pool{Array.find(pools,func(p:Pool):Bool{p.id==id})};
  func putOffer(o:Offer){offers:=Array.map(offers,func(x:Offer):Offer{if(x.id==o.id)o else x})};
  func putRequest(r:Request){requests:=Array.map(requests,func(x:Request):Request{if(x.id==r.id)r else x})};
  func putPool(p:Pool){pools:=Array.map(pools,func(x:Pool):Pool{if(x.id==p.id)p else x})};
  func eligible(o:Offer):Bool{grant(o.owner,o.input.country,o.input.season,o.input.kind) and enabled(o.input.country,o.input.season,o.input.kind)==?o.ruleVersion and future(o.input.validUntil) and future(o.input.departure)};
  // ===== Lot 2C (I6) : codes pays ISO 3166-1 alpha-2, liste versionnee.
  // Source : pycountry 26.2.16 (base iso-codes), 249 codes officiellement attribues. Toute evolution de la liste passe par une mise a jour.
  transient let ISO_LIST_VERSION : Text = "ISO 3166-1 alpha-2 / pycountry 26.2.16 / 249 codes";
  transient let ISO_3166_1_ALPHA_2 : Text = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW";
  // Table de 676 cases (26 x 26) construite une fois a l'installation ou a la mise a jour : la verification coute ensuite une lecture.
  transient let ISO_SET : [Bool] = do {
    let t = VarArray.repeat<Bool>(false, 676); var a : Nat = 26; 
    for(ch in ISO_3166_1_ALPHA_2.chars()){
      if(ch == ' '){a := 26} else {let v = Nat32.toNat(Char.toNat32(ch)) - 65 : Nat; if(a == 26){a := v} else {t[a*26+v] := true; a := 26}}
    };
    Array.fromVarArray<Bool>(t)
  };
  // Strict : exactement deux lettres majuscules A-Z, presentes dans la liste. Pas d'espace, pas de minuscule, pas de code inexistant.
  func iso(c:Text):Bool{
    if(c.size()!=2)return false;
    var k : Nat = 0;
    for(ch in c.chars()){if(ch < 'A' or ch > 'Z')return false;k := k*26 + (Nat32.toNat(Char.toNat32(ch)) - 65 : Nat)};
    ISO_SET[k]
  };
  func validOffer(i:OfferInput):Bool{iso(i.country) and textOk(i.season,16) and textOk(i.title,100) and textOk(i.description,500) and future(i.validUntil) and i.departure > i.validUntil and i.priceXaf > 0 and i.priceXaf <= 100_000_000 and i.capacity > 0 and i.capacity <= 1000};
  public query func info():async {version:Nat;pilot:Bool;payments:Bool}{{version=8;pilot=true;payments=false}};
  public shared query ({caller}) func myAdmin():async Bool{caller==currentAdmin};
  public query func countryRule(c:Text,s:Text,k:Kind):async ?Rule{rule(c,s,k)};
  public shared ({caller}) func setRule(c:Text,s:Text,k:Kind,on:Bool):async Result<Nat>{if(limited(caller))return #err("rate limit");
    // RC2 : ordre des controles = droits et validite, puis regle identique, puis place dans le journal pour les seules mutations.
    if(caller!=currentAdmin or not textOk(c,3) or not textOk(s,16))return #err("forbidden or invalid");
    // 2C : un code non ISO n'est accepte que pour desactiver une regle historique existante.
    if(not iso(c) and (on or rule(c,s,k)==null))return #err("invalid country");
    // RC1b : regle identique = aucun changement : version existante rendue, sans evenement. Les offres publiees restent eligibles.
    switch(rule(c,s,k)){case(?r){if(r.enabled==on)return #ok(r.version)};case null{}};
    // Une activation est une mutation ordinaire (reserve d'administration) ; une desactivation est une action de surete, jamais refusee.
    if(on and not room(caller))return #err("forbidden or invalid");
    let v=switch(rule(c,s,k)){case null{if(rules.size() >= 1000)return #err("limit");1};case(?r)r.version+1};
    rules:=Array.concat(Array.filter(rules,func(r:Rule):Bool{not(r.country==c and r.season==s and r.kind==k)}),[{country=c;season=s;kind=k;enabled=on;version=v}]);logw(caller,"rule.changed",v);#ok(v)
  };
  // Grants denote pilot eligibility only. Verification of actual licence is outside this actor.
  public shared ({caller}) func setAgency(g:Grant):async Result<Bool>{if(limited(caller))return #err("rate limit");
    if(caller!=currentAdmin or not signed(g.who) or g.who==currentAdmin or not textOk(g.agencyLabel,100) or not textOk(g.country,3) or not textOk(g.season,16) or (g.active and not future(g.expires)))return #err("forbidden or invalid");
    // 2C : un code non ISO n'est accepte que pour retirer une habilitation historique existante.
    if(not iso(g.country) and (g.active or not Array.any(grants,func(x:Grant):Bool{x.who==g.who and x.country==g.country and x.season==g.season and x.kind==g.kind})))return #err("invalid country");
    // Lot 3 (B4) : habilitation strictement identique = aucun effet : offres intactes, aucun evenement. Les droits et la validite restent controles ci-dessus.
    switch(Array.find(grants,func(x:Grant):Bool{x.who==g.who and x.country==g.country and x.season==g.season and x.kind==g.kind})){case(?x){if(x==g)return #ok(true)};case null{}};
    if(g.active and not room(caller))return #err("forbidden or invalid");
    let other=Array.filter(grants,func(x:Grant):Bool{not(x.who==g.who and x.country==g.country and x.season==g.season and x.kind==g.kind)});
    if(other.size() >= 5000)return #err("limit");
    // Lot 3 P2 : un changement de libelle ou la prolongation d'une habilitation ENCORE VALIDE ne suspend pas les offres.
    // La suspension reste appliquee pour un retrait, une reduction de duree ou une rupture de validite (habilitation precedente inactive ou expiree).
    // Une offre suspendue n'est jamais republiee automatiquement : elle passe par resumeOffer et une nouvelle validation.
    let continuite=switch(Array.find(grants,func(x:Grant):Bool{x.who==g.who and x.country==g.country and x.season==g.season and x.kind==g.kind})){case(?x){x.active and future(x.expires) and g.active and g.expires >= x.expires};case null true};
    grants:=Array.concat(other,[g]);
    if(not continuite){offers:=Array.map(offers,func(o:Offer):Offer{if(o.owner==g.who and o.input.country==g.country and o.input.season==g.season and o.input.kind==g.kind){ {o with status=#suspended} }else o})};
    logw(caller,"agency.changed",0);#ok(true)
  };
  public shared ({caller}) func setSupplier(s:Supplier):async Result<Bool>{if(limited(caller))return #err("rate limit");
    if(caller!=currentAdmin or not signed(s.who) or s.who==currentAdmin or (s.active and not future(s.expires)))return #err("forbidden or invalid");
    // Lot 3 (B4) : habilitation fournisseur strictement identique = aucun effet : devis intacts, aucun evenement.
    switch(Array.find(suppliers,func(x:Supplier):Bool{x.who==s.who and x.service==s.service})){case(?x){if(x==s)return #ok(true)};case null{}};
    if(s.active and not room(caller))return #err("forbidden or invalid");
    let other=Array.filter(suppliers,func(x:Supplier):Bool{not(x.who==s.who and x.service==s.service)});
    if(other.size() >= 5000)return #err("limit");suppliers:=Array.concat(other,[s]);invalidQuotes:=Array.map(Array.filter(quotes,func(q:Quote):Bool{Array.any(invalidQuotes,func(id:Nat):Bool{id==q.id}) or (q.supplier==s.who and Array.any(pools,func(p:Pool):Bool{p.id==q.input.pool and p.input.service==s.service}))}),func(q:Quote):Nat{q.id});logw(caller,"supplier.changed",0);#ok(true)
  };
  public shared ({caller}) func createOffer(i:OfferInput,key:Text):async Result<Nat>{
    if(not signed(caller) or not textOk(key,64))return #err("forbidden or invalid");
    switch(Array.find(offers,func(o:Offer):Bool{o.owner==caller and o.key==key})){case(?o){if(o.input==i)return #ok(o.id)else return #err("key conflict")};case null{}};
    // Lot 2A-R1 : le rejeu identique est resolu ci-dessus, avant le quota de debit.
    if(limited(caller))return #err("rate limit");
    if(not signed(caller) or not room(caller) or not validOffer(i) or not grant(caller,i.country,i.season,i.kind) or offers.size() >= 5000 or Array.filter(offers,func(x:Offer):Bool{x.owner==caller}).size() >= 100)return #err("forbidden or invalid");
    let v=switch(enabled(i.country,i.season,i.kind)){case null return #err("rule denied");case(?x)x};let id=fresh();offers:=Array.concat(offers,[{id;owner=caller;key;input=i;version=1;ruleVersion=v;status=#draft;allocated=0}]);logw(caller,"offer.created",id);#ok(id)
  };
  public shared ({caller}) func editOffer(id:Nat,version:Nat,i:OfferInput):async Result<Nat>{if(limited(caller))return #err("rate limit");
    switch(findOffer(id)){case null #err("not found");case(?o){
      if(caller!=o.owner or not room(caller) or o.version!=version or o.allocated!=0 or o.status==#published or not validOffer(i) or not grant(caller,i.country,i.season,i.kind) or i.kind!=o.input.kind or i.country!=o.input.country or i.season!=o.input.season)return #err("forbidden or invalid");
      let v=switch(enabled(i.country,i.season,i.kind)){case null return #err("rule denied");case(?x)x};putOffer({o with input=i;version=version+1;ruleVersion=v;status=#draft});logw(caller,"offer.edited",id);#ok(version+1)
    }}
  };
  public shared ({caller}) func submitOffer(id:Nat):async Result<Bool>{if(limited(caller))return #err("rate limit");switch(findOffer(id)){case null #err("not found");case(?o){if(caller!=o.owner or not room(caller) or o.status!=#draft or not eligible(o))return #err("forbidden");putOffer({o with status=#submitted});logw(caller,"offer.submitted",id);#ok(true)}}};
  public shared ({caller}) func reviewOffer(id:Nat,version:Nat,approve:Bool):async Result<Bool>{if(limited(caller))return #err("rate limit");switch(findOffer(id)){case null #err("not found");case(?o){if(caller!=currentAdmin or not room(caller) or o.version!=version or o.status!=#submitted or (approve and not eligible(o)))return #err("forbidden");putOffer({o with status=if(approve) {#approved} else {#suspended}});logw(caller,"offer.reviewed",id);#ok(approve)}}};
  public shared ({caller}) func publishOffer(id:Nat):async Result<Bool>{if(limited(caller))return #err("rate limit");switch(findOffer(id)){case null #err("not found");case(?o){if(caller!=o.owner or not room(caller) or o.status!=#approved or not eligible(o))return #err("forbidden");putOffer({o with status=#published});logw(caller,"offer.published",id);#ok(true)}}};
  public shared ({caller}) func suspendOffer(id:Nat):async Result<Bool>{switch(findOffer(id)){case null #err("not found");case(?o){if(caller!=currentAdmin and caller!=o.owner)return #err("forbidden");if(o.status==#suspended)return #ok(true);putOffer({o with status=#suspended});log(caller,"offer.suspended",id);#ok(true)}}};
  public query func publicOffers(offset:Nat,limit:Nat):async [PublicOffer]{
    let list=Array.filter(offers,func(o:Offer):Bool{o.status==#published and eligible(o) and o.allocated < o.input.capacity});
    if(offset >= list.size())return [];let n=if(limit > 100)100 else limit;Array.tabulate<PublicOffer>(if(n > list.size()-offset)list.size()-offset else n,func(i:Nat):PublicOffer{let o=list[offset+i];{id=o.id;agencyLabel=switch(Array.find(grants,func(g:Grant):Bool{g.who==o.owner and g.country==o.input.country and g.season==o.input.season and g.kind==o.input.kind})){case(?g)g.agencyLabel;case null ""};input=o.input;version=o.version;available=o.input.capacity-o.allocated}})
  };
  public shared query ({caller}) func myOffers():async [Offer]{if(not signed(caller)){[]}else Array.filter(offers,func(o:Offer):Bool{o.owner==caller})};
  public shared query ({caller}) func reviewQueue():async Result<[Offer]>{if(caller!=currentAdmin) {#err("forbidden")} else #ok(Array.filter(offers,func(o:Offer):Bool{o.status==#submitted}))};
  public shared ({caller}) func requestOffer(id:Nat,version:Nat,quantity:Nat,unitXaf:Nat,key:Text):async Result<Nat>{
    if(not signed(caller) or not textOk(key,64))return #err("forbidden or invalid");
    switch(Array.find(requests,func(r:Request):Bool{r.buyer==caller and r.key==key})){case(?r){if(r.offer==id and r.version==version and r.quantity==quantity and r.unitXaf==unitXaf)return #ok(r.id) else return #err("key conflict")};case null{}};
    if(limited(caller))return #err("rate limit");
    switch(findOffer(id)){case null #err("not found");case(?o){
      if(not room(caller) or caller==o.owner or o.status!=#published or not eligible(o) or o.version!=version or unitXaf!=o.input.priceXaf or quantity==0 or quantity > 20 or quantity > o.input.capacity-o.allocated or requests.size() >= 20000 or Array.filter(requests,func(r:Request):Bool{r.buyer==caller}).size() >= 100)return #err("forbidden or unavailable");
      // One pending or accepted request per buyer/offer; changing keys does not bypass this.
      if(Array.any(requests,func(r:Request):Bool{r.buyer==caller and r.offer==id and (r.status==#pending or r.status==#accepted)}))return #err("existing request");
      let rid=fresh();requests:=Array.concat(requests,[{id=rid;offer=id;buyer=caller;agency=o.owner;version;quantity;unitXaf;key;status=#pending}]);logw(caller,"request.created",rid);#ok(rid)
    }}
  };
  public shared ({caller}) func decideRequest(id:Nat,accept:Bool):async Result<Bool>{switch(findRequest(id)){case null #err("not found");case(?r){
    if(caller!=r.agency)return #err("forbidden");
    if(r.status==#accepted and accept)return #ok(true);if(r.status==#declined and not accept)return #ok(false);
    if(limited(caller))return #err("rate limit");
    if(not room(caller) or r.status!=#pending)return #err("closed");
    if(not accept){putRequest({r with status=#declined});logw(caller,"request.declined",id);return #ok(false)};
    switch(findOffer(r.offer)){case null #err("not found");case(?o){
      if(o.owner!=caller or o.status!=#published or not eligible(o) or o.version!=r.version or o.input.priceXaf!=r.unitXaf or r.quantity > o.input.capacity-o.allocated)return #err("unavailable");
      putOffer({o with allocated=o.allocated+r.quantity});putRequest({r with status=#accepted});logw(caller,"request.accepted.demo",id);#ok(true)
    }}
  }}};
  public shared ({caller}) func withdrawRequest(id:Nat):async Result<Bool>{if(limited(caller))return #err("rate limit");switch(findRequest(id)){case null #err("not found");case(?r){if(caller!=r.buyer or not room(caller) or r.status!=#pending)return #err("forbidden");putRequest({r with status=#withdrawn});logw(caller,"request.withdrawn",id);#ok(true)}}};
  // Buyer and relevant agency only; currentAdmin does not see personal requests by default.
  public shared query ({caller}) func myRequests():async [Request]{if(not signed(caller)){[]}else Array.filter(requests,func(r:Request):Bool{r.buyer==caller or r.agency==caller})};
  func validPool(i:PoolInput):Bool{textOk(i.description,500) and iso(i.country) and textOk(i.season,16) and future(i.intentDeadline) and i.quoteDeadline > i.intentDeadline and i.start > i.quoteDeadline and i.end >= i.start and i.minimum >= 2 and i.maximum >= i.minimum and i.maximum <= 2000 and ((i.service==#hotel and i.unit==#roomNight) or ((i.service==#flight or i.service==#transport) and i.unit==#seat) )};
  public shared ({caller}) func createPool(i:PoolInput,key:Text):async Result<Nat>{
    if(caller!=currentAdmin or not textOk(key,64))return #err("forbidden or invalid");
    switch(Array.find(pools,func(p:Pool):Bool{p.key==key})){case(?p){if(p.input==i)return #ok(p.id)else return #err("key conflict")};case null{}};
    if(caller!=currentAdmin or not room(caller) or not validPool(i) or pools.size() >= 1000)return #err("forbidden or invalid");let id=fresh();pools:=Array.concat(pools,[{id;key;input=i;status=#open;quantity=0;award=null}]);logw(caller,"pool.created",id);#ok(id)
  };
  public query func publicPools(offset:Nat,limit:Nat):async [PoolView]{if(offset >= pools.size())return [];let n=if(limit > 100)100 else limit;Array.tabulate<PoolView>(if(n > pools.size()-offset)pools.size()-offset else n,func(i:Nat):PoolView{let p=pools[offset+i];{id=p.id;input=p.input;status=p.status;quantity=p.quantity;award=p.award}})};
  // A private expression of interest, never money or a confirmed order. One active quantity per principal/campaign.
  public shared ({caller}) func declareIntent(id:Nat,revision:Nat,quantity:Nat):async Result<Nat>{
    if(not signed(caller) or caller==currentAdmin or quantity > 20)return #err("forbidden or invalid");
    switch(findPool(id)){case null #err("not found");case(?p){
      if(p.status!=#open or not future(p.input.intentDeadline))return #err("closed");
      let prior=Array.find(intents,func(x:Intent):Bool{x.pool==id and x.buyer==caller});
      // Lot 2 RC1 : revision courante et quantite identique = aucun changement. On rend la revision existante, sans mutation, sans debit, sans evenement.
      // Place apres les controles d'identite et de campagne, avant le quota et le plafond du journal.
      switch(prior){case(?x){if(x.revision==revision and x.quantity==quantity)return #ok(x.revision)};case null{}};
      if(limited(caller))return #err("rate limit");
      if(not room(caller))return #err("forbidden or invalid");
      let old=switch(prior){case null{if(revision!=0 or quantity==0 or intents.size() >= 20000 or Array.filter(intents,func(x:Intent):Bool{x.buyer==caller}).size() >= 100)return #err("invalid or limit");0};case(?x){if(x.revision!=revision)return #err("revision conflict");x.quantity}};
      if(p.quantity-old+quantity > p.input.maximum)return #err("capacity");
      let v=revision+1;intents:=Array.concat(Array.filter(intents,func(x:Intent):Bool{not(x.pool==id and x.buyer==caller)}),[{pool=id;buyer=caller;quantity;revision=v}]);putPool({p with quantity=p.quantity-old+quantity});logw(caller,if(quantity==0)"intent.withdrawn" else "intent.changed",id);#ok(v)
    }}
  };
  public shared query ({caller}) func myIntents():async [Intent]{if(not signed(caller)){[]}else Array.filter(intents,func(x:Intent):Bool{x.buyer==caller})};
  // Admin may close early when target reached; insufficient demand never proceeds to quotes.
  public shared ({caller}) func closeIntents(id:Nat):async Result<Bool>{if(limited(caller))return #err("rate limit");switch(findPool(id)){case null #err("not found");case(?p){if(caller!=currentAdmin or not room(caller) or p.status!=#open or p.quantity < p.input.minimum or not future(p.input.quoteDeadline))return #err("forbidden or insufficient demand");putPool({p with status=#quoting});logw(caller,"pool.intents.closed",id);#ok(true)}}};
  public shared ({caller}) func submitQuote(i:QuoteInput):async Result<Nat>{
    if(not signed(caller) or not textOk(i.key,64))return #err("forbidden or invalid");
    switch(Array.find(quotes,func(q:Quote):Bool{q.supplier==caller and q.input.key==i.key})){case(?q){if(q.input==i)return #ok(q.id)else return #err("key conflict")};case null{}};
    if(limited(caller))return #err("rate limit");
    switch(findPool(i.pool)){case null #err("not found");case(?p){
      if(not room(caller) or p.status!=#quoting or not future(p.input.quoteDeadline) or not supplier(caller,p.input.service) or i.unitXaf==0 or i.unitXaf > 100_000_000 or i.capacity < p.quantity or i.capacity > 2000 or not future(i.validUntil) or i.validUntil > p.input.start or not textOk(i.terms,500) or quotes.size() >= 10000 or Array.filter(quotes,func(q:Quote):Bool{q.supplier==caller}).size() >= 200)return #err("forbidden or incompatible quote");
      // Prevent self-dealing through the same principal on the same campaign.
      if(Array.any(intents,func(x:Intent):Bool{x.pool==p.id and x.buyer==caller and x.quantity > 0}))return #err("conflict of interest");
      let id=fresh();quotes:=Array.concat(quotes,[{id;supplier=caller;input=i;quantity=p.quantity}]);logw(caller,"quote.submitted",id);#ok(id)
    }}
  };
  public shared query ({caller}) func myQuotes():async [Quote]{if(not signed(caller)){[]}else Array.filter(quotes,func(q:Quote):Bool{q.supplier==caller})};
  public shared query ({caller}) func reviewQuotes(id:Nat):async Result<[Quote]>{if(caller!=currentAdmin) {#err("forbidden")} else #ok(Array.filter(quotes,func(q:Quote):Bool{q.input.pool==id}))};
  public shared ({caller}) func selectQuote(id:Nat,qid:Nat,reason:Text):async Result<Bool>{if(limited(caller))return #err("rate limit");
    if(caller!=currentAdmin or not room(caller) or not textOk(reason,500))return #err("forbidden");switch(findPool(id)){case null #err("not found");case(?p){
      // Lot 2A-R1 (I3) : quoteDeadline <= maintenant < start.
      if(p.status!=#quoting or future(p.input.quoteDeadline) or not future(p.input.start))return #err("closed");
      switch(Array.find(quotes,func(q:Quote):Bool{q.id==qid and q.input.pool==id})){case null #err("not found");case(?q){
        if(Array.any(invalidQuotes,func(x:Nat):Bool{x==qid}) or Array.any(quotes,func(x:Quote):Bool{x.id > qid and x.supplier==q.supplier and x.input.pool==id}) or not supplier(q.supplier,p.input.service) or not future(q.input.validUntil) or p.quantity < p.input.minimum or q.quantity!=p.quantity or q.input.capacity < p.quantity)return #err("incompatible quote");
        putPool({p with status=#selected;award=?{quoteId=qid;unitXaf=q.input.unitXaf;quantity=p.quantity;terms=q.input.terms;reason;selectedAt=Time.now()}});logw(caller,"quote.selected.nonbinding",id);#ok(true)
      }}
    }}
  };
  public shared ({caller}) func cancelPool(id:Nat):async Result<Bool>{switch(findPool(id)){case null #err("not found");case(?p){if(caller!=currentAdmin or p.status==#selected or p.status==#cancelled)return #err("forbidden or closed");putPool({p with status=#cancelled});log(caller,"pool.cancelled",id);#ok(true)}}};
  public shared query ({caller}) func audit(offset:Nat,limit:Nat):async Result<[Event]>{if(caller!=currentAdmin)return #err("forbidden");if(offset >= events.size())return #ok([]);let n=if(limit > 100)100 else limit;#ok(Array.tabulate<Event>(if(n > events.size()-offset)events.size()-offset else n,func(i:Nat):Event{events[offset+i]}))};
  // Roles incompatibles avec l'administration (auto-attribution) : agence ou fournisseur actif, proprietaire d'offre, auteur de devis,
  // acheteur avec demande en cours ou intention non nulle.
  func roleConflict(p:Principal):Bool{
    Array.any(grants,func(g:Grant):Bool{g.who==p and g.active}) or Array.any(suppliers,func(x:Supplier):Bool{x.who==p and x.active})
    or Array.any(offers,func(o:Offer):Bool{o.owner==p}) or Array.any(quotes,func(q:Quote):Bool{q.supplier==p})
    or Array.any(requests,func(r:Request):Bool{r.buyer==p and (r.status==#pending or r.status==#accepted)})
    or Array.any(intents,func(x:Intent):Bool{x.buyer==p and x.quantity > 0})
  };
  // ===== Lot 3 (B4) : reprise d'une offre. Proposition non integree a la reference.
  // Le proprietaire remet en file de validation une offre suspendue, ou une offre approuvee/publiee devenue inactive apres un changement REEL de regle.
  // L'offre repasse par la validation de l'admin ; les places deja attribuees (allocated) et les demandes acceptees sont conservees.
  public shared ({caller}) func resumeOffer(id:Nat):async Result<Bool>{if(limited(caller))return #err("rate limit");
    switch(findOffer(id)){case null #err("not found");case(?o){
      if(caller!=o.owner or not room(caller))return #err("forbidden");
      let cur=enabled(o.input.country,o.input.season,o.input.kind);
      // P2 : vaut aussi pour une offre deja en attente de validation (submitted) dont la regle a change entre-temps : la validation en cours est perimee.
      let stale=(o.status==#published or o.status==#approved or o.status==#submitted) and cur!=?o.ruleVersion;
      if(o.status!=#suspended and not stale)return #err("forbidden");
      if(not grant(caller,o.input.country,o.input.season,o.input.kind) or not future(o.input.validUntil) or not future(o.input.departure))return #err("not eligible");
      let v=switch(cur){case null return #err("rule denied");case(?x)x};
      putOffer({o with status=#submitted;ruleVersion=v});logw(caller,"offer.resumed",id);#ok(true)
    }}
  };
  // ===== Lot 3 (I1) : annulation motivee d'une demande ACCEPTEE, par l'acheteur ou par l'agence, avant le depart.
  // Les places sont rendues une seule fois. Une annulation deja faite est rendue telle quelle, sans effet ni evenement. Le motif n'entre jamais dans le journal.
  public shared ({caller}) func cancelRequest(id:Nat,reason:Text):async Result<Bool>{
    if(not signed(caller))return #err("forbidden");
    switch(findRequest(id)){case null #err("not found");case(?r){
      if(caller!=r.buyer and caller!=r.agency)return #err("forbidden");
      // Rejeu par l'une ou l'autre partie : rendu tel quel. Le premier motif, son auteur et sa date sont conserves strictement.
      if(r.status==#cancelled)return #ok(true);
      if(r.status!=#accepted)return #err("closed");
      // Motif nettoye de ses espaces de debut et de fin ; refuse s'il est vide apres nettoyage ou depasse 500 caracteres.
      // P2.1 (U19) : memes bords que String.prototype.trim d'ECMAScript (WhiteSpace + LineTerminator) ; les espaces internes sont conserves.
      // La longueur est comptee en points de code Unicode apres nettoyage (Text.size), comme [...texte].length cote frontend.
      let motif=Text.trim(reason,#predicate(blancJs));
      if(not textOk(motif,500))return #err("invalid reason");
      switch(findOffer(r.offer)){case null #err("not found");case(?o){
        if(not future(o.input.departure))return #err("departed");
        if(o.allocated < r.quantity)return #err("inconsistent");
        // P2 : action de surete. Ni quota de debit, ni plafond du journal ne la bloquent ; elle n'est pas debitee.
        // Journalisee tant que le plafond dur n'est pas atteint, sinon comptee une seule fois dans unlogged (voir log).
        putOffer({o with allocated=o.allocated-r.quantity});putRequest({r with status=#cancelled});
        cancellations:=Array.concat(cancellations,[{request=id;by=if(caller==r.buyer) #buyer else #agency;at=Time.now();reason=motif}]);
        log(caller,"request.cancelled",id);#ok(true)
      }}
    }}
  };
  // Motif et auteur de l'annulation : acheteur et agence de la demande uniquement. null pour tout autre appelant, admin compris.
  public shared query ({caller}) func requestCancellation(id:Nat):async ?{by:{#buyer;#agency};at:Int;reason:Text}{
    switch(findRequest(id)){case null null;case(?r){if(caller!=r.buyer and caller!=r.agency)return null;
      switch(Array.find(cancellations,func(c:Cancellation):Bool{c.request==id})){case null null;case(?c)?{by=c.by;at=c.at;reason=c.reason}}}}
  };
  // ===== Lot 2B : rotation de l'administrateur en deux etapes, usage du quota.
  type AdminProposal = {candidate:Principal; at:Int};
  type UsageView = {writes:Nat; writesPerDay:Nat; resetsAt:Int};
  transient let PROPOSAL_TTL : Int = 604_800_000_000_000; // 7 jours
  var proposal : ?AdminProposal = null;
  func live(p:AdminProposal):Bool{Time.now()-p.at < PROPOSAL_TTL};
  // L'admin actuel designe un candidat. Une nouvelle proposition remplace la precedente, qui devient inutilisable.
  public shared ({caller}) func proposeAdmin(candidate:Principal):async Result<Bool>{
    if(caller!=currentAdmin)return #err("forbidden");
    if(Principal.isAnonymous(candidate))return #err("invalid");
    if(candidate==currentAdmin)return #err("self transfer");
    if(roleConflict(candidate))return #err("role conflict");
    proposal:=?{candidate;at=Time.now()};log(caller,"admin.proposed",0);#ok(true)
  };
  // Seul le candidat peut accepter. La proposition est consommee.
  public shared ({caller}) func acceptAdmin():async Result<Bool>{
    if(Principal.isAnonymous(caller))return #err("forbidden");
    switch(proposal){case null #err("no proposal");case(?p){
      if(p.candidate!=caller)return #err("forbidden");
      if(not live(p)){proposal:=null;return #err("expired")};
      if(roleConflict(caller))return #err("role conflict");
      currentAdmin:=caller;proposal:=null;log(caller,"admin.accepted",0);#ok(true)
    }}
  };
  public shared ({caller}) func cancelAdminProposal():async Result<Bool>{
    if(caller!=currentAdmin)return #err("forbidden");
    switch(proposal){case null #err("no proposal");case(?_){proposal:=null;log(caller,"admin.cancelled",0);#ok(true)}}
  };
  // Visible de l'admin actuel et du candidat uniquement ; null pour tout autre appelant, ou si la proposition a expire.
  public shared query ({caller}) func pendingAdmin():async ?Principal{
    switch(proposal){case(?p){if(live(p) and (caller==currentAdmin or caller==p.candidate))?p.candidate else null};case null null}
  };
  // Consommation de l'appelant dans sa fenetre de 24 h. null pour l'admin (exempte) et pour l'anonyme.
  // Sans fenetre active : writes=0 et resetsAt=0. resetsAt est en nanosecondes Unix.
  public shared query ({caller}) func myUsage():async ?UsageView{
    if(Principal.isAnonymous(caller) or caller==currentAdmin)return null;
    switch(Map.get(usage,Principal.compare,caller)){
      case(?u){if(Time.now()-u.start >= DAY)?{writes=0;writesPerDay=MAX_WRITES_PER_DAY;resetsAt=0} else ?{writes=u.count;writesPerDay=MAX_WRITES_PER_DAY;resetsAt=u.start+DAY}};
      case null ?{writes=0;writesPerDay=MAX_WRITES_PER_DAY;resetsAt=0}}
  };
  // Etat du journal, reserve a l'admin : taille, paliers et nombre d'actions de surete executees journal plein.
  public shared query ({caller}) func journalStatus():async Result<{size:Nat;userCap:Nat;adminCap:Nat;hardCap:Nat;unlogged:Nat}>{
    if(caller!=currentAdmin)return #err("forbidden");
    #ok({size=events.size();userCap=USER_CAP;adminCap=ADMIN_CAP;hardCap=HARD_CAP;unlogged})
  };
  // I8. Filtrage des appels de mise a jour avant execution : arguments trop volumineux et appels anonymes refuses.
  // Les lectures publiques restent ouvertes aux anonymes. Ne s'applique pas aux requetes "query".
  system func inspect({caller:Principal;arg:Blob;msg:{#info:Any;#myAdmin:Any;#countryRule:Any;#setRule:Any;#setAgency:Any;#setSupplier:Any;#createOffer:Any;#editOffer:Any;#submitOffer:Any;#reviewOffer:Any;#publishOffer:Any;#suspendOffer:Any;#publicOffers:Any;#myOffers:Any;#reviewQueue:Any;#requestOffer:Any;#decideRequest:Any;#withdrawRequest:Any;#myRequests:Any;#createPool:Any;#publicPools:Any;#declareIntent:Any;#myIntents:Any;#closeIntents:Any;#submitQuote:Any;#myQuotes:Any;#reviewQuotes:Any;#selectQuote:Any;#cancelPool:Any;#audit:Any;#proposeAdmin:Any;#acceptAdmin:Any;#cancelAdminProposal:Any;#pendingAdmin:Any;#myUsage:Any;#journalStatus:Any;#resumeOffer:Any;#cancelRequest:Any;#requestCancellation:Any}}):Bool{
    if(arg.size() > MAX_ARG_BYTES)return false;
    switch(msg){case(#info _ or #myAdmin _ or #countryRule _ or #publicOffers _ or #publicPools _)true;case _ signed(caller)}
  };
}
