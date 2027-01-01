// Loopback only. Never serve arbitrary files from the calculator checkout.
import { createReadStream } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname,join,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const kit=process.argv.includes('--offline-kit');
const app=kit?join(root,'firebird-calculator'):process.argv.includes('--dist')?join(root,'dist'):root;
const firebird=kit?join(app,'handheld'):resolve(process.env.FIREBIRD_ROOT||
  join(root,'calculator',process.argv.includes('--dist')?'dist':'web'));
const port=Number(process.env.FIREBIRD_PORT??8791);
if (!Number.isInteger(port)||port<1||port>65535) throw Error('Use a FIREBIRD_PORT between 1 and 65535.');
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml',
  '.webmanifest':'application/manifest+json','.txt':'text/plain','.png':'image/png','.woff2':'font/woff2',
  '.wasm':'application/wasm','.gz':'application/gzip','.zip':'application/zip','.bin':'application/octet-stream'};
const files=new Map();
async function collect(dir,path) {
  for (const item of await readdir(dir,{withFileTypes:true})) {
    if (/^\.|^node_modules$/.test(item.name)) continue;
    const name=join(dir,item.name),key=path+item.name;
    if (item.isDirectory() && /^(?:assets|licenses|runtime|[a-f0-9]{16})$/.test(item.name)) {
      await collect(name,key+'/');
    } else if (item.isFile() && types[extname(name)] && (!name.endsWith('.bin')||item.name==='calculator.bin')) {
      files.set(key,name);
    }
  }
}
await collect(app,'/firebird-calculator/');
await collect(firebird,'/firebird-calculator/handheld/');
for (const name of ['firebird-offline.zip','firebird-source.tar.gz']) {
  const src=files.get('/firebird-calculator/handheld/'+name);
  if (src)files.set('/firebird-calculator/'+name,src);
}
const server=createServer((req,res)=>{
  res.setHeader('Cross-Origin-Opener-Policy','same-origin');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; frame-ancestors 'self'; img-src 'self' data: blob:; base-uri 'none'; form-action 'none'");
  res.setHeader('Cache-Control','no-cache');
  const host=req.headers.host?.toLowerCase();
  if (!['127.0.0.1:'+port,'localhost:'+port].includes(host)) return res.writeHead(403).end();
  if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405,{Allow:'GET, HEAD'}).end();
  let path=req.url.split('?')[0];
  if (path==='/'||path==='/firebird-calculator') return res.writeHead(302,{Location:'/firebird-calculator/'}).end();
  if (path.endsWith('/')) path+='index.html';
  const file=files.get(path);
  if (!file) return res.writeHead(404).end();
  res.setHeader('Content-Type',types[extname(file)]+(/^\.(js|css|html|txt)$/.test(extname(file))?'; charset=utf-8':''));
  if (req.method==='HEAD') return res.end();
  createReadStream(file).on('error',()=>res.destroy()).pipe(res);
});
server.on('error',error=>{
  console.error(error.code==='EADDRINUSE'?'Port '+port+' is already in use. Close another copy of Firebird or set FIREBIRD_PORT.':error.message);
  process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>console.log('Firebird ready at http://127.0.0.1:'+port+'/firebird-calculator/\nPress Ctrl+C to stop.'));
