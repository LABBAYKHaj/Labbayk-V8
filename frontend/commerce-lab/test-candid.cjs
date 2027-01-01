// Contrat V3 gelé, indépendant du service. Encodage et décodage réels du Candid.
// À exécuter après npm ci à la racine du dépôt.
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'), crypto=require('node:crypto');
const mo=require('motoko'), {IDL}=require('@icp-sdk/core/candid');
const did=fs.readFileSync(__dirname+'/reference/Commerce-lot1.did','utf8');
assert.equal(crypto.createHash('sha256').update(did).digest('hex'),'99ad1d44a764f8dd8bc3ccfe530b232ca6d3aa699df8c82b0759b01e744c0270');
const ast=mo.parseCandid(did);
const defs=new Map(ast.args.filter(x=>x.name==='TypD').map(x=>x.args));
const primitives={nat:'Nat',int:'Int',nat8:'Nat8',nat32:'Nat32',text:'Text',bool:'Bool',null:'Null'};
const label=s=>s.startsWith('"')?JSON.parse(s):s;
function type(x){
 if(x==='BlobT')return IDL.Vec(IDL.Nat8);
 if(x==='PrincipalT')return IDL.Principal;
 const a=x.args||[];
 switch(x.name){
 case 'PrimT':if(a[0]==='blob')return IDL.Vec(IDL.Nat8);assert.ok(primitives[a[0]],a[0]);return IDL[primitives[a[0]]];
 case 'VarT':return type(defs.get(a[0]));
 case 'OptT':return IDL.Opt(type(a[0]));
 case 'VecT':return IDL.Vec(type(a[0]));
 case 'RecordT':return IDL.Record(Object.fromEntries(a.map(f=>[label(f.name),type(f.args[0])])));
 case 'VariantT':return IDL.Variant(Object.fromEntries(a.map(f=>[label(f.name),type(f.args[0])])));
 default:throw Error('Type non pris en charge '+JSON.stringify(x));
 }
}
const methods=new Map(defs.get('Commerce').args.map(f=>[f.name,f.args[0]]));
assert.equal(methods.size,32);
const values=new Map();
const document={getElementById(id){if(!values.has(id))values.set(id,{innerHTML:'',textContent:'',showModal(){},close(){}});return values.get(id)},addEventListener(){}};
const html=fs.readFileSync(__dirname+'/index.html','utf8'), script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const ctx=vm.createContext({document,console,performance});vm.runInContext(script,ctx);
const run=s=>vm.runInContext(s,ctx);
const resultType=name=>{
 const returns=methods.get(name).args.filter(x=>typeof x!=='string'&&x.name!=='Named');
 assert.equal(returns.length,1);return type(returns[0]);
};
const round=(method,expr)=>{const t=resultType(method);return IDL.decode([t],IDL.encode([t],[run(expr)]))[0]};
const catalogue=()=>round('publicOffers','readAsViewer(publicOffersReply)');
const hotel=()=>round('publicHotel','readAsViewer(()=>publicHotelReply(1n))');
let n=0;function check(label,fn){fn();console.log('OK '+label);n++}
check('Contrat gelé V3: 32 méthodes et empreinte exacte',()=>assert.equal(methods.size,32));
check('Page publique: les réponses simulées s’encodent selon le Candid',()=>{const x=catalogue().ok;assert.equal(x.total,3n);assert.equal(x.items[0].options[0].available[0],3n);assert.equal(x.items[0].options[0].prices[0][0].priceXaf,1700000n);assert.equal(x.items[2].options[0].available.length,0);assert.equal(hotel().ok.distanceM[0],450n)});
check('Prix non publics: prix, détail et acompte absents du message',()=>{run('model.settings.prices=false');const x=catalogue().ok;for(const o of x.items){assert.equal(o.pricesShown,false);assert.equal(o.depositXaf.length,0);for(const v of o.options)assert.equal(v.prices.length,0)}assert.doesNotMatch(run('catalog()'),/FCFA|Détail tarifaire/)});
check('Compte inscrit: prix visibles, même si le réglage visiteur est fermé',()=>{run('role="member"');assert.ok(catalogue().ok.items.every(o=>o.pricesShown));assert.match(run('catalog()'),/FCFA/)});
check('Visite fermée: catalogue ET fiche refusés au visiteur',()=>{run('model.settings.browse=false;role="visitor"');assert.deepEqual(catalogue().err,{browseClosed:null});assert.deepEqual(hotel().err,{browseClosed:null});assert.match(run('catalog()'),/Inscrivez-vous/)});
check('A13: assistant ouvert, guide sans fiche ni offre',()=>{const x=run('help()');assert.match(x,/Inscrivez-vous/);assert.doesNotMatch(x,/Hôtel Azur|Hajj · séjour complet|Agence Horizon|FCFA|Consulter le catalogue/)});
check('Inscrit garde accès même si la visite libre est fermée',()=>{run('role="member"');assert.equal(catalogue().ok.total,3n);assert.ok(hotel().ok)});
check('Indisponibilité distincte de fermeture, aucune donnée même pour un inscrit',()=>{run('model.settings.registryFresh=false');assert.deepEqual(catalogue().err,{unavailable:null});assert.deepEqual(hotel().err,{unavailable:null});assert.match(run('catalog()'),/temporairement indisponible/);assert.doesNotMatch(run('catalog()'),/Inscrivez-vous|Hajj · séjour complet/);run('role="visitor"');assert.deepEqual(catalogue().err,{unavailable:null})});
check('Rétablissement et agrément Hajj: disparition, retour, puis blocage',()=>{run('model.settings.registryFresh=true;model.settings.browse=true;agency(1).approved=false');assert.equal(catalogue().ok.total,2n);assert.deepEqual(hotel().err,{notFound:null});run('agency(1).approved=true');assert.equal(catalogue().ok.total,3n);run('offer(1).status="blocked"');assert.equal(catalogue().ok.total,2n)});
check('hello : compte, propriétaire sans compte et validité en nanosecondes',()=>{
 run('role="admin";known.clear();session=null');
 const x=round('hello','helloReply()').ok;
 assert.ok(x.admin);assert.equal(x.account.length,0);assert.equal(x.validUntil,run('known.get(role).validUntil'));
 run('role="member"');const m=round('hello','helloReply()').ok;assert.ok(m.account.length);assert.equal(m.admin,false);
});
check('Acompte, descriptif, dates et nom d’option survivent au Candid',()=>{
 const x=catalogue().ok.items.find(o=>o.id===2n);
 assert.equal(x.departure[0],20280228);assert.equal(x.return[0],20280310);
 assert.equal(x.options[0].optionLabel,'Chambre au choix');assert.equal(x.depositXaf[0],120000n);assert.match(x.about,/Hébergement/);
});
check('Retrait, reprise et publication ont des versions et des états distincts',()=>{
 run('role="agency";offer(1).status="published"');
 const move=(name,version)=>round(name,'moveReply("'+name+'",1n,'+version+'n)');
 assert.equal(move('suspendOffer',1).ok,2n);
 assert.equal(move('publishOffer',2).err.invalid,'status');
 assert.ok('stale' in move('resumeOffer',1).err);
 assert.equal(move('resumeOffer',2).ok,3n);
 run('offer(1).status="draft"');
 assert.equal(move('resumeOffer',3).err.invalid,'status');
 assert.equal(move('publishOffer',3).ok,4n);
});
check('CSP: empreinte réelle du script',()=>assert.ok(html.includes("script-src 'sha256-"+crypto.createHash('sha256').update(script).digest('base64')+"'")));
console.log(n+' contrôles Candid/rendu (simulation sans réseau).');
