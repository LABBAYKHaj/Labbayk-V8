'use strict';
// LOT 3a : essais qui DOIVENT echouer sur un code fautif (methode de la tranche 2). Chaque faute est introduite dans une copie du service
// Commerce, compilee a part, puis la suite indiquee (parcours, journal plein ou mise a jour depuis le lot 2) est rejouee dessus : elle doit sortir en erreur ET les controles attendus
// doivent etre ceux qui tombent. Aucune copie fautive n'est conservee. node essais/commerce-lot3a-fautif.cjs [--part=i/N]
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const racine=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(racine,'backend/Commerce/src/Commerce.mo'),'utf8');
const E='commerce-lot3a.cjs',JL='commerce-lot3a-journal.cjs',M='commerce-lot3a-maj.cjs',AT='commerce-lot3a-attente.cjs';
const FAUTES=[
 [E,"un versement superieur au reste du accepte","let due = dueOf(r); if (input.amountXaf > due) return #err(#overpaid(due));","let due = dueOf(r); if (false) return #err(#overpaid(due));",["S-9"]],
 [E,"noter et contre-passer un versement ouverts a tout role qui lit les demandes","func asCashier(caller : Principal, s : Seller) : async* ?Error { await* asSeller(caller, s, #decideRequest) };","func asCashier(caller : Principal, s : Seller) : async* ?Error { await* asSeller(caller, s, #readRequests) };",["S-8"]],
 [E,"un versement sans verification de la version du registre des versements","if (versionsOf(r.id).payments != expected) return #err(#stale);   // deux versements simultanes sur le meme reste du : un seul passe\n","",["S-13"]],
 [E,"le rejeu d un versement non reconnu","switch (replay(r.seller, op, key, content)) { case (#same id) return #ok(id); case (#conflict) return #err(#conflict); case (#fresh) {} };\n    if (not active(r)) return #err(#notSold);\n    if (not ensureAtSale<system>(r)) return #err(#unavailable);\n    if (versionsOf(r.id).payments != expected)","if (not active(r)) return #err(#notSold);\n    if (not ensureAtSale<system>(r)) return #err(#unavailable);\n    if (versionsOf(r.id).payments != expected)",["S-11"]],
 [E,"le montant saisi a « Vendu » repris a chaque lecture","if (Array.any(rowsOf(r.id), func(x : PayRow) : Bool { x.p.atSale })) null else ?n };","?n };",["S-6b"]],
 [E,"un montant nul a « Vendu » cree une ligne et un recu","let ?n = r.paidXaf else return null; if (n == 0) return null;","let ?n = r.paidXaf else return null;",["S-7"]],
 [E,"une date et un moyen inventes pour le montant saisi a « Vendu »","atSale = true; paidOn = null; method = null;","atSale = true; paidOn = ?20270101; method = ?#cash;",["S-6"]],
 [E,"une contre-ecriture repetable","    if (x.p.reversedAt != null) return #err(#conflict);\n","",["S-17"]],
 [E,"un versement contre-passe compte encore dans le paye","for (x in rowsOf(r.id).vals()) { if (x.p.reversedAt == null) s += x.p.amountXaf }; s };","for (x in rowsOf(r.id).vals()) { s += x.p.amountXaf }; s };",["S-16"]],
 [E,"contre-passer seul ouvert a tout role qui lit les demandes","switch (await* asCashier(caller, r0.seller)) { case (?e) return #err(e); case null {} };\n    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    if (not active(r)) return #err(#notSold);\n    if (not ensureAtSale<system>(r)) return #err(#unavailable);\n    let rows = rowsOf(r.id);","switch (await* asSeller(caller, r0.seller, #readRequests)) { case (?e) return #err(e); case null {} };\n    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    if (not active(r)) return #err(#notSold);\n    if (not ensureAtSale<system>(r)) return #err(#unavailable);\n    let rows = rowsOf(r.id);",["S-15"]],
 [E,"un recu contre-passe verifie comme valide","#ok({receipt; at = x.p.at; reversed = x.p.reversedAt != null}) };","#ok({receipt; at = x.p.at; reversed = false}) };",["S-18"]],
 [E,"les etats des pieces rendus sans le droit de lire les dossiers","docs = if canFiles ?docsOf(r, plan) else null;","docs = ?docsOf(r, plan);",["S-23"]],
 [E,"l etat d une piece ouvert a tout role qui lit les demandes","switch (await* asSeller(caller, r0.seller, #verifyDoc))","switch (await* asSeller(caller, r0.seller, #readRequests))",["S-21"]],
 [E,"cocher une case ouvert a tout role qui lit les demandes","switch (await* asSeller(caller, r0.seller, #manageTasks)) { case (?e) return #err(e); case null {} };\n    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    if (not active(r)) return #err(#notSold);\n    if (not Array.any(planOf(r.offer).steps","switch (await* asSeller(caller, r0.seller, #readRequests)) { case (?e) return #err(e); case null {} };\n    let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);\n    if (not active(r)) return #err(#notSold);\n    if (not Array.any(planOf(r.offer).steps",["S-24"]],
 [E,"une chambre non publiee montree au pelerin","if (s.published) beds := Array.concat(beds,","if (true) beds := Array.concat(beds,",["S-38", "S-40"]],
 [E,"une chambre modifiee reste publiee sans relecture","{m with name; beds; published = false; version = m.version + 1; updatedAt = Time.now()});","{m with name; beds; version = m.version + 1; updatedAt = Time.now()});",["S-40"]],
 [E,"publier sans verifier que l etat a ete relu","    if (setVersionOf(offer, hotel) != expected) return #err(#stale);   // on ne publie jamais un etat que le vendeur n'a pas relu\n","",["S-38"]],
 [E,"un lit deja occupe attribue une seconde fois","    if (Array.any(occ, func(o : Occ) : Bool { o.bed == bed and not (o.reservation == r.id and o.traveler == traveler) })) return #err(#bedTaken);\n","",["S-33"]],
 [E,"une chambre plus grande que le type vendu acceptee","if (not typeOk(m.beds, after)) return #err(#roomType); if (not genderOk(m.beds, after)) return #err(#mixedRoom);","if (not genderOk(m.beds, after)) return #err(#mixedRoom);",["S-34"]],
 [E,"un homme et une femme non maries loges ensemble","if (not typeOk(m.beds, after)) return #err(#roomType); if (not genderOk(m.beds, after)) return #err(#mixedRoom);","if (not typeOk(m.beds, after)) return #err(#roomType);",["S-35"]],
 [E,"l exception du couple accordee sans designation","beds == 2 and occ.size() == 2 and occ[0].reservation == occ[1].reservation and isCouple(occ[0].reservation, occ[0].traveler, occ[1].traveler) };","beds == 2 and occ.size() == 2 and occ[0].reservation == occ[1].reservation };",["S-45"]],
 [E,"une affectation sans verification de la version du placement","let cur = placeOf(r.id, traveler, m.hotel); if (cur.version != placement) return #err(#stale);","let cur = placeOf(r.id, traveler, m.hotel);",["S-36"]],
 [E,"un deplacement qui ne libere pas le lit de depart","    if (cur.room != null and cur.room != ?room) ignore release(r.id, traveler, m.hotel);   // la chambre de depart change de version\n","",["S-37"]],
 [E,"une vente annulee dont les voyageurs gardent leurs lits","    if (r.status == #sold) vacate(r, caller);   // lot 3a : vente annulee, ses voyageurs quittent leurs chambres\n","",["S-53"]],
 [E,"un versement note sur une vente annulee ou une simple demande","if (not active(r)) return #err(#notSold);\n    if (not ensureAtSale<system>(r)) return #err(#unavailable);\n    if (versionsOf(r.id).payments != expected) return #err(#stale);   // deux","if (not ensureAtSale<system>(r)) return #err(#unavailable);\n    if (versionsOf(r.id).payments != expected) return #err(#stale);   // deux",["S-54", "S-55"]],
 [E,"un couple modifie alors qu un de ses membres a un lit","if (setting(\"couples.lockOnBed\") == 1 and Array.any(changed,","if (false and Array.any(changed,",["S-42","S-45","S-52b"]],
 [E,"interrupteur a 0 : un couple retire alors qu il partage une chambre","    if (not roomsStillOk(r)) { Map.add(coupleRows, Nat.compare, r.id, before); return #err(#mixedRoom) };\n","",["S-43"]],
 [E,"le dossier de suivi d un autre pelerin lisible","if (acc != r.account) return #err(#notFound); #ok(r) };   // jamais le dossier d'un autre compte\n  func samePair","#ok(r) };\n  func samePair",["S-6c", "S-27"]],
 [E,"le dossier du vendeur rendu sans le droit de lire les demandes","switch y5 { case (#no e) return #err(e); case (#registry)","switch y5 { case (#no _) {}; case (#registry)",["S-6c"]],
 [E,"le tableau de bord ouvert a tout inscrit","func dashboard(seller : Seller) : async TrackResult<Dashboard> {\n    switch (await* asSeller(caller, seller, #readRequests)) { case (?e) return #err(e); case null {} };","func dashboard(seller : Seller) : async TrackResult<Dashboard> {\n    if (anon(caller)) return #err(#unauthenticated);",["S-48"]],
 [E,"le stock d une paire d hotels donne en somme","available := switch available { case (?m) ?(if (n < m) n else m); case null ?n } };\n      all := Array.concat(all, [{offer = o.id;","available := switch available { case (?m) ?(m + n); case null ?n } };\n      all := Array.concat(all, [{offer = o.id;",["S-49"]],
 [E,"« pret au depart » accorde sans paiement complet","ready = active(r) and paymentComplete and validated == docsTotal","ready = active(r) and validated == docsTotal",["S-46"]],
 [E,"le plafond de versements par reservation non applique","    if (activePayments(r.id) >= setting(\"payments.perReservation\")) return #err(#limit);\n","",["S-19"]],
 [E,"le plafond de contre-ecritures non applique","    if (reversals(r.id) >= setting(\"payments.reversalsPerReservation\")) return #err(#limit);\n","",["S-20"]],
 [E,"le plan de l offre suit le modele au lieu d etre copie a la premiere vente","Map.add(offerPlans, Nat.compare, offer, p); p } else","p } else",["S-5"]],
 [E,"le modele du plan reglable par tout inscrit","switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };\n    if (modelPlan.version != expected) return #err(#stale);","if (anon(caller)) return #err(#unauthenticated);\n    if (modelPlan.version != expected) return #err(#stale);",["S-1"]],
 [E,"l etat du suivi ouvert a tout inscrit","func trackStatus() : async TrackResult<TrackStatus> {\n    switch (await* asAdmin(caller)) { case (?e) return #err(e); case null {} };","func trackStatus() : async TrackResult<TrackStatus> {\n    if (anon(caller)) return #err(#unauthenticated);",["S-51"]],
 [E,"liberer un lit sans verification de la version du placement","    if (cur.version != placement) return #err(#stale);\n    ignore release(reservation, traveler, hotel);","    ignore release(reservation, traveler, hotel);",["S-44"]],
 [E,"retirer une chambre occupee","if (occOf(room).size() > 0) return #err(#invalid(\"occupied\"));   // chambre vide seulement","",["S-41"]],
 [E,"regler une chambre sans reverifier la separation","if (not typeOk(beds, occ)) return #err(#roomType); if (not genderOk(beds, occ)) return #err(#mixedRoom);","if (not typeOk(beds, occ)) return #err(#roomType);",["S-41b"]],
 [E,"affecter un lit ouvert a tout role qui lit les demandes","switch (await* asSeller(caller, o0.seller, #manageTasks)) { case (?e) return #err(e); case null {} };\n    let ?m = Map.get(rooms, Nat.compare, room) else return #err(#notFound); #ok((m, o0.seller)) };","switch (await* asSeller(caller, o0.seller, #readRequests)) { case (?e) return #err(e); case null {} };\n    let ?m = Map.get(rooms, Nat.compare, room) else return #err(#notFound); #ok((m, o0.seller)) };",["S-31"]],
 [E,"un lit attribue a la reservation d une autre offre ou d un autre vendeur","    if (r.seller != seller or r.offer != m.offer) return #err(#notFound);   // jamais la reservation d'un autre vendeur ni d'une autre offre\n","",["S-31b"]],
 [E,"publier les chambres d un hotel etranger a l offre","    if (not Array.any(o0.lines, func(l : Line) : Bool { l.hotel == hotel })) return #err(#invalid(\"hotel\"));   // seulement un hotel de cette offre : aucune ligne creee pour un numero quelconque\n","",["S-38b"]],
 [JL,"un versement accepte sans trace possible","    if (trackMust >= MAX_TRACK_MUST) { trackUnlogged += 1; unlogged += 1; return #err(#unavailable) };   // A15 : un versement exige sa trace ; sinon rien ne change\n","",["J3-3"]],
 [JL,"un refus de versement faute de trace non compte pour l alerte","if (trackMust >= MAX_TRACK_MUST) { trackUnlogged += 1; unlogged += 1; return #err(#unavailable) };   // A15 : un versement","if (trackMust >= MAX_TRACK_MUST) { return #err(#unavailable) };   // A15 : un versement",["J3-3"]],
 [JL,"une contre-ecriture acceptee sans trace possible","if (not tMust(caller, \"payment.reversed\", payment)) return #err(#unavailable);","ignore tMust(caller, \"payment.reversed\", payment);",["J3-4"]],
 [M,"le montant repris d une vente anterieure date du jour de la lecture","let at : Time = switch (r.soldAt) { case (?t) t; case null Time.now() }; let id = nextPayment;","let at : Time = Time.now(); let id = nextPayment;",["M-4"]],
 [M,"une vente anterieure annulee perd son versement","if (r.soldAt == null) return null; let ?n = r.paidXaf else return null;","if (r.status != #sold) return null; let ?n = r.paidXaf else return null;",["M-6"]],
 [E,"le verrou des couples ne regarde que le premier membre de la paire","func(c : Couple) : Bool { hasBed(r, c.a) or hasBed(r, c.b) })) return #err(#bedAssigned);","func(c : Couple) : Bool { hasBed(r, c.a) })) return #err(#bedAssigned);",["S-52b"]],
 [E,"le verrou des couples bloque aussi les paires dont personne n a de lit","== 1 and Array.any(changed, func(c : Couple)","== 1 and Array.any(Array.concat(before, couples), func(c : Couple)",["S-52b"]],
 [E,"le verrou des couples ne regarde que le premier hotel","func hasBed(r : Reservation, traveler : Nat) : Bool { Array.any(r.hotels, func(h : HotelId) : Bool { placeOf(r.id, traveler, h).room != null }) };","func hasBed(r : Reservation, traveler : Nat) : Bool { r.hotels.size() > 0 and placeOf(r.id, traveler, r.hotels[0]).room != null };",["S-52b"]],
 [E,"l interrupteur du proprietaire ignore : le verrou reste applique a 0","if (setting(\"couples.lockOnBed\") == 1 and","if (true and",["S-43"]],
 [AT,"les cinq accords du dossier du vendeur juges un par un, pendant les attentes","          let d1 = await f1; let d2 = await f2; let d3 = await f3; let d4 = await f4; let d5 = await f5;\n          let y1 = yes(d1); let y2 = yes(d2); let y3 = yes(d3); let y4 = yes(d4); let y5 = yes(d5);\n","          let y1 = yes(await f1); let y2 = yes(await f2); let y3 = yes(await f3); let y4 = yes(await f4); let y5 = yes(await f5);\n",["W3-3", "W3-4"]],
 [AT,"un accord echu du dossier du vendeur traite comme un simple refus de ce droit","if (y1 == #registry or y2 == #registry or y3 == #registry or y4 == #registry) { registryFailures += 1; return #err(#registry) };","",["W3-3", "W3-4"]],
 [AT,"un versement qui se fie a la reservation lue AVANT l attente du registre","let ?r = Map.get(reservations, Nat.compare, reservation) else return #err(#notFound);   // relu apres l'attente\n    // Rejeu","let r = r0;\n    // Rejeu",["W3-7"]],
 [E,"T5 : l avancement du pelerin compte ses lits attribues dans une chambre non publiee","progress = progressOf(r, plan, true); couplesVersion","progress = progressOf(r, plan, false); couplesVersion",["S-37b", "S-46b"]],
];
// Chaque ouvrier compile une copie fautive puis rejoue aussitot sa suite, avec son propre serveur PocketIC et ses propres dossiers
// temporaires : plusieurs fautes avancent en meme temps (autant que de processeurs, 4 au plus). Aucun cas n'est retire ; les
// resultats sont affiches dans l'ordre des fautes. Mesure : la duree totale est donnee a la fin.
// Une suite peut aussi s'arreter sur une preparation impossible (code 2) : la faute est detectee si les controles attendus sont tombes avant.
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'commerce-lot3a-fautif-'));let ko=0;
const compiler=n=>new Promise(res=>{const av=[].concat(FAUTES[n][2]),ap=[].concat(FAUTES[n][3]);let fautif=src;
 for(let i=0;i<av.length;i++){if(src.split(av[i]).length!==2)return res('texte a remplacer introuvable ou multiple');fautif=fautif.replace(av[i],ap[i])}
 const d=path.join(tmp,String(n+1));fs.mkdirSync(d);fs.writeFileSync(path.join(d,'Commerce.mo'),fautif);
 cp.execFile(process.execPath,[path.join(racine,'backend/build.cjs'),'Commerce',path.join(d,'Commerce.mo'),d],{encoding:'utf8'},(e,o,se)=>res(e?'la copie fautive ne compile pas\n'+se:null))});
