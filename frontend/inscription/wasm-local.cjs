'use strict';
// Exécution directe des Wasm Motoko dans V8. Adaptation du banc local de F17.1.
// API IC simulées en mémoire, tables d'appels locales. Ni réseau ni accès à ICP.
// Aucune mesure de débit, de coût, de consensus ou de persistance physique.
const { IDL }=require('@icp-sdk/core/candid');
const { Principal }=require('@icp-sdk/core/principal');
const fs=require('node:fs');
const {randomBytes}=require('node:crypto');
// Uniquement dans la simulation en mémoire. Aucune connexion au service de gestion.
// L'attente asynchrone rend la main aux autres appels avant exécution du rappel.
async function localRand(arg){
  const expected=Buffer.from(IDL.encode([],[]));
  if(!arg.equals(expected))throw Error('raw_rand attend une liste vide');
  return Buffer.from(IDL.encode([IDL.Vec(IDL.Nat8)],[randomBytes(32)]))
}
const bytes=p=>Buffer.from(p.toUint8Array());
const load=x=>typeof x==='string'?fs.readFileSync(x):x;

// Pour la simulation de mise à jour, l'ancienne mémoire doit exister AVANT
// l'initialiseur Wasm de Motoko. Le module déclare une mémoire privée. V8
// permet de reprendre celle-ci par import dans la copie en mémoire. Les
// sections de code, le canister_pre_upgrade et le post_upgrade sont inchangés.
function memoryImport(raw){
  const b=Buffer.from(raw);let i=8;
  const n=()=>{let x=0,j=0,t;do{t=b[i++];x+=(t&127)*2**j;j+=7}while(t&128);return x};
  const leb=x=>{const a=[];do{let v=x&127;x>>>=7;a.push(v+(x?128:0))}while(x);return Buffer.from(a)};
  const parts=[];
  while(i<b.length){const kind=b[i++],size=n();parts.push([kind,b.subarray(i,i+size)]);i+=size}
  const memory=parts.find(([k])=>k===5)?.[1];
  if(!memory||memory[0]!==1)throw Error('Une seule mémoire attendue');
  const out=[b.subarray(0,8)];
  for(let [k,data] of parts){
    if(k===5)continue;
    if(k===2){
      if(data[0]>=127)throw Error('Format des imports non pris en charge');
      data=Buffer.concat([Buffer.from([data[0]+1]),data.subarray(1),Buffer.from('\x03lab\x03mem\x02','latin1'),memory.subarray(1)]);
    }
    out.push(Buffer.from([k]),leb(data.length),data)
  }
  return Buffer.concat(out)
}

