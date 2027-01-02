// Service de démonstration. Ni proxy, ni écriture, ni appel à Internet Computer.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';

const port = Number(process.argv[2] ?? 4394);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Port local invalide.');
const host = '127.0.0.1:' + port;
const ressources = new Map();
for (const fichier of ['index.html','style.css','app.js','contrat.js','demo.js','avis.js','reclamations.js','agrement.js']) {
  const type = fichier.endsWith('.js') ? 'text/javascript' : fichier.endsWith('.css') ? 'text/css' : 'text/html';
  ressources.set('/' + fichier, {type, corps:readFileSync(new URL(fichier, import.meta.url))});
}
ressources.set('/', ressources.get('/index.html'));
const serveur = createServer((req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('X-Content-Type-Options','nosniff');
  if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
    return res.writeHead(403).end();
  if (req.method !== 'GET') return res.writeHead(405, {Allow:'GET'}).end();
  const fichier = ressources.get(req.url);
  if (!fichier) return res.writeHead(404).end();
  res.writeHead(200, {'Content-Type':fichier.type + '; charset=utf-8'});
  res.end(fichier.corps);
});
serveur.listen(port, '127.0.0.1', () => console.log('Après la vente · http://' + host + '/'));
serveur.on('error', e => { console.error('Ouverture impossible', e.code); process.exitCode=1; });
process.on('SIGTERM', () => serveur.close());
