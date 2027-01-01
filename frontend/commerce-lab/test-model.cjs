// Vérifications du modèle et des fonctions de rendu dans une VM Node, sans DOM navigateur.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const dom=new Map();
const doc={
 getElementById(id){if(!dom.has(id))dom.set(id,{innerHTML:'',textContent:'',showModal(){},close(){}});return dom.get(id)},
 addEventListener(type,fn){if(type==="visibilitychange")this.onVisibility=fn; if(type==="submit"||type==="change"||type==="input")this[type]=fn}
};
const context=vm.createContext({document:doc,console,performance:{timeOrigin:0,now:()=>0}});
vm.runInContext(script,context);
const run=expression=>vm.runInContext(expression,context);
let count=0;
function test(name,fn){fn();console.log('OK '+name);count++}
test('Paire, minimum exact',()=>assert.equal(run('available(offer(1),offer(1).options[0])'),3));
test('Places indépendantes',()=>{run('offer(1).places[2]=0');assert.equal(run('offer(1).places[1]'),10);assert.equal(run('available(offer(1),offer(1).options[0])'),0);assert.equal(run('isFull(offer(1))'),true);run('offer(1).places[2]=3')});
test('Sans compteur',()=>assert.equal(run('available(offer(3),offer(3).options[0])'),null));
test('Tarifs en fonction des lits',()=>assert.equal(run('total(offer(2).options[0].rates[0])-total(offer(2).options[0].rates[1])'),140000));
test('Prix et détail masqués dans la vue publique',()=>{run('model.settings.prices=false');const h=run('catalog()');assert.match(h,/Prix masqué/);assert.doesNotMatch(h,/FCFA|Détail tarifaire/);run('model.settings.prices=true')});
test('Visite fermée, visiteur refusé',()=>{run('model.settings.browse=false; role="visitor"');assert.match(run('catalog()'),/Inscrivez-vous/);assert.doesNotMatch(run('catalog()'),/Hajj · séjour complet/)});
test('Visite fermée, compte fictif inscrit autorisé',()=>{run('role="member"');assert.match(run('catalog()'),/Hajj · séjour complet/);run('model.settings.browse=true')});
test('Agence publique suspendue invisible',()=>{run('agency(1).active=false');assert.equal(run('readable(offer(1))'),false);assert.doesNotMatch(run('catalog()'),/Hajj · séjour complet/);run('agency(1).active=true')});
test('Agrément Hajj perdu',()=>{run('agency(1).approved=false');assert.equal(run('readable(offer(1))'),false);run('agency(1).approved=true')});
test('Labbayk Travel ne vend pas de Hajj',()=>{assert.equal(run('agency(2).approved'),false)});
test('Offre bloquée invisible',()=>{run('offer(2).status="blocked"');assert.equal(run('readable(offer(2))'),false);run('offer(2).status="published"')});
test('Vue agence isolée',()=>{run('role="agency"');assert.match(run('offers()'),/Hajj · séjour complet/);assert.doesNotMatch(run('offers()'),/Omra · séjour/)});
test('Suspension simple limite les actions affichées',()=>{run('agency(1).active=false');const h=run('offers()');assert.match(h,/Retirer/);assert.doesNotMatch(h,/Créer une offre|Gérer les places|Publier/);run('agency(1).active=true')});
test('Filtre propriétaire',()=>{run('offer(2).status="blocked";adminFilter="blocked";role="admin"');const h=run('admin()');assert.match(h,/Omra · séjour/);assert.doesNotMatch(h,/Hajj · séjour complet/);run('offer(2).status="published"')});
test('Échappement du texte',()=>assert.equal(run('esc("<script>&")'),'&lt;script&gt;&amp;'));
test('CSP sans réseau ni envoi de formulaire',()=>{assert.match(html,/connect-src 'none'/);assert.match(html,/form-action 'none'/);assert.doesNotMatch(script,/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(/)});
test('Description, dates, libellé et acompte, sans détail tarifaire vide',()=>{
 run('role="visitor";model.settings.prices=true');
 const h=run('catalog()');assert.match(h,/Départ le .*01\/03\/2028/);assert.match(h,/Retour le .*18\/03\/2028/);assert.match(h,/Acompte de 300.000 FCFA/);
 assert.match(h,/Chambre au choix/);assert.match(h,/Hébergement et transport inclus/);
 assert.doesNotMatch(h.split('Visa Omra').pop(),/Détail tarifaire|Acompte de|Départ le/);
});
test('Texte de service échappé et montant supprimé si le prix est masqué',()=>{
 const h=run(`(()=>{const o=publicOfferProjection(offer(1));o.about="<b>texte</b>";o.options[0].optionLabel="<i>choix</i>";o.pricesShown=false;return offerFacts(o)+publicOptionView(o,o.options[0])})()`);
 assert.match(h,/&lt;b&gt;/);assert.match(h,/&lt;i&gt;/);assert.doesNotMatch(h,/<b>|<i>|FCFA|Acompte|Détail tarifaire/);
});
test('Publication sans place signalée, prestation sans hôtel non concernée',()=>{
 run('role="agency";offer(1).status="draft";offer(1).places[2]=0');
 assert.match(run('offers()'),/apparaîtra comme « Complet »/);
 run('offer(1).places[2]=3');assert.doesNotMatch(run('offers()'),/apparaîtra comme/);
 run('offer(1).status="suspended"');assert.match(run('offers()'),/Reprendre/);assert.doesNotMatch(run('offers()'),/Publier/);
 run('offer(1).status="published";offer(3).status="draft"');assert.equal(run('publicationWarning(offer(3))'),'');run('offer(3).status="published"');
});
test('Offre bloquée figée et retrait minimal sur une agence suspendue',()=>{
 run('role="agency";offer(1).status="blocked"');
 assert.doesNotMatch(run('offers()'),/Gérer les places|Reprendre|Publier|Retirer/);
 run('offer(1).status="published";agency(1).active=false');
 assert.doesNotMatch(run('offers()'),/Forfait|Hôtel Azur|Les deux villes|Gérer les places/);
 assert.match(run('offers()'),/Retirer/);run('agency(1).active=true');
});
test('Horloge initialisée au premier now(), échéance stable dès la première lecture',()=>{
 const previous=context.performance, reads=[];
 let origin=-1;
 context.performance={
  get timeOrigin(){reads.push('timeOrigin');return origin},
  now(){reads.push('now');origin=1798718400000;return 5}
 };
 try{
  assert.equal(run('nowNs()'),1798718400005000000n);
  assert.equal(run('nowNs()'),1798718400005000000n);
  assert.deepEqual(reads,['now','timeOrigin','now','timeOrigin']);
 }finally{context.performance=previous}
});
test('Première lecture après hello, rappel avant échéance, limite exacte à 60 s',()=>{
 run(`role="member";known.clear();session=null;model.settings.browse=false;model.settings.prices=false;
 let time=100000, timer, delay, calls=0;
 globalThis.performance.now=()=>time;
 Date.now=()=>time;
 const initialHello=helloReply;
 helloReply=()=>{calls++;return initialHello()};
 globalThis.setTimeout=(fn,ms)=>{timer=fn;delay=ms;return 1};
 globalThis.clearTimeout=()=>{timer=null};
 `);
 assert.equal(run('"browseClosed" in publicOffersReply().err'),true);
 assert.match(run('catalog()'),/FCFA/);assert.equal(run('calls'),1);assert.equal(run('delay'),55000);
 run('time+=delay;timer()');assert.equal(run('calls'),2);assert.equal(run('delay'),5000);
 assert.equal(run('session.until'),160000000000n);
 run('time+=delay');assert.equal(run('"browseClosed" in publicOffersReply().err'),true);
 run('timer()');assert.equal(run('calls'),3);assert.equal(run('session.until'),220000000000n);assert.match(run('$("view").innerHTML'),/FCFA/);
});
test('Avance de deux minutes du téléphone, pas de nouvel appel prématuré',()=>{
 run('Date.now=()=>time+120000;calls=0;time+=1000');
 assert.match(run('catalog()'),/FCFA/);
 assert.equal(run('calls'),0);
 assert.equal(run('delay'),54000);
});
test('Recul de deux minutes, la même réponse ne prolonge pas la reconnaissance',()=>{
 run('Date.now=()=>time-120000;time+=54000;timer()');
 assert.equal(run('delay'),5000);
 run('time+=5000');
 assert.ok(run('"browseClosed" in publicOffersReply().err'));
 run('timer()');
 assert.equal(run('session.until'),280000000000n);
});
test('Retour visible après expiration, nouvelle lecture ou indisponibilité',()=>{
 run('document.hidden=true;document.onVisibility();time+=65000;calls=0');
 assert.equal(run('timer'),null);
 run('document.hidden=false;document.onVisibility()');
 assert.equal(run('calls'),1);
 assert.match(run('$("view").innerHTML'),/FCFA/);
 run('document.hidden=true;document.onVisibility();time+=65000;model.settings.registryFresh=false;document.hidden=false;document.onVisibility()');
 assert.doesNotMatch(run('$("view").innerHTML'),/FCFA|<article|Inscrivez-vous/);
 assert.equal(run('timer'),null);
 run('Date.now=()=>time;model.settings.registryFresh=true;document.onVisibility()');
});
test('Perte de reconnaissance avec visite fermée ou prix masqués, rappel unique',()=>{
 run('known.clear();calls=0');assert.match(run('catalog()'),/FCFA/);assert.equal(run('calls'),1);
 run('known.clear();calls=0;model.settings.browse=true');assert.match(run('catalog()'),/FCFA/);assert.equal(run('calls'),1);
 run('known.clear();calls=0;model.settings.browse=false');assert.ok(run('readAsViewer(()=>publicHotelReply(1n)).ok'));assert.equal(run('calls'),1);
});
test('Refus persistant sans inscription proposée, aucun ancien tarif, aucun rappel infini',()=>{
 run('const realList=publicOffersReply;publicOffersReply=()=>({err:{browseClosed:null}});calls=0;render()');
 const h=run('$("view").innerHTML');assert.match(h,/temporairement indisponible/);assert.doesNotMatch(h,/Inscrivez-vous|FCFA|<article/);assert.equal(run('calls'),1);assert.equal(run('timer'),null);
 run('publicOffersReply=realList;known.clear();helloReply=()=>({ok:{account:[],admin:false,validUntil:999900000000n}})');
 assert.doesNotMatch(run('catalog()'),/Inscrivez-vous|FCFA|<article/);
 run('role="visitor";calls=0');assert.match(run('catalog()'),/Inscrivez-vous/);assert.equal(run('calls'),0);
});

// Données fictives du lot 2. Simuler les éditions de l’offre sans réseau.
run(`helloReply=initialHello;known.clear();session=null;role="visitor";
 model.settings.browse=false;model.settings.registryFresh=true;
 const sample={code:"LBK-TEST",status:"reserved",seller:1,offer:1,option:1,account:1n,
  sellerName:"Agence fictive",offerTitle:"Offre fictive",createdAt:"2027-01-01",version:1,
  travelers:[{name:"Fictif",gender:"Homme"}],hotels:[1,2],hotelNames:["A","B"],
  paymentInfo:"Test",totalXaf:100,unitPriceXaf:100,placesCheckAt:null,
  claim:{at:"2027-01-02",text:"Message confidentiel"}};
 bookingLab.rows.push(sample);`);
test('Visite fermée, seuls état et effectif sortent du modèle',()=>{
 assert.deepEqual(JSON.parse(run('JSON.stringify(verifyCode(sample.code))')),{status:"reserved",travelers:1});
 const h=run('showVerified(sample.code);$("checkResult").innerHTML');
 assert.match(h,/Réservé.*1 voyageur/);assert.doesNotMatch(h,/fictive|undefined|null/);
});
test('Visite ouverte puis inconnue, retrait des deux noms dès la seconde réponse',()=>{
 run('model.settings.browse=true;showVerified(sample.code)');
 assert.match(run('$("checkResult").innerHTML'),/Offre fictive.*Agence fictive/);
 run('model.settings.registryFresh=false;showVerified(sample.code)');
 assert.match(run('$("checkResult").innerHTML'),/Réservé.*1 voyageur/);
 assert.doesNotMatch(run('$("checkResult").innerHTML'),/fictive/);
});
run('model.settings.registryFresh=true;model.settings.browse=false');
test('Visite fermée, compte sans reconnaissance puis reconnu et expiré',()=>{
 run('role="member";known.clear()');
 assert.equal(run('verifyCode(sample.code).offerTitle'),undefined);
 assert.equal(run('helloReply();verifyCode(sample.code).offerTitle'),'Offre fictive');
 assert.equal(run('time+=60000;verifyCode(sample.code).sellerName'),undefined);
});
test('Réclamation datée pour le vendeur, texte réservé au titulaire et au propriétaire',()=>{
 run('role="agency"');
 for(const h of [run('ticketCard(sample)'),run('showDetails(sample);$("dialogBody").innerHTML')]){
  assert.match(h,/Réclamation ouverte[^]*02\/01\/2027/);
  assert.doesNotMatch(h,/Message confidentiel/);
 }
 assert.match(run('role="member";showDetails(sample);$("dialogBody").innerHTML'),/Message confidentiel/);
});
test('Hôtel retiré puis remis à 9, seul le second est recrédité, signal daté pour l’agence',()=>{
 run('role="agency";const stockOffer=offer(1);stockOffer.places[1]=10;stockOffer.places[2]=3');
 assert.equal(run('changeBooking(sample,1,"sell",{paid:0})'),"");
 run(`stockOffer.options[0].hotels=[2];delete stockOffer.places[1];
  stockOffer.options[0].hotels=[1,2];stockOffer.places[1]=9;`);
 assert.equal(run('changeBooking(sample,2,"cancel",{reason:"Essai"})'),"");
 assert.equal(run('stockOffer.places[1]'),9);assert.equal(run('stockOffer.places[2]'),3);
 assert.ok(run('sample.placesCheckAt'));
 assert.match(run('ticketCard(sample)'),/Places à vérifier/);
 assert.match(run('showDetails(sample);$("dialogBody").innerHTML'),/Places à vérifier/);
 assert.doesNotMatch(run('role="member";ticketCard(sample)'),/Places à vérifier/);
 assert.ok(run('changeBooking(sample,2,"cancel",{reason:"Rejeu"})'));
 assert.equal(run('stockOffer.places[2]'),3);
});
test('Nouveau débit après retour, simple réglage du stock et restitution normale sans signal',()=>{
 run('role="agency";stockOffer.places[1]=9;stockOffer.places[2]=3;const nextSale={...sample,status:"reserved",soldAt:null,cancelledAt:null,version:1,placesCheckAt:null}');
 assert.equal(run('changeBooking(nextSale,1,"sell",{paid:0})'),"");
 run('stockOffer.places[1]=6');
 assert.equal(run('changeBooking(nextSale,2,"cancel",{reason:"Essai"})'),"");
 assert.equal(run('stockOffer.places[1]'),7);assert.equal(run('stockOffer.places[2]'),3);
 assert.equal(run('nextSale.placesCheckAt'),null);
 assert.doesNotMatch(run('ticketCard(nextSale)'),/Places à vérifier/);
});

// Derniers gestionnaires enregistrés par le module de réservation, sur DOM fictif.
run(`role="agency";model.settings.registryFresh=true;time=86399000;
 const submitPayment=(value,version=bookingLab.methodVersion[sellerId()])=>{
  document.submit({preventDefault(){},target:{id:"methodsForm",isConnected:true,
   dataset:{seller:String(sellerId()),version:String(version)},elements:{methods:{value}}}});
  return $("flash").textContent;
 };
 const setLimit=value=>document.change({target:{id:"paymentLimit",value:String(value),validity:{valid:value>=1&&value<=100}}});`);
test('Paiement, cinq changements puis refus sans écriture ni alerte',()=>{
 run('for(let i=1;i<=5;i++)submitPayment("Fictif "+i);const traceCount=bookingLab.audit.length');
 assert.match(run('submitPayment("sixième")'),/Plafond/);
 assert.ok(run('bookingLab.payment[1]==="Fictif 5"&&bookingLab.methodVersion[1]===6&&bookingLab.audit.length===traceCount&&!bookingLab.alert'));
});
test('Autre vendeur indépendant et réouverture à minuit UTC',()=>{
 assert.match(run('role="travel";submitPayment("Autre")'),/enregistrées/);
 assert.match(run('role="agency";time+=1000;submitPayment("Jour suivant")'),/enregistrées/);
 assert.equal(run('bookingLab.payment[2]'),"Autre");
});
test('Plafond réglable par le propriétaire, sans effacer les changements du jour',()=>{
 run('setLimit(1)');assert.equal(run('bookingLab.paymentLimit'),5);
 run('role="admin";setLimit(100);setLimit(101)');assert.equal(run('bookingLab.paymentLimit'),100);
 run('setLimit(1);setLimit(0)');assert.equal(run('bookingLab.paymentLimit'),1);
 assert.match(run('role="agency";submitPayment("Trop")'),/Plafond/);
 assert.match(run('role="admin";settings()'),/id="paymentLimit"[^>]*value="1"/);
});
test('Journal plein et version périmée ne consomment aucun changement',()=>{
 run('time+=86400000;bookingLab.full=true;setLimit(7)');
 assert.equal(run('bookingLab.paymentLimit'),1);
 assert.match(run('role="agency";submitPayment("Refus")'),/Journal plein/);
 assert.match(run('bookingLab.full=false;submitPayment("Périmé",1)'),/Relisez/);
 assert.match(run('submitPayment("Fictif accepté")'),/enregistrées/);
 assert.match(run('submitPayment("En trop")'),/Plafond/);
 assert.doesNotMatch(run('JSON.stringify(bookingLab.audit)'),/Fictif accepté|Refus|Périmé/);
});
// Même unité que Text.size() côté Commerce, sans dépendre du navigateur.
test('Réservation Unicode, limites du nom, du contact et de la note sans troncature',()=>{
 let seq=0;
 const inputs=[];
 const formDoc={...doc,addEventListener(type,fn){if(type==="input")inputs.push(fn)}};
 const isolated=vm.createContext({
  document:formDoc, console, performance:{timeOrigin:0,now:()=>0},
  FormData:class {constructor(form){return new Map(Object.entries(form.values))}},
  crypto:{getRandomValues:bytes=>bytes.fill(++seq)}
 });
 vm.runInContext(script,isolated);
 const evaluate=source=>vm.runInContext(source,isolated);
 evaluate(`role="member";
  const chosen=offer(1), option=chosen.options[0];
  const form={dataset:{id:"1",option:String(option.id),version:String(offerVersion(chosen)),request:"unicode"},
   elements:{rate:{selectedOptions:[{dataset:{price:String(total(option.rates[0]))}}]}},
   values:{rate:"0",party:"2",couples:"0",name0:"مسافر",name1:"𐍈".repeat(80),
    gender0:"Homme",gender1:"Femme",contact:"𐍈".repeat(40),note:"𐍈".repeat(500)}};
 `);
 for(const field of ["name1","contact","note"]){
  const values=evaluate("form.values");
  const initial=values[field];
  const target={form:{id:"bookForm"},name:field,value:initial+"ع",setCustomValidity(msg){this.error=msg}};
  for(const input of inputs)input({target});
  assert.ok(target.error,field);
  target.value=initial;
  for(const input of inputs)input({target});
  assert.equal(target.error,"");
  values[field]+="ع";
  assert.ok(evaluate("createBooking(form).error"),field);
  assert.ok(evaluate("!bookingLab.rows.length && !bookingLab.keys.size"));
  values[field]=initial;
 }
 const saved=evaluate("createBooking(form).booking");
 assert.equal(saved.travelers[1].name,"𐍈".repeat(80));
 assert.equal(saved.contact,"𐍈".repeat(40));
 assert.equal(saved.note,"𐍈".repeat(500));
 assert.equal(evaluate("createBooking(form).booking"),saved);
});

// Les motifs partagent le nom « reason » mais pas le même plafond.
function checkInput(id,op,name,limit){
 const field={form:{id,dataset:{op}},name,value:"𐍈".repeat(limit)+"ع",setCustomValidity(msg){this.error=msg}};
 doc.input({target:field});
 assert.ok(field.error,name);
 field.value="𐍈".repeat(limit);
 doc.input({target:field});
 assert.equal(field.error,"");
}
for(const [op,name,limit,key] of [
 ["declare","ref",80,"paymentRef"],["claim","reason",1000,"claim"],["cancel","reason",300,"cancelReason"]
]){
 test("Réservation "+op+" : limite Unicode et refus sans changement de version",()=>{
  const b=run('role="member";({...sample,status:"reserved",claim:null,version:1})');
  const value="𐍈".repeat(limit);
  const change=run("changeBooking");
  assert.ok(change(b,1,op,{[name]:value+"ع"}));
  assert.equal(b.version,1);
  assert.equal(b.status,"reserved");
  assert.equal(change(b,1,op,{[name]:value}),"");
  assert.equal(b.version,2);
  assert.equal(op==="claim"?b.claim.text:b[key],value);
  checkInput("changeBooking",op,name,limit);
 });
}
for(const [id,name,limit] of [
 ["hotelForm","name",100],["blockForm","reason",300],["offerForm","title",120],
 ["offerForm","about",4000],["offerForm","optionLabel",120],["methodsForm","methods",500]
]){
 test(id+" : limite Unicode de "+name,()=>checkInput(id,"",name,limit));
}
test("Modalités trop longues : aucune trace ni consommation du quota",()=>{
 run('role="agency";time+=86400000;bookingLab.full=false');
 const state='[bookingLab.audit.length,bookingLab.methodVersion[1],bookingLab.payment[1],bookingLab.paymentDays.get(1)?.used]';
 const before=run(state);
 run('submitPayment("𐍈".repeat(501))');
 assert.deepEqual(run(state),before);
 run('submitPayment("𐍈".repeat(500))');
 assert.equal(run("bookingLab.payment[1]"),"𐍈".repeat(500));
});
test("Aucune limite UTF-16 résiduelle sur les textes libres",()=>{
 assert.doesNotMatch(script.replace('required maxlength="40" placeholder="LBK-…"',''),/maxlength\s*=/i);
});

// Catalogue frais, mais réponse individuelle simulée tardive ou indisponible.
// Garder ces horloges et ces dossiers isolés des autres parcours.
function delayedContext(){
 let ms=0;
 const isolated=vm.createContext({
  document:{...doc,addEventListener(){}},console,performance:{timeOrigin:0,now:()=>ms},
  FormData:class {constructor(form){return new Map(Object.entries(form.values))}},
  advance:delay=>{ms+=delay}
 });
 vm.runInContext(script,isolated);
 const read=source=>vm.runInContext(source,isolated);
 read(`model.settings.registryFresh=true;
  const row={code:"LBK-TEST",account:1n,version:1,status:"reserved",seller:1,travelers:[],
   claim:{text:"Fictif",at:"2027-01-01"},proof:"photo-fictive"};
  bookingLab.rows.push(row);
  const reply=(delay,ttl=60000)=>{helloReply=()=>{
   const validUntil=nowNs()+BigInt(ttl)*1000000n;
   advance(delay);
   return {ok:{account:role==="member"?[1n]:[],admin:role==="admin",validUntil,browseOpen:true}};
  }};
 `);
 return read;
}
test("Pèlerin : réponse valable à 55 s, refus à 60 s avant lecture et modification",()=>{
 const read=delayedContext();
 assert.equal(read('role="member";reply(55000);mayRead(row)'),true);
 assert.equal(read('reply(60000);mayRead(row)'),false);
 assert.match(read('bookingInbox()'),/Accès indisponible/);
 assert.ok(read('changeBooking(row,1,"cancel",{reason:"Essai"})'));
 assert.ok(read('row.status==="reserved"&&row.version===1'));
});
test("Rejeu : aucun numéro rendu sur réponse tardive ou erreur registry",()=>{
 const read=delayedContext();
 read(`role="member";const f={dataset:{id:"1",option:"1",version:"1",request:"k"},values:{}};
  bookingLab.keys.set("1/k",{input:JSON.stringify(["1","1","1"]),b:row})`);
 assert.ok(read("reply(61000);createBooking(f).error"));
 assert.ok(read('helloReply=()=>({err:variant("registry")});createBooking(f).error'));
 assert.ok(read("reply(0);createBooking(f).booking===row&&bookingLab.keys.size===1&&bookingLab.rows.length===1"));
});
test("Réclamation : réponse expirée ou registry, aucun dossier, photo ou débit du journal",()=>{
 const read=delayedContext();
 read('role="admin";page="claims"');
 for(const setup of ["reply(60000)","reply(61000)",'helloReply=()=>({err:variant("registry")})']){
  read(setup);
  assert.equal(read("readClaim(row.code,false)"),null);
  assert.equal(read("readClaim(row.code,true)"),null);
  assert.equal(read("bookingLab.audit.length"),0);
 }
 assert.ok(read("reply(0);readClaim(row.code,true).proof===row.proof&&bookingLab.audit.length===1"));
});
test("Une échéance absente, plus courte ou trop éloignée ne prolonge aucun droit",()=>{
 const read=delayedContext();
 read('role="admin";page="claims"');
 assert.equal(read('helloReply=()=>({ok:{admin:true,account:[]}});canReview()'),false);
 assert.equal(read("reply(1000,1000);canReview()"),false);
 assert.equal(read("reply(60000,120000);canReview()"),false);
 assert.equal(read("reply(60000,120000);refreshSession()"),false);
});

// Les droits doivent encore être valides quand un écran déjà ouvert redevient visible.
// Horloge, DOM, identité et données fictives propres à chaque scénario.
function viewContext(actor,tab){
 let ms=0,timer=null;
 const elements=new Map();
 const document={
  getElementById(id){
   if(!elements.has(id))elements.set(id,{innerHTML:"",textContent:"",showModal(){this.open=true},close(){this.open=false}});
   return elements.get(id);
  },
  addEventListener(type,fn){if(type==="visibilitychange")this.visibility=fn}
 };
 const ctx=vm.createContext({document,console,performance:{timeOrigin:0,now:()=>ms},
  setTimeout(fn,delay){timer={fn,delay};return 1},clearTimeout(){timer=null}});
 const read=source=>vm.runInContext(source,ctx);
 read(script);
 read(`role=${JSON.stringify(actor)};page=${JSON.stringify(tab)};
  const sample={code:"LBK-FICTIF",status:"reserved",version:1,seller:1,account:1n,
    travelers:[{name:"Fictif"}],totalXaf:100,createdAt:"2027-01-01",hotelNames:[],
    sellerName:"Fictif",offerTitle:"Titre fictif",claim:{text:"Fictif",at:"2027-01-01"},proof:"photo-fictive"};
  bookingLab.rows.push(sample);render()`);
 return {read,resume(){read("document.hidden=true;document.visibility()");ms+=61000;read("document.hidden=false;document.visibility()")},
  fire(){assert.ok(timer);const {fn,delay}=timer;timer=null;ms+=delay;fn();return delay}};
}
test("Au retour, un autre compte ne voit ni l’ancien dossier ni la liste",()=>{
 const {read,resume}=viewContext("member","bookings");
 read('showDetails(sample)');
 assert.match(read('$("dialogBody").innerHTML'),/LBK-FICTIF/);
 assert.match(read('$("view").innerHTML'),/LBK-FICTIF/);
 read('helloReply=()=>({ok:{account:[2n],admin:false,validUntil:nowNs()+60000000000n}})');
 resume();
 assert.equal(read('$("dialogBody").innerHTML'),"");
 assert.doesNotMatch(read('$("view").innerHTML'),/LBK-FICTIF/);
 assert.match(read('$("view").innerHTML'),/Accès indisponible/);
});
test("À échéance, une preuve ouverte disparaît sans nouvelle lecture journalisée",()=>{
 const {read,fire}=viewContext("admin","claims");
 read('reviewClaim(sample.code,true)');
 assert.match(read('$("dialogBody").innerHTML'),/photo-fictive/);
 assert.equal(read("bookingLab.audit.length"),2);
 read('helloReply=()=>({err:variant("registry")})');
 assert.equal(fire(),60000);
 assert.equal(read('$("dialog").open'),false);
 assert.equal(read('$("dialogBody").innerHTML'),"");
 assert.doesNotMatch(read('$("view").innerHTML'),/LBK-FICTIF/);
 assert.equal(read("bookingLab.audit.length"),2);
});
test("Retour autorisé sans nouvelle trace, puis perte du droit à l’échéance courte",()=>{
 const {read,resume,fire}=viewContext("admin","claims");
 read('reviewClaim(sample.code,true);helloReply=()=>({ok:{account:[],admin:true,validUntil:nowNs()+5000000000n}})');
 resume();
 assert.match(read('$("dialogBody").innerHTML'),/photo-fictive/);
 read('helloReply=()=>({ok:{account:[1n],admin:false,validUntil:nowNs()+60000000000n}})');
 assert.equal(fire(),5000);
 assert.equal(read('$("dialogBody").innerHTML'),"");
 assert.equal(read("bookingLab.audit.length"),2);
});
test("Le formulaire du catalogue survit au renouvellement valide, pas au refus",()=>{
 const {read,resume}=viewContext("member","catalog");
 read('dialog("Réserver","Tarif fictif")');
 resume();
 assert.equal(read('$("dialogBody").innerHTML'),"Tarif fictif");
 read('model.settings.registryFresh=false');
 resume();
 assert.equal(read('$("dialogBody").innerHTML'),"");
 assert.doesNotMatch(read('$("view").innerHTML'),/FCFA/);
});

// A16 · un modèle, une horloge UTC et une identité fictive par scénario.
// Les contrôles utilisent les transitions du LAB, sans accès au service.
function bookingScenario(){
 let ms=86399999,sequence=0;
 const state=vm.createContext({
  document:{...doc,addEventListener(){}},console,atob,performance:{timeOrigin:0,now:()=>ms},
  Date:class extends Date {constructor(...args){super(...(args.length?args:[ms]))}},
  FormData:class {constructor(f){return new Map(Object.entries(f.values))}},
  crypto:{getRandomValues:bytes=>bytes.fill(++sequence)}
 });
 const read=source=>vm.runInContext(source,state);
 read(script);
 read('role="member"');
 const lab=read('bookingLab');
 const act=read('changeBooking');
 const change=(b,action,data={},version=b.version)=>act(b,version,action,data);
 const select=actor=>{state.actor=actor;read('role=actor')};
 const asAccount=number=>{
  state.number=BigInt(number);
  read('role="member";known.set("member",{account:[number],admin:false,browseOpen:true,validUntil:nowNs()+60000000000n})');
 };
 const make=(request,id=1,n=1,contact="Fictif")=>{
  const o=read('offer')(id),v=o.options[0];
  const values={party:String(n),couples:"0",contact,rate:"0",note:""};
  for(let i=0;i<n;i++)Object.assign(values,{["name"+i]:"Fictif",["gender"+i]:"Femme"});
  return read("createBooking")({
   dataset:{id:String(id),option:String(v.id),version:String(read("offerVersion")(o)),request},values,
   elements:{rate:{selectedOptions:[{dataset:{price:String(read("total")(v.rates[0]))}}]}}
  });
 };
 return {lab,read,select,make,change,asAccount,advance:delay=>{ms+=delay}};
}
function imageBytes(n,fill=1){
 const bytes=Buffer.alloc(n,fill);
 bytes.set([255,216,255]);
 return "data:image/jpeg;base64,"+bytes.toString("base64");
}
test("A16 · dix créations réussies, rejeu et passage à minuit UTC",()=>{
 const {lab,make,change,advance,asAccount}=bookingScenario();
 assert.ok(make("invalide",1,1,"").error);
 for(let i=0;i<10;i++){
  const {booking:b}=make("r"+i);
  assert.ok(b);
  if(i<9)assert.equal(change(b,"cancel",{reason:"Changement"}),"");
 }
 const newest=lab.rows[0],before=lab.audit.length;
 assert.equal(make("r9").booking,newest);
 assert.ok(make("r9",1,1,"autre").error);
 assert.match(make("r10").error,/quotidien/);
 assert.equal(lab.audit.length,before);
 asAccount(2);
 assert.ok(make("r10").booking);
 asAccount(1);
 assert.match(make("r10").error,/quotidien/);
 advance(1);
 assert.ok(make("r10").booking);
});
test("A16 · le jour change, le plafond de demandes ouvertes reste applicable",()=>{
 const {make,change,advance}=bookingScenario();
 for(let i=0;i<5;i++)assert.ok(make("j"+i).booking);
 advance(1);
 assert.match(make("j5").error,/ouvertes/);
 assert.equal(change(make("j0").booking,"cancel",{reason:"OK"}),"");
 assert.ok(make("j5").booking);
});
test("A16 · déclaration, rejeu exact, version périmée et date préservée",()=>{
 const {make,change,advance,lab}=bookingScenario();
 const b=make("A").booking;
 assert.equal(change(b,"declare",{ref:"A"}),"");
 const date=b.declaredPaidAt,trace=lab.ordinaryUsed;
 advance(4000);
 assert.equal(change(b,"declare",{ref:"A"}),"");
 assert.ok(change(b,"declare",{ref:"A"},1));
 assert.equal(b.version,2);
 assert.equal(lab.ordinaryUsed,trace);
 assert.equal(change(b,"declare",{ref:"B"}),"");
 assert.equal(b.declaredPaidAt,date);
 assert.equal(b.paymentRef,"B");
 assert.equal(b.paymentEdits,1);
});
test("A16 · même image, plafond partagé et retrait sans restitution de correction",()=>{
 const {make,change,lab}=bookingScenario();
 const b=make("B").booking,photo=imageBytes(35);
 assert.equal(change(b,"attach",{proof:photo}),"");
 assert.equal(change(b,"declare",{ref:"x"}),"");
 for(const ref of ["y","z","u","v"])assert.equal(change(b,"declare",{ref}),"");
 const version=b.version, trace=lab.audit.length;
 assert.equal(b.paymentEdits,5);
 assert.equal(change(b,"attach",{proof:photo}),"");
 assert.equal(change(b,"declare",{ref:"v"}),"");
 assert.match(change(b,"attach",{proof:imageBytes(35,9)}),/Limite/);
 assert.match(change(b,"declare",{ref:"n"}),/Limite/);
 assert.equal(b.version,version);
 assert.equal(lab.audit.length,trace);
 assert.equal(change(b,"remove"),"");
 assert.match(change(b,"attach",{proof:photo}),/Limite/);
 assert.equal(change(make("C").booking,"attach",{proof:photo}),"");
});
test("A16 · remplacement par différence, comptes séparés, plafond commun et libération",()=>{
 const {make,change,asAccount,lab}=bookingScenario();
 assert.equal(lab.proofPerAccount,10000000);
 assert.equal(lab.proofTotal,500000000);
 lab.proofPerAccount=100000;
 lab.proofTotal=150000; // Capacité réduite pour l’essai.
 const b=make("D").booking,c=make("E").booking;
 assert.equal(change(b,"attach",{proof:imageBytes(60000)}),"");
 const old=b.version;
 assert.match(change(b,"attach",{proof:imageBytes(100001)}),/compte/);
 assert.equal(b.version,old);
 assert.equal(b.paymentEdits,1);
 assert.equal(change(b,"attach",{proof:imageBytes(90000)}),"");
 assert.equal(change(b,"cancel",{reason:"Fin"}),"");
 assert.ok(change(b,"attach",{proof:imageBytes(10000)}));
 assert.match(change(c,"attach",{proof:imageBytes(10001)}),/compte/);
 asAccount(2);
 const d=make("F").booking;
 assert.equal(change(d,"attach",{proof:imageBytes(60000)}),"");
 assert.match(change(d,"attach",{proof:imageBytes(60001)}),/service/);
 assert.ok(change(b,"remove"));
 asAccount(1);
 assert.equal(change(b,"remove"),"");
 assert.ok(change(b,"remove"));
 assert.equal(change(c,"attach",{proof:imageBytes(90000)}),"");
});
test("A16 · preuve figée dès la vente, y compris sans photo et après annulation",()=>{
 const {make,change,select}=bookingScenario();
 for(const proof of [null,imageBytes(100)]){
  const b=make(proof?"G":"H").booking;
  if(proof)assert.equal(change(b,"attach",{proof}),"");
  select("agency");
  assert.equal(change(b,"sell",{paid:0}),"");
  select("member");
  for(let i=0;i<2;i++){
   if(i)assert.equal(change(b,"cancel",{reason:"Fin"}),"");
   const version=b.version;
   assert.ok(change(b,"attach",{proof:imageBytes(101)}));
   assert.ok(change(b,"remove"));
   assert.ok(change(b,"declare",{ref:"autre"}));
   assert.equal(b.proof,proof);
   assert.equal(b.version,version);
  }
 }
});
test("A16 · vente à zéro, une et deux lignes libres, refus sans effet partiel",()=>{
 for(const id of [1,3])for(const free of [0,1,2]){
  const {lab,make,select,change,read}=bookingScenario();
  const b=make("I",id).booking,o=read("offer")(id);
  select(id===1?"agency":"travel");
  const before=JSON.stringify([o.places,b.status,b.version,b.debits,b.paidXaf,b.soldAt,lab.audit]);
  const used=lab.ordinaryUsed,need=id===1?2:1;
  lab.ordinaryLimit=used+free;
  const result=change(b,"sell",{paid:0});
  if(free<need){
   assert.match(result,/Journal/);
   assert.equal(JSON.stringify([o.places,b.status,b.version,b.debits,b.paidXaf,b.soldAt,lab.audit]),before);
   assert.equal(lab.ordinaryUsed,used);
   assert.ok(lab.alert);
  }else{
   assert.equal(result,"");
   assert.equal(b.status,"sold");
   assert.equal(lab.ordinaryUsed,used+need);
  }
  lab.full=true;
  assert.equal(change(b,"cancel",{reason:"Fin"}),"");
  assert.equal(b.status,"cancelled");
  if(id===1)assert.equal(o.places[2],3);
 }
});
test("A16 · retour partiel, plafond abaissé, ligne intacte et retour unique",()=>{
 for(const [before,after,warn] of [[57,60,false],[59,60,true],[60,60,true],[61,61,true]]){
  const {lab,make,select,change,read}=bookingScenario();
  const b=make("J",1,3).booking,o=read("offer")(1);
  select("agency");
  assert.equal(change(b,"sell",{paid:0}),"");
  lab.placesMax=60;
  o.places[1]=before;
  assert.equal(change(b,"cancel",{reason:"Fin"}),"");
  assert.equal(!!b.placesCheckAt,warn);
  assert.ok(change(b,"cancel",{reason:"Bis"}));
  assert.equal(o.places[1],after);
  assert.equal(o.places[2],3);
 }
});

// A16 · décision de 10 h 50. Distinguer le refus d’un rejeu réussi sans modification.
for(const atOpening of [true,false]){
 test("A16 · réclamation "+(atOpening?"avec":"sans")+" photo, gel de la première preuve jusqu’après annulation",()=>{
  const {make,change,lab,read}=bookingScenario();
  const b=make("preuve").booking,proof=imageBytes(1200);
  const add=()=>assert.equal(change(b,"attach",{proof}),"");
  if(atOpening)add();
  assert.equal(change(b,"claim",{reason:"Examen fictif"}),"");
  if(!atOpening)add();
  assert.equal(b.paymentEdits,1);
  const state=()=>[b.version,b.paymentEdits,b.proof,lab.audit.length,lab.ordinaryUsed,
   read("proofUsage")(b.account).own,read("proofUsage")(b.account).total];
  for(const cancelled of [false,true]){
   if(cancelled)assert.equal(change(b,"cancel",{reason:"Fin"}),"");
   const before=state();
   assert.ok(change(b,"attach",{proof:imageBytes(1200,2)}));
   assert.ok(change(b,"attach",{proof}));
   assert.ok(change(b,"remove"));
   assert.deepEqual(state(),before);
   assert.equal(b.proof,proof);
   assert.deepEqual(state().slice(-2),[1200,1200]);
  }
 });
}
test("A16 · même fichier refusé sous réclamation, référence encore modifiable",()=>{
 const {make,change,lab}=bookingScenario();
 const b=make("rejeu").booking,proof=imageBytes(36);
 assert.equal(change(b,"declare",{ref:"essai"}),"");
 assert.equal(change(b,"attach",{proof}),"");
 assert.equal(change(b,"claim",{reason:"Fictif"}),"");
 const version=b.version,events=lab.audit.length;
 assert.ok(change(b,"attach",{proof}));
 assert.equal(change(b,"declare",{ref:"corrigée"}),"");
 assert.equal(b.version,version+1);
 assert.equal(b.paymentEdits,2);
 assert.equal(b.paymentRef,"corrigée");
 assert.equal(lab.audit.length,events+1);
 assert.equal(b.proof,proof);
});
test("A16 · réclamation sans photo, deux demandes de dépôt et reprise à la version courante",()=>{
 const {make,change}=bookingScenario();
 const b=make("double").booking,proof=imageBytes(32),other=imageBytes(33);
 assert.equal(change(b,"claim",{reason:"Fictif"}),"");
 const version=b.version;
 assert.equal(change(b,"attach",{proof},version),"");
 assert.ok(change(b,"attach",{proof:other},version));
 assert.ok(change(b,"attach",{proof:other}));
 assert.equal(b.proof,proof);
 assert.equal(b.paymentEdits,1);
});
test("A16 · pas de premier dépôt après annulation avec réclamation",()=>{
 const {make,change,lab}=bookingScenario();
 const b=make("annulée").booking;
 assert.equal(change(b,"claim",{reason:"Fictif"}),"");
 assert.equal(change(b,"cancel",{reason:"Fin"}),"");
 const version=b.version,events=lab.audit.length;
 assert.ok(change(b,"attach",{proof:imageBytes(100)}));
 assert.equal(b.version,version);
 assert.equal(lab.audit.length,events);
 assert.equal(b.paymentEdits,0);
 assert.equal(b.proof,null);
});

// A15 et setSetting : même contrôle pour les plafonds historiques et ceux d’A16.
function limitScenario(id){
 const document={...doc};
 const ctx=vm.createContext({document,console,performance:{timeOrigin:0,now:()=>0}});
 const read=source=>vm.runInContext(source,ctx);
 read(script);
 read('role="admin";page="settings"');
 const lab=read("bookingLab"),initial=lab[id];
 const change=(value,valid=true)=>{
  const input={id,value:String(value),validity:{valid}};
  document.change({target:input});
  return Number(input.value);
 };
 return {read,lab,initial,change};
}
for(const id of ["openLimit","partyLimit"]){
 test(id+" · droit expiré, refus du registre et perte du rôle",()=>{
  const {read,lab,initial,change}=limitScenario(id);
  for(const result of ['{ok:{account:[],admin:true,validUntil:nowNs()}}',
                       '{err:variant("registry")}',
                       '{ok:{account:[1n],admin:false,validUntil:nowNs()+60000000000n}}']){
   read('helloReply=()=>('+result+')');
   assert.equal(change(7),initial);
   assert.equal(lab[id],initial);
   assert.equal(lab.audit.length,0);
  }
 });
 test(id+" · journal plein, valeur conservée et alerte",()=>{
  const {lab,initial,change}=limitScenario(id);
  lab.full=true;
  assert.equal(change(7),initial);
  assert.equal(lab[id],initial);
  assert.equal(lab.audit.length,0);
  assert.equal(lab.alert,true);
 });
 test(id+" · une trace par changement valide, aucune au rejeu ou hors bornes",()=>{
  const {lab,change}=limitScenario(id);
  assert.equal(change(7),7);
  assert.equal(lab[id],7);
  assert.equal(lab.audit.length,1);
  assert.equal(lab.audit[0].actor,"admin");
  assert.equal(lab.audit[0].subject,7);
  assert.equal(change(7),7);
  assert.equal(change(0),7);
  assert.equal(change(id==="openLimit"?101:51),7);
  assert.equal(change(6.5,false),7);
  assert.equal(lab[id],7);
  assert.equal(lab.audit.length,1);
 });
}

console.log(count+' contrôles de modèle/rendu réussis (pas d’essai navigateur).');
