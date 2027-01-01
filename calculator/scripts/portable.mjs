// Prepare an offline, double-clickable calculator. The website uses separate
// ES module bundles and the original WASM and ROM files.
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const bytes = name => readFileSync('web/runtime/'+name).toString('base64');
async function bundle(path,ports) {
  const result = await build({
    entryPoints:['web/'+path],format:'iife',target:'es2022',platform:'browser',
    bundle:true,minify:true,write:false,external:['module'],legalComments:'none',
    define:{'import.meta.url':'location.href'},
    plugins:[{name:'offline-assets',setup(build){
      build.onLoad({filter:/[\\/]ports\.js$/},()=>({contents:ports,loader:'js'}));
    }}],
  });
  return result.outputFiles[0].text;
}
const worker=await bundle('worker.js',`
  function decode(data) {return Uint8Array.from(atob(data),letter=>letter.charCodeAt(0));}
  export const localWorker=null;
  export const localROM=decode("${bytes('calculator.bin')}");
  export const wasmOptions={wasmBinary:decode("${bytes('firebird.wasm')}"),locateFile:name=>name};
`);
const app=await bundle('app.js',`
  export const localWorker=${JSON.stringify(worker)};
  export const localROM=null;
  export const wasmOptions={};
`);
const banner='/* Firebird Calculator · GPL-3.0 · source and notices in licenses.html */\n';
const font=[['Inter','inter','100 900'],['Source Sans 3','source-sans','200 900']].map(([name,file,weight])=>{
  const data=readFileSync('web/assets/'+file+'.woff2').toString('base64');
  return `if (typeof FontFace!=='undefined') {
  const face=new FontFace('${name}',Uint8Array.from(atob("${data}"),c=>c.charCodeAt(0)),{weight:"${weight}"});
  document.fonts.add(face);
  face.load().catch(()=>{});
}\n`;
}).join('');
writeFileSync('web/runtime/file.js',banner+app+font);
console.log('Portable calculator · '+Buffer.byteLength(app+font)+' bytes');
