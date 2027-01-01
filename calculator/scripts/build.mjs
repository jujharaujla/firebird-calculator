// The release includes only the application and its corresponding source.
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync,
         rmSync, writeFileSync, utimesSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const app = [
  '.nojekyll','index.html','terms.html','privacy.html','licenses.html','manifest.webmanifest',
  'theme.css','styles.css','display.css','handheld.css','information.css','documents.css','catalog.css','device-ui.css','assets/firebird.svg',
  'assets/qt-keys.css','assets/qt-keys.png','assets/qt-active.png',
  'assets/app-192.png','assets/app-512.png','assets/inter.woff2','assets/source-sans.woff2',
  ...'activities algebra analysis answer-data app artwork binary boot-options calc-panels calculate-menu calculator capture catalog complex constructions controller data-plot descriptive desktop device-ui distributions documents emulator engine extrema finance function-table functions games geometry geometry-curves geometry-view graph-equations graph-tools graph-trace history home input keypad library mac-package machine math-layout matrices menu-symbols note-data notes number-tools operations panels plot polynomial ports rational recovery regression relations resources sheet solve sorter statistics storage systems touchpad ui units updates versions worker workspace'
    .split(' ').map(name=>name+'.js'),
  ...'puzzles emscripten gcc-runtime gif-h gpl-3.0 inter source-sans libgloss llvm llvm-abi musl newlib zlib'
    .split(' ').map(name=>'licenses/'+name+'.txt'),
];
const runtime = ['runtime/firebird.js','runtime/firebird.wasm','runtime/calculator.bin'];
const source = [
  ...app.map(file=>'web/'+file),
  'README.md','LICENSE','package.json','package-lock.json','build-wasm.sh','server.mjs',
  'scripts/firebird-keypad.py','scripts/check-mac.mjs',
  ...'Keypad NAlphaButton NBigButton NNumButton NButton NDualButton Touchpad Firebird/Emu/Emu Firebird/Emu/EmuScreen'
    .split(' ').map(name=>'source/qml/'+name+'.qml'),
  'source/qml/Firebird/Emu/qmldir','source/resources/keyimages/License.txt',
  ...'questionmark catalog flag templates contrast_minus contrast_plus context_menu'
    .split(' ').map(name=>'source/resources/keyimages/'+name+'.png'),
  'scripts/build.mjs','scripts/portable.mjs','web/start.js','web/font.css','scripts/offline.js','scripts/check-update.mjs','source/LICENSE','source/browser/bridge.cpp',
  'source/browser/Makefile','firmware/Makefile','firmware/start.S','firmware/rom.ld','firmware/calculator.c','firmware/calculus.h',
  ...'Makefile games.c games.h handheld.c LICENSE.txt README.md verify.py'.split(' ').map(name=>'firmware/samples/'+name),
  'source/core/gif-h/LICENSE','source/core/gif-h/gif.h','source/core/os/os-emscripten.cpp','source/core/os/os.h',
  ...readdirSync('source/core').filter(name=>/^[a-z0-9_]+\.(cpp|c|h|S)$/.test(name)).map(name=>'source/core/'+name),
  ...readdirSync('tests').filter(name=>/^[a-z0-9.-]+\.js$/.test(name)).map(name=>'tests/'+name),
  'tests/fixtures/display.S','tests/fixtures/panel.S','tests/fixtures/receiver.c',
  'scripts/ghidra/UpdateInventory.java','scripts/ghidra/VisualInventory.java','scripts/ghidra/CatalogInventory.java',
];
if (existsSync('playwright.config.js')) source.push('playwright.config.js');
const dist='dist',src='.build/source-package';
const portable=process.argv.includes('--archive');
const sourceURL='https://jujharaujla.github.io/firebird-calculator/firebird-source.tar.gz';
const sourcePage=checked('web/licenses.html').toString().replace(sourceURL,'./firebird-source.tar.gz');
const version = createHash('sha256');
function removeOutput(path) {
  if (existsSync(path) && !lstatSync(path).isDirectory()) throw Error('Invalid build directory ' + path);
  rmSync(path,{recursive:true,force:true});
}
function checked(file) {
  if (!lstatSync(file).isFile()) throw Error('Expected regular file '+file);
  const bytes = readFileSync(file);
  if (bytes.length > 4*1024*1024 || bytes.includes('/'+'Users/') || bytes.includes('PRIVATE'+' KEY-----') ||
      /gh[pousr]_[A-Za-z0-9]{30,}/.test(bytes.toString('latin1'))) throw Error('Unexpected release content in '+file);
  return bytes;
}
function write(file,bytes) {
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,bytes);
}
removeOutput(dist);
removeOutput(src);
// A CDN can hold the previous calculator.js for minutes after serving a new
// index.html. Give every mutually dependent file the same release directory.
// Relative worker, WASM and ROM URLs keep working without a server rewrite.
const bundle=new Map();
if (portable) {
  const {build}=await import('esbuild');
  for (const entry of ['app.js','worker.js']) {
    const result=await build({
      entryPoints:['web/'+entry],target:'es2022',format:'esm',platform:'browser',
      bundle:true,write:false,minify:true,external:['module'],legalComments:'none',
      banner:{js:'/* Firebird Calculator · GPL-3.0 · source and notices in licenses.html */'},
    });
    bundle.set(entry,Buffer.from(result.outputFiles[0].contents));
  }
  bundle.set('firebird.wasm',checked('web/runtime/firebird.wasm'));
} else {
  // npm start also works in a checkout without npm dependencies.
  for (const name of [...app.filter(f=>f.endsWith('.js')),...runtime]) bundle.set(name,checked('web/'+name));
}
const stylePattern=/^  <link rel="stylesheet" href="\.\/([^"]+\.css)">\n/gm;
const sheetFiles=[...checked('web/index.html').toString().matchAll(stylePattern)].map(m=>m[1]);
if (!sheetFiles.length || sheetFiles.some(name=>!app.includes(name))) throw Error('Unexpected stylesheet');
const sheets=['font.css',...sheetFiles].map(name=>checked('web/'+name).toString()).join('\n');
bundle.set('screen.css',Buffer.from(sheets.replaceAll('./assets/','../../assets/')));
bundle.set('runtime/calculator.bin',checked('web/runtime/calculator.bin'));
const bundleHash=createHash('sha256');
for (const [name,body] of bundle) bundleHash.update(name).update(body);
const release='runtime/'+bundleHash.digest('hex').slice(0,16)+'/';
const integrity=body=>'sha256-'+createHash('sha256').update(body).digest('base64');
for (const [name,body] of bundle) {
  write(join(dist,release+name),body);
  version.update(name).update(body);
}
for (const name of [...app,...runtime]) {
  let body = checked('web/'+name);
  if (name==='licenses.html') body=Buffer.from(portable?sourcePage.replace('</main>',
    '<h2>Offline calculator</h2><p><a download href="./firebird-offline.zip">Download Firebird Calculator for offline use</a>. Extract the whole folder, then open index.html. Browser saves stay separate from the website.</p></main>'):sourcePage);
  if (name === 'styles.css') body=Buffer.concat([checked('web/font.css'),body]);
  if (name === 'index.html') body = Buffer.from(body.toString()
    .replace('<html lang="en">','<html lang="en" data-release>')
    .replace('</title>','</title>\n  <link rel="manifest" href="./manifest.webmanifest">\n  <link rel="preload" href="./assets/inter.woff2" as="font" type="font/woff2" crossorigin>')
    .replace(stylePattern,'')
    .replace('<script defer src="./start.js"',`<link rel="stylesheet" href="./${release}screen.css" integrity="${integrity(bundle.get('screen.css'))}">\n  <script type="module" src="./${release}app.js" integrity="${integrity(bundle.get('app.js'))}"`)
    .replace("worker-src 'self' blob:","worker-src 'self'"));
  write(join(dist,name),body);
  version.update(name).update(body);
}
for (const name of source.sort()) {
  const file = join(src,name);
  write(file,checked(name));
  chmodSync(file,name==='build-wasm.sh'?0o755:0o644);
  utimesSync(file,0,0);
}
const gnu = execFileSync('tar',['--version'],{encoding:'utf8'}).includes('GNU tar');
const ids = gnu ? ['--owner=0','--group=0','--numeric-owner'] : ['--uid','0','--gid','0','--uname','root','--gname','root'];
// macOS tar's gzip wrapper writes the current time even with normalized
// input files. Use a timestamp-free header for reproducible downloads.
const tar=execFileSync('tar',['--format=ustar',...ids,'-cf','-','-C',src,...source],{
  env:{...process.env,COPYFILE_DISABLE:'1'},maxBuffer:64*1024*1024,
});
write(dist+'/firebird-source.tar.gz',gzipSync(tar));
// Include only the static entry, styles and explicitly listed assets. A
// portable package must never collect data from a user's calculator folder.
if (portable) {
  const name='Firebird Calculator',root=join('.build',name);
  removeOutput(root);
  const localFiles=app.filter(f=>f.endsWith('.html')||f.endsWith('.css')||f.startsWith('licenses/')||f.startsWith('assets/'));
  localFiles.push('start.js','runtime/file.js');
  for (const file of localFiles) {
    write(join(root,file),file==='licenses.html'?sourcePage:checked('web/'+file));
  }
  write(join(root,'LICENSE'),checked('LICENSE'));
  write(join(root,'firebird-source.tar.gz'),checked(dist+'/firebird-source.tar.gz'));
  write(join(root,'Read Me.txt'),Buffer.from('Open index.html in this folder. Keep the files together.\n\nUse Home > Settings > Storage & backups to export a copy of your work before moving the folder. Local storage depends on the browser and file location.\n\nFirebird Calculator is independent software. See licenses.html for the source and terms.html and privacy.html for site information.\n'));
  const members=[...localFiles,'LICENSE','firebird-source.tar.gz','Read Me.txt'];
  // Use a representable DOS file date, UTC, and stable read permissions.
  for (const path of members) {
    chmodSync(join(root,path),0o644);
    utimesSync(join(root,path),946684800,946684800);
  }
  execFileSync('zip',['-X','-q','../dist/firebird-offline.zip',...members.map(f=>join(name,f))],{
    cwd:'.build',env:{...process.env,COPYFILE_DISABLE:'1',TZ:'UTC'},
  });
}
// Keep the original module paths available to older documents during a
// rollout, but only preload the assets this release actually uses.
const files = app.filter(file=>file!=='.nojekyll' && !file.endsWith('.js') && !sheetFiles.includes(file));
// The information pages load these directly, outside the calculator bundle.
files.push('theme.css','styles.css',...[...bundle.keys()].map(file=>release+file));
const script = checked('scripts/offline.js');
const id = version.update(script).digest('hex').slice(0,16);
// The digest includes the unmarked page. Mark it before calculating the
// worker's integrity table so each open calculator can identify its build.
const index=checked(dist+'/index.html').toString();
if (!index.includes(' data-release>')) throw Error('Missing release marker in the calculator page');
write(dist+'/index.html',index.replace(' data-release>',` data-release="${id}">`));
const hashes=files.map(name=>integrity(checked(join(dist,name))));
write(dist+'/sw.js',`const VERSION = "${id}";\nconst FILES = ${JSON.stringify(files)};\nconst HASHES = ${JSON.stringify(hashes)};\n`+script);
console.log(`Firebird ${id} · ${files.length} offline files · ${source.length} source files`);