class Local {
  constructor(){ this.services=new Map(); this.t=Date.parse('2027-01-01T00:00:00Z');this.serial=1 }
  static create(){return new Local()}
  setTime(t){this.t=Number(t)} getTime(){return this.t} advanceTime(t){this.t+=Number(t)} tick(){}
  tearDown(){this.services.clear()}
  createCanister({sender}={}){
    const id=Principal.fromUint8Array(Uint8Array.from([0,0,0,0,0,0,0,this.serial++,1,1]));
    this.services.set(id.toText(),{id,stable:Buffer.alloc(0),self:bytes(id),owner:sender});
    return id
  }
  service(id){const c=this.services.get(id.toText());if(!c)throw Error('Instance locale absente');return c}
  startCanister({canisterId:id}){this.service(id).stopped=false}
  stopCanister({canisterId:id}){this.service(id).stopped=true}
  upgradeCanister(p){
    const c=this.service(p.canisterId);
    c.ctx={arg:Buffer.from(p.arg||[]),who:bytes(p.sender)};
    c.e.canister_pre_upgrade();
    this.installCode(p,c.e.mem)
  }
  installCode({canisterId:id,wasm,arg,sender},old){
    const c=this.service(id), mod=new WebAssembly.Module(old?memoryImport(load(wasm)):load(wasm));
    const mem=()=>Buffer.from(c.e.mem.buffer);
    const read=(d,n)=>mem().subarray(Number(d),Number(d)+Number(n));
    const ic0={};
    for(const {name,module} of WebAssembly.Module.imports(mod))if(module==='ic0')ic0[name]=()=>{throw Error('API non simulée '+name)};
    for(const [s,k] of Object.entries({msg_arg_data:'arg',msg_caller:'who',msg_reject_msg:'why',canister_self:'self'})){
      const source=()=>k==='self'?c.self:c.ctx[k];
      ic0[s+'_size']=()=>BigInt(source().length);
      ic0[s+'_copy']=(d,i,n)=>source().copy(mem(),Number(d),Number(i),Number(i+n))
    }
    Object.assign(ic0,{
      time:()=>BigInt(this.t)*1000000n,performance_counter:()=>0n,global_timer_set:()=>0n,
      canister_status:()=>1,is_controller:(d,n)=>+(c.owner&&read(d,n).equals(bytes(c.owner))),
      debug_print:()=>{},trap:(d,n)=>{throw Error(read(d,n).toString())},
      msg_reply_data_append:(d,n)=>c.ctx.out.push(Buffer.from(read(d,n))),msg_reply:()=>{c.ctx.replied=true},
      msg_reject:(d,n)=>{throw Error(read(d,n).toString())},
      msg_reject_code:()=>c.ctx.code??0,
      msg_cycles_refunded128:d=>mem().fill(0,Number(d),Number(d)+16),
      stable64_size:()=>BigInt(c.stable.length/65536),
      stable64_grow:n=>{const p=ic0.stable64_size();c.stable=Buffer.concat([c.stable,Buffer.alloc(Number(n)*65536)]);return p},
      stable64_read:(d,i,n)=>c.stable.copy(mem(),Number(d),Number(i),Number(i+n)),
      stable64_write:(i,d,n)=>read(d,n).copy(c.stable,Number(i)),
      call_new:(a,b,d,n,ok,oke,err,erre)=>{
        const dest=Principal.fromUint8Array(Uint8Array.from(read(a,b)));
        c.ctx.request={dest,k:read(d,n).toString(),ok,oke,err,erre,data:[]}
      },
      call_data_append:(d,n)=>c.ctx.request.data.push(Buffer.from(read(d,n))),
      call_on_cleanup:()=>{},call_with_best_effort_response:()=>{},
      call_cycles_add128:(h,l)=>{if(h||l)throw Error('Aucun transfert dans le LAB')},
      call_perform:()=>{c.ctx.queue.push(c.ctx.request); c.ctx.request=null; return 0}
    });
    c.e=new WebAssembly.Instance(mod,{ic0,lab:{mem:old}}).exports;
    c.ctx={arg:Buffer.from(arg||[]),who:bytes(sender)};
    if(old){c.e.canister_post_upgrade()}
    else c.e.canister_init()
  }
  async invoke(c,k,who,arg){
    if(c.stopped){const error=Error('Instance locale arrêtée');error.unavailable=true;throw error}
    const ctx=c.ctx={arg,who,out:[],queue:[],why:Buffer.alloc(0)};
    const update=c.e['canister_update '+k], fn=update||c.e['canister_query '+k];
    if(!fn)throw Error('Méthode absente '+k);
    const snap=update?null:Buffer.from(new Uint8Array(c.e.mem.buffer));
    try{fn()}finally{if(snap)snap.copy(Buffer.from(c.e.mem.buffer))}
    // Laisse les appels en cours se croiser entre envoi et réponse.
    while(ctx.queue.length){
      const q=ctx.queue.shift();
      let reply,code=0;
      try{
        const payload=Buffer.concat(q.data);
        if(q.dest.toText()==='aaaaa-aa'){
          if(q.k!=='raw_rand')throw Error('Méthode de gestion non simulée');
          reply=await localRand(payload)
        }else reply=await this.invoke(this.service(q.dest),q.k,c.self,payload)
      }
      catch(e){if(!e.unavailable)throw e;code=4;reply=Buffer.alloc(0);ctx.why=Buffer.from(e.message)}
      c.ctx=ctx; ctx.arg=reply;ctx.who=bytes(q.dest);ctx.code=code;
      c.e.table.get(code?q.err:q.ok)(code?q.erre:q.oke)
    }
    if(!ctx.replied)throw Error('Pas de réponse de '+k);
    return Buffer.concat(ctx.out)
  }
  createActor({canisterId:id,idlFactory}){
    const c=this.service(id);let who=bytes(Principal.anonymous());
    const actor={setPrincipal:p=>{who=bytes(p)},setIdentity:p=>{who=bytes(p.getPrincipal())}};
    for(const [k,f] of idlFactory({IDL})._fields)actor[k]=async(...args)=>{
      const out=await this.invoke(c,k,who,Buffer.from(IDL.encode(f.argTypes,args)));
      return IDL.decode(f.retTypes,out)[0]
    };
    return actor
  }
}
module.exports={PocketIc:Local,PocketIcServer:{start:()=>({getUrl(){return 'simulation-en-memoire'},stop(){}})}};
