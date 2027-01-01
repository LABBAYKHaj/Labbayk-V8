// Registre de versements externes. Les montants et le solde viennent du service.
const methods = {cash:'Espèces', bankTransfer:'Virement bancaire', mobileMoney:'Mobile Money', other:'Autre'};
const field = (fd,name) => String(fd.get(name) ?? '').trim();
const valid = p => p.reversedAt.length===0 && p.reverseReason.length===0;
const formatDay = day => String(day).replace(/^(\d{4})(\d{2})(\d{2})$/, '$3/$2/$1');
function paymentLabel(p){
  const info=[];
  if(p.atSale)info.push('À la vente');
  if(p.paidOn.length)info.push(formatDay(p.paidOn[0]));
  if(p.method.length)info.push(methods[Object.keys(p.method[0])[0]] ?? 'Autre');
  return info.join(' · ');
}
function checkFile(file,r){
  const l=file.ledger;
  if(file.reservation!==r.id || file.code!==r.code || l.reservation!==r.id ||
    l.totalXaf!==r.snapshot.totalXaf || l.payments.some(p=>p.reservation!==r.id))
    throw Error('Ces versements ne correspondent pas au dossier. Actualisez la page.');
  return l;
}
function paymentInput(fd,due,money){
  const raw=field(fd,'amountXaf'), method=field(fd,'method'), day=field(fd,'paidOn');
  if(!/^[0-9]+$/.test(raw) || BigInt(raw)===0n)throw Error('Saisissez un montant entier supérieur à zéro.');
  const amountXaf=BigInt(raw);
  if(amountXaf>100000000000n)throw Error('Montant hors limite.');
  if(amountXaf>due)throw Error('Le versement dépasse le reste dû de '+money(due)+'.');
  const date=new Date(day+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0,10)!==day || day<'2026-01-01' || day>'2100-12-31')
    throw Error('Vérifiez la date du versement.');
  if(!Object.hasOwn(methods,method))throw Error('Choisissez un moyen de paiement.');
  const note=field(fd,'note');
  if([...note].length>300)throw Error('Limitez la note à 300 caractères.');
  return {amountXaf,paidOn:Number(day.replaceAll('-','')),method:{[method]:null},note};
}

export function paiements(ui,file,reservation,vendeur){
  const l=checkFile(file,reservation), {esc,money,date}=ui, a=file.allowed;
  const cancelled='cancelled' in file.status;
  let html='<section class="card stack"><h2>Versements</h2>'+
    '<div class="grid"><div>Total<br><strong>'+money(l.totalXaf)+'</strong></div>'+
    '<div>Reçu<br><strong>'+money(l.paidXaf)+'</strong></div>'+
    '<div>'+(cancelled?'Solde à l’annulation':'Reste dû')+'<br><strong class="amount">'+money(l.dueXaf)+'</strong></div></div>'+
    '<p class="muted">Les paiements se font directement auprès du vendeur. Labbayk ne transfère ni ne rembourse d’argent.</p>';
  if(vendeur){
    const blocked=ui.block(a.addPayment);
    if(blocked)html+='<p class="muted">Nouveau versement indisponible. '+esc(blocked)+'</p>';
    else if('sold' in file.status && a.paymentsLeft>0n && l.dueXaf>0n){
      const options=Object.entries(methods).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('');
      html+='<details><summary>Noter un versement</summary>'+ui.form('Enregistrer le versement',
        '<label>Montant reçu en FCFA<input name="amountXaf" inputmode="numeric" pattern="[0-9]+" required></label>'+
        '<label>Date du versement<input name="paidOn" type="date" min="2026-01-01" max="2100-12-31" required></label>'+
        '<label>Moyen de paiement<select name="method" required><option value="">Choisir</option>'+options+'</select></label>'+
        '<label>Note sur le reçu (facultatif)<textarea name="note" rows="2"></textarea></label>',
        async fd=>{
          const input=paymentInput(fd,l.dueXaf,money);
          await ui.write('addPayment',file.reservation,ui.key(),l.version,input);
        },'primary')+'</details>';
    }
  }
  if(!l.payments.length)html+='<p class="muted">Aucun versement enregistré.</p>';
  for(const p of l.payments){
    const active=valid(p);
    html+='<article class="card stack"><div class="row"><strong>'+money(p.amountXaf)+'</strong>'+
      '<span class="badge">'+(active?'Enregistré':'Annulé')+'</span></div>'+
      '<div>'+esc(paymentLabel(p))+'</div><div>Reçu nº '+esc(p.receipt)+'</div>'+
      (p.note?'<p dir="auto">'+esc(p.note)+'</p>':'');
    if(!active){
      html+='<p>Annulation du '+esc(date(p.reversedAt[0]))+' · '+esc(p.reverseReason[0])+'</p>';
    }else if(vendeur && 'sold' in file.status && a.reversible.includes(p.id) && a.reversalsLeft>0n && !ui.block(a.reversePayment)){
      html+='<details><summary>Annuler ce versement</summary>'+ui.form('Confirmer l’annulation',
        '<p>Le versement restera dans l’historique et le reçu sera annulé.</p>'+
        '<label>Motif visible du pèlerin<textarea name="reason" required></textarea></label>',
        async fd=>{
          const reason=field(fd,'reason');
          if(!reason || [...reason].length>300)throw Error('Saisissez un motif de 1 à 300 caractères.');
          await ui.write('reversePayment',file.reservation,p.id,l.version,reason);
        },'danger')+'</details>';
    }
    html+='</article>';
  }
  if(vendeur && l.payments.some(valid) && ui.block(a.reversePayment))
    html+='<p class="muted">Annulation indisponible. '+esc(ui.block(a.reversePayment))+'</p>';
  return html+'</section>';
}

