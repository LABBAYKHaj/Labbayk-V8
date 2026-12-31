import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSettings,settingsUI} from '../src/settings.js';
import {catalogueClosed} from '../src/visite.js';
const common=[
 ['signup.free',0,1,0],['signup.phone',0,1,1],['phone.agencyConfirm',0,1,0],
 ['phone.autoVerify',0,1,0],['public.agencyContact',0,1,0],['public.prices',0,1,0],
 ['messages.beforeBooking',0,1,0],['assistant.visitor',0,1,1],['assistant.visitorDaily',0,1000,10],
 ['lock.idleSeconds',30,86400,300],['pin.minDigits',6,12,6],['signup.dailyMax',0,10000,500]
].map(([key,min,max,value])=>({key,min:BigInt(min),max:BigInt(max),value:BigInt(value)}));
const browse=value=>({key:'public.browse',min:0n,max:1n,value:BigInt(value)});
test('R3 : absence de réglage, pas de valeur fabriquée ni fermeture locale',()=>{
 const prefs=parseSettings(common);
 assert.ok(!Object.hasOwn(prefs,'public.browse'));
 assert.equal(catalogueClosed(prefs,null),false);
});
test('R4 : le visiteur anonyme et le principal non inscrit sont refusés seulement à 0',()=>{
 for(const n of [0,1]){
  const prefs=parseSettings([...common,browse(n)]);
  assert.equal(prefs['public.browse'],n);
  assert.equal(catalogueClosed(prefs,null),n===0);
  assert.equal(catalogueClosed(prefs,{principal:'fictif',ii:true,account:null,admin:false}),n===0);
  assert.equal(catalogueClosed(prefs,{account:{id:1n}}),false);
  assert.equal(catalogueClosed(prefs,{admin:true}),false);
 }
});
test('R4 : doublon, hors bornes ou borne incohérente refusés',()=>{
 for(const extra of [[browse(2)],[browse(0),browse(1)],[{...browse(1),max:2n}]]){
  assert.throws(()=>parseSettings([...common,...extra]),{code:'unavailable'});
 }
});
test('R3 : même un clic fabriqué ne peut modifier le réglage inexistant',async()=>{
 const render=(...x)=>x.join(' ');
 let writes=0;
 const ui=settingsUI({read:async key=>key==='myAdmin'?true:common,write:async()=>{writes++},
  dialog:render,close:render,say:render,refresh:render,esc:render,link:render,row:render,group:render,note:render,heading:render,tag:render});
 const admin={ii:true,admin:true,principal:'proprietaire-fictif'};
 assert.doesNotMatch(await ui.page(admin),/Visite libre des agences/);
 await assert.rejects(()=>ui.action('cfg-edit','public.browse',admin),{code:'forbidden'});
 assert.equal(writes,0);
});
