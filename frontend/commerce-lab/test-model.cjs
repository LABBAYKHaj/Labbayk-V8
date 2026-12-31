// Vérifications du modèle et des fonctions de rendu dans une VM Node, sans DOM navigateur.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const dom=new Map();
const doc={
 getElementById(id){if(!dom.has(id))dom.set(id,{innerHTML:'',textContent:'',showModal(){},close(){}});return dom.get(id)},
 addEventListener(){}
};
const context=vm.createContext({document:doc,console});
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
console.log(count+' contrôles de modèle/rendu réussis (pas d’essai navigateur).');