export function verifier(ui){
  return '<section class="card stack"><h2>Vérifier un reçu</h2>'+ui.form('Vérifier le reçu',
    '<label>Numéro du reçu<input name="receipt" maxlength="32" placeholder="LBR-…" autocomplete="off" autocapitalize="characters" required></label>',
    async fd=>{
      const code=field(fd,'receipt').toUpperCase(), out=ui.root.querySelector('#receiptResult');
      out.textContent='';
      if(!/^LBR-[A-Z0-9]{12}$/.test(code))throw Error('Vérifiez le numéro du reçu. Il commence par LBR-.');
      const result=await ui.call('verifyReceipt',code);
      if(!ui.current())return;
      if(result.receipt!==code || typeof result.reversed!=='boolean')throw Error('Reçu non reconnu.');
      out.textContent=(result.reversed?'Reçu annulé':'Reçu valide')+' · '+code+' · '+ui.date(result.at);
    },'primary')+'<p id="receiptResult" role="status"></p></section>';
}

// Le texte est dessiné par le navigateur, y compris les noms en écriture arabe.
// La structure PDF ne contient que de l’ASCII et des images JPEG locales.
function pdf(pages){
  let position=0;
  const parts=[], offsets=[0];
  const put=part=>{parts.push(part);position+=typeof part==='string'?part.length:part.byteLength};
  function object(id,content,stream){
    offsets[id]=position;
    put(id+' 0 obj\n<< '+content+(stream?' /Length '+stream.length:'')+' >>\n');
    if(stream){put('stream\n');put(stream);put('\nendstream\n')}
    put('endobj\n');
  }
  put('%PDF-1.4\n');
  object(1,'/Type /Catalog /Pages 2 0 R');
  object(2,'/Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+3*i)+' 0 R').join(' ')+']');
  pages.forEach((data,i)=>{
    const n=3+3*i;
    object(n,'/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Img '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R');
    object(n+1,'/Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',data);
    object(n+2,'','q 595 0 0 842 0 0 cm /Img Do Q');
  });
  const table=position;
  put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(const offset of offsets.slice(1))put(String(offset).padStart(10,'0')+' 00000 n \n');
  put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+table+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}

function receiptPDF(p,reservation){
  const canvas=document.createElement('canvas'), pages=[];
  canvas.width=1190;canvas.height=1684;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.scale(2,2);
  const green='#095546',ink='#173834';
  function draw(text,x,y,size,bold=false,color=ink){
    ctx.font=(bold?'700 ':'400 ')+size+'px system-ui, sans-serif';
    ctx.fillStyle=color;
    ctx.fillText(text,x,y,505);
  }
  let y;
  function begin(){
    ctx.fillStyle='#fff';ctx.fillRect(0,0,595,842);
    ctx.fillStyle=green;ctx.fillRect(0,0,595,114);
    draw('LABBAYK   /   DOCUMENT D’ESSAI',40,39,12,true,'#ebd59d');
    draw('Reçu de versement',40,83,26,true,'#fff');
    draw(p.receipt,40,156,17,true,green);
    draw('Réservation '+reservation.code,40,180,13);
    y=224;
  }
  function end(){
    ctx.fillStyle='#dbebe6';ctx.fillRect(40,754,515,1);
    draw('Vérifiez le numéro dans Labbayk pour connaître la validité actuelle du reçu.',40,782,12);
    draw('Versement direct au vendeur · Page '+(pages.length+1),40,808,12,true,green);
    pages.push(Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.92).split(',')[1]),c=>c.charCodeAt(0)));
  }
  function line(value,bold=false){
    if(y>730){end();begin()}
    draw(value,40,y,15,bold);y+=23;
  }
  function paragraph(text){
    for(const para of text.trim().split(/\s*\n+\s*/)){
      ctx.font='400 15px system-ui, sans-serif';
      let row='';
      for(const char of para){
        if(ctx.measureText(row+char).width>500){line(row);row=''}
        row+=char;
      }
      if(row)line(row);
    }
  }
  begin();
  draw(new Intl.NumberFormat('fr-FR').format(p.amountXaf)+' FCFA',40,y,24,true,green);
  y+=32;line(paymentLabel(p));
  const issued=new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Bangui'}).format(new Date(Number(p.at/1000000n)));
  line('Enregistré le '+issued);
  y+=20;line('Vendeur',true);paragraph(reservation.snapshot.sellerName);
  if(p.note){y+=20;line('Note du vendeur',true);paragraph(p.note)}
  end();
  return pdf(pages);
}

export async function recu(file,reservation,paymentId){
  const l=checkFile(file,reservation);
  const p=l.payments.find(entry=>entry.id===paymentId);
  if(!p || !valid(p) || !/^LBR-[A-Z0-9]{12}$/.test(p.receipt))
    throw Error('Ce reçu est indisponible ou annulé.');
  const link=document.createElement('a'), url=URL.createObjectURL(receiptPDF(p,reservation));
  link.href=url;
  link.download='Recu-'+p.receipt+'.pdf';
  try{document.body.appendChild(link);link.click()}
  finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
}
