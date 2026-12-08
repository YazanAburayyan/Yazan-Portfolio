import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve(process.argv.includes('--dist') ? 'dist' : '.');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.pdf':'application/pdf','.xml':'application/xml','.txt':'text/plain'};
createServer(async (request,response) => {
 try {
  const pathname = decodeURIComponent(new URL(request.url,'http://localhost').pathname);
  const target = resolve(root,'.' + (pathname === '/' ? '/index.html' : pathname));
  if (!target.startsWith(root + sep)) { response.writeHead(403); response.end(); return; }
  const body = await readFile(target);
  response.writeHead(200,{'Content-Type':types[extname(target)] || 'application/octet-stream'}); response.end(body);
 } catch { response.writeHead(404); response.end('Not found'); }
}).listen(4173,'127.0.0.1',()=>console.log('Portfolio: http://127.0.0.1:4173'));