// La bibliotheque PocketIC partage un serveur entre les processus qui ont le meme parent : chaque suite est donc lancee par un
// processus relais qui lui est propre, pour avoir son serveur a elle et ne pas arreter celui d'une autre.
const RELAIS="const r=require('node:child_process').spawnSync(process.execPath,process.argv.slice(1),{stdio:'inherit'});process.exit(r.status==null?3:r.status)";
const rejouer=n=>new Promise(res=>{const d=path.join(tmp,String(n+1));
 cp.execFile(process.execPath,['-e',RELAIS,path.join(__dirname,FAUTES[n][0]),'--wasm='+path.join(d,'Commerce.wasm'),'--src='+path.join(d,'Commerce.mo')],{encoding:'utf8',maxBuffer:1<<26},(e,o)=>res({status:e?(typeof e.code==='number'?e.code:-1):0,stdout:o||''}))});
// --part=i/N : ne rejouer que les fautes dont le rang (a partir de 0) vaut i-1 modulo N. Les N parts, ensemble, rejouent chaque faute
// exactement une fois : c'est ce que fait la verification GitHub (trois travaux), pour rester loin de la limite de duree d'un travail.
// Sans l'option, toutes les fautes sont rejouees. Les numeros affiches restent ceux de la liste complete.
const part=(a=>{if(!a)return null;const m=/^--part=(\d+)\/(\d+)$/.exec(a);if(!m||+m[2]<1||+m[1]<1||+m[1]>+m[2]){console.error('option --part invalide : '+a);process.exit(3)}return [+m[1],+m[2]]})(process.argv.find(x=>x.startsWith('--part')));
const choisies=FAUTES.map((_,n)=>n).filter(n=>!part||n%part[1]===part[0]-1);
(async()=>{
 const debut=Date.now(),erreurs=new Array(FAUTES.length),rendus=new Array(FAUTES.length);let suivant=0;
 const ouvrier=async()=>{while(suivant<choisies.length){const n=choisies[suivant++];erreurs[n]=await compiler(n);if(!erreurs[n])rendus[n]=await rejouer(n)}};
 await Promise.all(Array.from({length:Math.max(1,Math.min(4,os.cpus().length))},ouvrier));
 for(const n of choisies){const [suite,nom,,,attendus]=FAUTES[n];const tete='faute '+(n+1)+' ('+suite.replace('.cjs','')+') — '+nom+' : ';
  if(erreurs[n]){ko++;console.log('FAIL '+tete+erreurs[n]);continue}
  const r=rendus[n];
  const tombes=(r.stdout.match(/^FAIL (\S+)/gm)||[]).map(x=>x.slice(5));
  const bon=(r.status===1||r.status===2)&&attendus.every(a=>tombes.includes(a));if(!bon)ko++;
  console.log((bon?'PASS ':'FAIL ')+tete+'code de sortie '+r.status+', controles tombes '+(tombes.join(', ')||'aucun')+' (attendus au moins '+attendus.join(', ')+')')}
 fs.rmSync(tmp,{recursive:true,force:true});
 console.log('Duree : '+Math.round((Date.now()-debut)/1000)+' s.');
 if(part)console.log('Part '+part[0]+'/'+part[1]+' : '+choisies.length+' fautes rejouees sur '+FAUTES.length+' (numeros '+choisies.map(n=>n+1).join(', ')+').');
 console.log(ko?ko+' faute(s) non detectee(s)':'Les '+choisies.length+' fautes introduites'+(part?' de cette part':'')+' sont toutes detectees.');process.exitCode=ko?1:0;
})();
