import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.FIREBIRD_PORT ?? 8765);
const root = fileURLToPath(new URL(process.argv.includes('--dist') ? './dist/' : './web/', import.meta.url));
const mime = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.wasm':'application/wasm',
  '.woff2':'font/woff2', '.svg':'image/svg+xml', '.txt':'text/plain; charset=utf-8',
  '.zip':'application/zip', '.bin':'application/octet-stream', '.gz':'application/gzip',
  '.webmanifest':'application/manifest+json', '.png':'image/png',
};

const files = new Set();
async function list(prefix = '') {
  for (const entry of await readdir(resolve(root, prefix), {withFileTypes:true})) {
    if (entry.name.startsWith('.')) continue;
    if (entry.isDirectory() && (['assets','licenses','runtime'].includes(entry.name) ||
        prefix==='runtime/' && /^[0-9a-f]{16}$/.test(entry.name))) {
      await list(prefix + entry.name + '/');
    }
    if (entry.isFile() && mime[extname(entry.name)] &&
        (!entry.name.endsWith('.bin') || entry.name === 'calculator.bin')) files.add(prefix + entry.name);
  }
}
await list();
const server = createServer(async (request, response) => {
  response.setHeader('Cross-Origin-Opener-Policy','same-origin');
  response.setHeader('Cross-Origin-Resource-Policy','same-origin');
  response.setHeader('X-Content-Type-Options','nosniff');
  response.setHeader('Referrer-Policy','no-referrer');
  response.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'");
  if (!['GET','HEAD'].includes(request.method)) return response.writeHead(405, {Allow:'GET, HEAD'}).end();
  const pathname = request.url.split('?')[0];
  const file = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (!files.has(file)) return response.writeHead(404).end('Not found');
  const path = resolve(root, file);
  try {
    const {size} = await stat(path);
    response.writeHead(200, {'Content-Type':mime[extname(file)],'Content-Length':size,'Cache-Control':'no-cache'});
    if (request.method === 'HEAD') response.end();
    else createReadStream(path).on('error', () => response.destroy()).pipe(response);
  } catch { response.writeHead(404).end('Not found'); }
});
server.listen(port, '127.0.0.1', () => {
  console.log('Firebird Calculator is ready at http://127.0.0.1:' + server.address().port + '/');
});
