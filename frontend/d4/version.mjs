// La page D4 autorise déjà les images de même origine. Cette petite image
// monochrome identifie la livraison sans ouvrir de nouvelle source dans la CSP.
// Chaque ligne contient un octet et son complément, pour rejeter une autre image.
import {crc32,deflateSync} from 'node:zlib';

function uint32(n){
  const bytes=Buffer.alloc(4);
  bytes.writeUInt32BE(n);
  return bytes;
}
function chunk(type,data){
  const body=Buffer.concat([Buffer.from(type),data]);
  return Buffer.concat([uint32(data.length),body,uint32(crc32(body))]);
}
export function versionPng(id){
  if(!/^[0-9a-f]{16}$/.test(id))throw Error('Identifiant de version invalide');
  const rows=Array.from(Buffer.from(id,'hex'),byte=>Buffer.from([0,byte,255-byte]));
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.from([0,0,0,16, 0,0,0,8, 1,0,0,0,0])),
    chunk('IDAT',deflateSync(Buffer.concat(rows),{level:0})),
    chunk('IEND',Buffer.alloc(0))
  ]);
}
