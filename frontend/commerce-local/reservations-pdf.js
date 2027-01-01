// Rendu A4 du LAB. Seule la photographie du contrat fournit le prix et les modalités.
export const warningText='Ce bon enregistre votre demande. Les places restent disponibles à la vente jusqu’à la confirmation de l’agence.';
export const fmt=n=>new Intl.NumberFormat('fr-FR').format(n)+' FCFA';
export const countLabel=n=>n+(n>1?' voyageurs':' voyageur');
export const genderLabel=g=>Object.hasOwn(g,'man')?'Homme':'Femme';
export function bookingDate(value){
  if(value==null)return '';
  if(typeof value==='bigint'){
    return new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Bangui'}).format(new Date(Number(value/1000000n)));
  }
  return String(value).replace(/^(\d{4})(\d{2})(\d{2})$/,'$3/$2/$1');
}
function depositText(b){
 return 'Acompte pour '+countLabel(b.travelers.length)+' · '+fmt(b.depositTotalXaf)+' ('+fmt(b.depositXaf)+' par personne)';
}
export function fromReservation(r){
 const s=r.snapshot;
 return {
   code:r.code,status:Object.keys(r.status)[0],createdAt:r.createdAt,soldAt:r.soldAt[0],paidXaf:r.paidXaf[0],
   travelers:r.travelers.map(t=>({name:t.name,gender:genderLabel(t.gender)})),beds:r.beds[0],
   departure:s.departure[0],returnDate:s.return[0],sellerName:s.sellerName,hotelNames:s.hotelNames,
   offerTitle:s.offerTitle,optionLabel:s.optionLabel,unitPriceXaf:s.unitPriceXaf,totalXaf:s.totalXaf,
   depositXaf:s.depositXaf[0],depositTotalXaf:s.depositTotalXaf[0],paymentInfo:s.paymentInfo
 };
}
export function downloadPDF(reservation,sold){
 const b=fromReservation(reservation);
 const url=URL.createObjectURL(bookingPDF(b,sold)),a=document.createElement("a");
 a.href=url;a.download=(sold?"Confirmation-":"Bon-")+b.code+".pdf";
 document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}


