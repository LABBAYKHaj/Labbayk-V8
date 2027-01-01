// Fabrique les interfaces JavaScript a partir du Candid emis par le compilateur (types non recursifs).
const fs=require("node:fs"),path=require("node:path"),mo=require("motoko");
const primitives={null:"Null",bool:"Bool",nat:"Nat",int:"Int",nat8:"Nat8",nat16:"Nat16",nat32:"Nat32",nat64:"Nat64",int8:"Int8",int16:"Int16",int32:"Int32",int64:"Int64",float32:"Float32",float64:"Float64",text:"Text",reserved:"Reserved",empty:"Empty"};
const label=s=>s.startsWith('"')?JSON.parse(s):s;
function generate(name){
 const ast=mo.parseCandid(fs.readFileSync(path.join(__dirname,name,"build",name+".did"),"utf8"));
 const defs=new Map(ast.args.filter(x=>x.name==="TypD").map(x=>x.args));
 const expr=(x,stack=[])=>{
  if(x==="PrincipalT")return "IDL.Principal"; if(x==="BlobT")return "IDL.Vec(IDL.Nat8)"; if(typeof x==="string")throw Error("unknown "+x);
  const a=x.args||[];
  switch(x.name){
   case "PrimT":if(a[0]==="blob")return "IDL.Vec(IDL.Nat8)";if(!primitives[a[0]])throw Error(a[0]);return "IDL."+primitives[a[0]];
   case "VarT":if(stack.includes(a[0]))throw Error("recursive "+a[0]);return expr(defs.get(a[0]),[...stack,a[0]]);
   case "VecT":return "IDL.Vec("+expr(a[0],stack)+")"; case "OptT":return "IDL.Opt("+expr(a[0],stack)+")";
   case "RecordT":if(a.length&&a.every((f,i)=>f.name===String(i)))return "IDL.Tuple("+a.map(f=>expr(f.args[0],stack)).join(",")+")";
    return "IDL.Record({"+a.map(f=>JSON.stringify(label(f.name))+":"+expr(f.args[0],stack)).join(",")+"})";
   case "VariantT":return "IDL.Variant({"+a.map(f=>JSON.stringify(label(f.name))+":"+expr(f.args[0],stack)).join(",")+"})";
   case "ServT":return "IDL.Service({"+a.map(f=>JSON.stringify(label(f.name))+":"+expr(f.args[0],stack)).join(",")+"})";
   case "FuncT":{const inputs=[],outputs=[],modes=[];
    for(const v of a){if(typeof v==="string"&&/^\s*(query|composite_query|oneway)$/.test(v))modes.push(v.trim());else if(v?.name==="Named")inputs.push(expr(v.args[1],stack));else outputs.push(expr(v,stack))}
    return "IDL.Func(["+inputs.join(",")+"],["+outputs.join(",")+"],"+JSON.stringify(modes)+")"}
   default:throw Error("unknown AST "+JSON.stringify(x).slice(0,200));
  }};
 const service=defs.get(name); if(service?.name!=="ServT")throw Error("missing service "+name);
 fs.writeFileSync(path.join(__dirname,name,"build",name+".idl.cjs"),"// Genere depuis "+name+".did ; ne pas modifier.\nexports.idlFactory = ({IDL}) => "+expr(service)+";\n");
 return [...service.args].length}
for(const n of ["Entreprise","Temoin","Commerce"])console.log("interface JS",n,generate(n),"methodes");
