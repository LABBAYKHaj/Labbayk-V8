import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chambres,couples} from '../chambres.js';

function donnees(){
  const e=s=>String(s).replaceAll('<','&lt;');
  const commandes=new Map(),appels=[];
  const ui={
    esc:e,block:b=>b.length?'Accès bloqué':'',can:k=>k==='manageTasks',key:()=>'essai',
    write:async(...args)=>appels.push(args),
    form(label,html,fn){commandes.set(label,fn);return html+'<button>'+e(label)+'</button>'},
    action(label,fn){return this.form(label,'',fn)}
  };
  const r={id:8n,offer:1n,hotels:[4n],snapshot:{hotelNames:['Hôtel <essai>']},beds:[2],code:'A',couples:2,
    status:{sold:null},travelers:['A','B','C','D'].map((name,i)=>({name,gender:i%2?{woman:null}:{man:null}}))};
  const f={code:r.code,reservation:r.id,status:r.status,allowed:{setCouples:[],assignBed:[]},
    couples:[{a:1n,b:0n},{a:2n,b:3n}],couplesVersion:7n,beds:[],
    placements:r.travelers.map((_,i)=>({traveler:BigInt(i),hotel:4n,spot:[],version:6n}))};
  const m={id:13n,offer:1n,hotel:4n,version:14n,beds:2,name:'<suite>',published:false,occupants:[]};
  const pages=[{total:1n,items:[m],setVersion:22n}];
  const envoyer=(label,props={})=>commandes.get(label)(new Map(Object.entries(props)));
  return {ui,r,f,m,pages,envoyer,commandes,appels};
}

test('Un seul lit dans le second hôtel verrouille la paire, les autres couples restent modifiables',async()=>{
  const {ui,f,r,envoyer,appels}=donnees();
  r.hotels.push(5n);
  r.snapshot.hotelNames.push('Autre hôtel');
  f.beds.push({hotel:5n,traveler:0n,roomName:'<vue>',bed:1,occupants:[{name:'SECRET'}]});
  f.placements[2].spot=[{roomName:'PRIVÉ'}];
  const html=couples(ui,f,r,false);
  assert.match(html,/Autre hôtel · &lt;vue>/);
  assert.doesNotMatch(html,/SECRET|PRIVÉ|<vue>|value="[01]"/);
  await envoyer('Enregistrer les couples',{homme0:'',femme0:'',homme1:'2',femme1:'1'});
  assert.deepEqual(appels,[['setCouples',8n,7n,[{a:1n,b:0n}]]]);
  f.beds=[];
  couples(ui,f,r,false);
  await envoyer('Enregistrer les couples',{homme0:'0',femme0:'3',homme1:'2',femme1:'1'});
  assert.deepEqual(appels.at(-1),['setCouples',8n,7n,[{a:0n,b:3n},{a:2n,b:1n}]]);
});

test('Doublon, même sexe, paire incomplète refusés avant écriture et refus du service transmis',async()=>{
  const {ui,f,r,envoyer,appels}=donnees();
  couples(ui,f,r,false);
  const sauver=props=>envoyer('Enregistrer les couples',{homme0:'0',femme0:'1',homme1:'2',femme1:'3',...props});
  for(const props of [{homme1:'0'},{femme0:'2'},{homme0:''}])await assert.rejects(sauver(props));
  assert.deepEqual(appels,[]);
  ui.write=async()=>{throw Object.assign(Error(),{code:'bedAssigned'})};
  await assert.rejects(sauver({homme0:'',femme0:''}),{code:'bedAssigned'});
});

test('Seul le pèlerin désigne ses couples. Une vue en lecture seule ne propose aucune mutation',()=>{
  const {ui,f,r,pages,commandes}=donnees();
  couples(ui,f,r,true);
  f.allowed.assignBed=[{role:null}];
  f.allowed.setCouples=[{cancelled:null}];
  assert.match(chambres(ui,f,r,pages),/Accès bloqué/);
  couples(ui,f,r,false);
  f.allowed.assignBed=[];
  ui.can=()=>false;
  chambres(ui,f,r,pages);
  assert.equal(commandes.size,0);
});

test('Affectation atomique avec les deux versions, sans lit pris ni chambre trop grande',async()=>{
  const {ui,f,r,m,pages,envoyer,appels}=donnees();
  m.occupants=[{reservation:8n,traveler:1n,bed:1,name:'B',gender:{woman:null},code:'A'}];
  pages[0].items.push({...m,id:14n,beds:3,occupants:[]});
  pages[0].total=2n;
  f.placements[0].spot=[{room:15n,bed:1,roomName:'<ancienne>'}];
  const html=chambres(ui,f,r,pages);
  assert.doesNotMatch(html,/13:1|14:2|<suite>|<ancienne>|<essai>/);
  const attribuer=(traveler,place)=>envoyer('Attribuer le lit',{traveler,place});
  await assert.rejects(attribuer('2','13:2'),/mixte/);
  await assert.rejects(attribuer('0','13:1'));
  await assert.rejects(attribuer('0','14:2'));
  await attribuer('0','13:2');
  await envoyer('Libérer le lit de A');
  assert.deepEqual(appels,[['assignBed',13n,14n,8n,0n,6n,2],['unassignBed',8n,0n,4n,6n]]);
});

test('Création, édition, suppression et publication portent les versions relues',async()=>{
  const {ui,f,r,m,pages,envoyer,appels}=donnees();
  chambres(ui,f,r,pages);
  const vals={name:' Chambre 2 ',beds:'2'};
  await assert.rejects(envoyer('Créer la chambre',{...vals,beds:'9'}));
  await envoyer('Créer la chambre',vals);
  await envoyer('Enregistrer la chambre',vals);
  await envoyer('Supprimer la chambre');
  await envoyer('Supprimer la chambre',{confirmation:'on'});
  await envoyer('Publier les chambres');
  m.published=true;
  chambres(ui,f,r,pages);
  await envoyer('Masquer les chambres');
  assert.deepEqual(appels,[
    ['createRoom',1n,'essai',{name:'Chambre 2',hotel:4n,beds:2}],
    ['updateRoom',13n,14n,'Chambre 2',2],['removeRoom',13n,14n],
    ['publishRooms',1n,4n,22n,true],['publishRooms',1n,4n,22n,false]
  ]);
});

test('Les données d’un autre hôtel, d’une autre offre ou une liste incomplète arrêtent le rendu',()=>{
  const {ui,f,r,m,pages,commandes}=donnees();
  for(const ajouts of [{hotel:7n},{offer:2n}]){
    assert.throws(()=>chambres(ui,f,r,[{...pages[0],items:[{...m,...ajouts}]}]));
  }
  assert.throws(()=>chambres(ui,f,r,[{...pages[0],total:2n}]));
  assert.throws(()=>couples(ui,{...f,reservation:9n},r,false));
  assert.equal(commandes.size,0);
});