// Pages A4 rasterisées localement pour garder les glyphes et l'écriture arabe du navigateur.
function bookingPDF(b,sold){
 if(sold&&!b.soldAt)throw Error("Vente en attente");
 const sheet=document.createElement("canvas");
 sheet.width=1654;sheet.height=2338;
 const ctx=sheet.getContext("2d",{alpha:false});
 ctx.scale(2,2);
 const green="#074b40",ink="#163933",brass="#936324",pages=[];
 let y;
 function rect(x,top,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,top,w,h)}
 function font(size,bold){ctx.font=`${bold?700:400} ${size}px system-ui, sans-serif`}
 function text(s,x,top,size,color,bold=false,align="left"){
  ctx.fillStyle=color;font(size,bold);ctx.textAlign=align;ctx.fillText(s,x,top);
 }
 function start(){
  rect(0,0,827,1169,"white");rect(0,0,827,145,green);rect(0,145,827,5,"#d6b275");
  text("LABBAYK",52,49,23,"white",true);
  text("LAB · DOCUMENT D’ESSAI",775,47,16,"#f7dcac",true,"right");
  text(sold?"Confirmation de réservation":"Bon de réservation",52,105,36,"white",true);
  text("Nº "+b.code,52,195,24,green,true);
  text(bookingDate(sold?b.soldAt:b.createdAt),775,195,20,ink,false,"right");
  y=231;
  if(b.status==="cancelled"){
   rect(52,y,723,47,"#ffefeb");text("RÉSERVATION ANNULÉE",70,y+30,19,"#972f20",true);
   y+=66;
  }
 }
 function finish(){
  rect(52,1078,723,1,"#bed1c8");
  text("Vérifiez le numéro dans Labbayk pour connaître l’état actuel.",52,1114,16,green);
  text("Page "+(pages.length+1),775,1114,16,brass,true,"right");
  pages.push(Uint8Array.from(atob(sheet.toDataURL("image/jpeg",.92).split(",")[1]),c=>c.charCodeAt(0)));
 }
 function room(h){if(y+h>1060){finish();start()}}
 function section(label){
  room(82);text(label.toUpperCase(),52,y+20,16,brass,true);y+=34;
 }
 function line(value,bold=false,color=ink){
  const size=bold?22:20,rows=[];
  font(size,bold);
  for(const para of String(value).split(/\r?\n/)){
   let row="";
   for(const word of para.trim().split(/\s+/)){
    const next=row?row+" "+word:word;
    if(ctx.measureText(next).width<=720){row=next;continue}
    if(row)rows.push(row);
    row="";
    for(const char of word){
     if(ctx.measureText(row+char).width>720){rows.push(row);row=""}
     row+=char;
    }
   }
   if(row)rows.push(row);
  }
  for(const r of rows){room(32);text(r,52,y+22,size,color,bold);y+=31}
  y+=4;
 }
 start();
 if(!sold){line(warningText,true,green);y+=10}
 section("Agence et séjour");line(b.sellerName,true);
 line(b.offerTitle+(b.optionLabel?" · "+b.optionLabel:""));
 if(b.departure||b.returnDate)line("Départ le "+(bookingDate(b.departure)||"—")+" · Retour le "+(bookingDate(b.returnDate)||"—"));
 if(b.hotelNames.length)line(b.hotelNames.join(" / "));
 if(b.beds)line("Chambre souhaitée · "+b.beds+" lits");
 y+=12;section(countLabel(b.travelers.length));
 b.travelers.forEach((t,i)=>line(`${i+1}. ${t.name} · ${t.gender}${i?"":" · Responsable"}`));
 y+=12;room(99);
 rect(52,y,723,84,"#e8f4ee");
 text(`${b.travelers.length} × ${fmt(b.unitPriceXaf)}`,70,y+31,18,ink);
 text("Total",70,y+64,21,green,true);text(fmt(b.totalXaf),755,y+61,26,green,true,"right");
 y+=102;
 if(sold){
  room(78);
  line("Montant reçu à la vente · "+fmt(b.paidXaf),true,green);
  line((b.status==="cancelled"?"Reste au moment de la vente · ":"Reste à payer · ")+fmt(b.totalXaf-b.paidXaf),true,green);
 }
 if(b.depositXaf)line(depositText(b));
 section("Paiement direct à l’agence");line(b.paymentInfo||"Consultez l’agence pour les modalités de paiement.");
 finish();
 return pdfSheets(pages);
}
// Flux JPEG et table d'adresses PDF. Les chaînes de structure sont exclusivement ASCII.
function pdfSheets(pages){
 const parts=[],offsets=[0];
 let pos=0;
 const put=x=>{parts.push(x);pos+=typeof x==="string"?x.length:x.byteLength};
 function obj(i,body,stream){
  offsets[i]=pos;put(`${i} 0 obj\n${body}\n`);
  if(stream){put("stream\n");put(stream);put("\nendstream\n")}
  put("endobj\n");
 }
 put("%PDF-1.4\n");
 obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
 obj(2,`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${3+i*3} 0 R`).join(" ")}] >>`);
 pages.forEach((bytes,i)=>{
  const n=3+i*3,draw="q 595.28 0 0 841.89 0 0 cm /Sheet Do Q";
  obj(n,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Sheet ${n+1} 0 R >> >> /Contents ${n+2} 0 R >>`);
  obj(n+1,`<< /Type /XObject /Subtype /Image /Width 1654 /Height 2338 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>`,bytes);
  obj(n+2,`<< /Length ${draw.length} >>`,draw);
 });
 const xref=pos;
 put(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
 for(const p of offsets.slice(1))put(String(p).padStart(10,"0")+" 00000 n \n");
 put(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
 return new Blob(parts,{type:"application/pdf"});
}
