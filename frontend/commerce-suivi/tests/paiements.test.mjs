import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paiements,verifier,recu} from '../paiements.js';

const dossier={id:7n,code:'LBK-448877554421',snapshot:{sellerName:'Agence fictive',totalXaf:600000n}};
const payment={id:8n,reservation:7n,amountXaf:200000n,at:1n,atSale:true,note:'<note>',method:[],paidOn:[],
  receipt:'LBR-223344556677',reverseReason:[],reversedAt:[]};
function sample(){
  const l={reservation:7n,version:9007199254740993n,totalXaf:600000n,paidXaf:200000n,dueXaf:400000n,payments:[payment]};
  const a={paymentsLeft:49n,reversalsLeft:50n,addPayment:[],reversePayment:[],reversible:[payment.id]};
  const file={reservation:7n,code:dossier.code,ledger:l,allowed:a,status:{sold:null}};
  const forms=new Map(), calls=[], out={textContent:''};
  const ui={money:n=>String(n)+' FCFA',esc:v=>String(v).replaceAll('<','&lt;'),date:()=> '01/01/2027',
    block:b=>b.length?'Action indisponible':'', current:()=>true, key:()=> 'clé-stable',
    form(label,fields,fn){forms.set(label,fn);return fields},
    root:{querySelector:()=>out},write:async(...args)=>calls.push(args)};
  return {ui,file,l,a,forms,calls,out};
}
function values(changes){
  const fd=new FormData();
  for(const [k,v] of Object.entries({amountXaf:'400000',method:'mobileMoney',paidOn:'2028-02-29',note:'Test',...changes}))fd.set(k,v);
  return fd;
}

test('Versement égal au solde autorisé, type Candid et version exacte',async()=>{
  const {ui,file,calls,forms}=sample();
  paiements(ui,file,dossier,true);
  await forms.get('Enregistrer le versement')(values());
  assert.deepEqual(calls,[['addPayment',7n,'clé-stable',9007199254740993n,
    {amountXaf:400000n,paidOn:20280229,method:{mobileMoney:null},note:'Test'}]]);
});
test('Dépassement, montant nul ou décimal, date, moyen et note invalides refusés avant envoi',async()=>{
  const {ui,file,calls,forms}=sample();
  paiements(ui,file,dossier,true);
  const send=forms.get('Enregistrer le versement');
  await assert.rejects(send(values({amountXaf:'400001'})),/400000 FCFA/);
  for(const change of [{amountXaf:'0'},{amountXaf:'1.5'},{amountXaf:'1e2'},{paidOn:'2027-02-29'},
    {method:'toString'},{note:'a'.repeat(301)}])await assert.rejects(send(values(change)));
  assert.equal(calls.length,0);
});
test('Contre-écriture motivée réservée aux lignes renvoyées comme réversibles',async()=>{
  const {ui,file,a,forms,calls}=sample();
  const html=paiements(ui,file,dossier,true);
  assert.match(html,/À la vente/);
  assert.doesNotMatch(html.slice(html.indexOf('<article')),/<note>|Espèces/);
  const cancel=forms.get('Confirmer l’annulation');
  await assert.rejects(cancel(values({reason:' '})));
  await cancel(values({reason:' Doublon '}));
  assert.deepEqual(calls,[['reversePayment',7n,8n,9007199254740993n,'Doublon']]);
  forms.clear();
  a.reversible=[];
  paiements(ui,file,dossier,true);
  assert(!forms.has('Confirmer l’annulation'));
});
test('Le pèlerin et le vendeur sans autorisation ne voient aucune commande de caisse',()=>{
  const {ui,file,a,forms}=sample();
  paiements(ui,file,dossier,false);
  assert.equal(forms.size,0);
  a.addPayment=a.reversePayment=[{role:null}];
  paiements(ui,file,dossier,true);
  assert.equal(forms.size,0);
  assert.throws(()=>paiements(ui,file,{...dossier,id:9n},false));
});
test('Annulation visible, téléchargement refusé sans créer de document',async()=>{
  const {ui,file,l}=sample();
  l.payments=[{...payment,reverseReason:['Doublon'],reversedAt:[2n]}];
  assert.match(paiements(ui,file,dossier,false),/Doublon/);
  await assert.rejects(recu(file,dossier,8n),/annulé/);
  await assert.rejects(recu(file,dossier,9n));
  await assert.rejects(recu(file,{...dossier,code:'Autre'},8n));
});
test('Vérification publique réduite au numéro, à la date et à la validité',async()=>{
  const {ui,forms,out}=sample();
  ui.call=async(method,receipt)=>{
    assert.equal(method,'verifyReceipt');
    assert.equal(receipt,payment.receipt);
    return {receipt,reversed:true,at:1n,name:'Secret',amountXaf:200000n,code:dossier.code};
  };
  const fd=values({receipt:payment.receipt.toLowerCase()});
  verifier(ui);
  const check=forms.get('Vérifier le reçu');
  await check(fd);
  assert.equal(out.textContent,'Reçu annulé · '+payment.receipt+' · 01/01/2027');
  ui.current=()=>false;
  await check(fd);
  assert.equal(out.textContent,'');
});
