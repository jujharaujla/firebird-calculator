const VERSION = "44db0f38c9296147";
const FILES = ["index.html","terms.html","privacy.html","licenses.html","manifest.webmanifest","styles.css","display.css","handheld.css","information.css","documents.css","catalog.css","device-ui.css","assets/firebird.svg","assets/qt-keys.css","assets/qt-keys.png","assets/qt-active.png","assets/app-192.png","assets/app-512.png","assets/inter.woff2","assets/source-sans.woff2","activities.js","analysis.js","app.js","artwork.js","binary.js","calculator.js","capture.js","catalog.js","desktop.js","device-ui.js","documents.js","emulator.js","engine.js","graph-tools.js","home.js","input.js","keypad.js","library.js","mac-package.js","machine.js","math-layout.js","panels.js","plot.js","ports.js","rational.js","resources.js","sheet.js","sorter.js","storage.js","ui.js","units.js","updates.js","worker.js","workspace.js","licenses/emscripten.txt","licenses/gcc-runtime.txt","licenses/gif-h.txt","licenses/gpl-3.0.txt","licenses/inter.txt","licenses/source-sans.txt","licenses/libgloss.txt","licenses/llvm.txt","licenses/llvm-abi.txt","licenses/musl.txt","licenses/newlib.txt","licenses/zlib.txt","runtime/firebird.js","runtime/firebird.wasm","runtime/calculator.bin"];
// VERSION and FILES are injected by scripts/build.mjs. Only the enumerated
// static application is eligible. Never intercept user files or other sites.
const prefix = 'firebird-assets:' + self.registration.scope + ':';
const cacheName = prefix + VERSION;
const urls = FILES.map(file => new URL(file,self.registration.scope).href);
const index = new URL('index.html',self.registration.scope).href;

self.addEventListener('install',event=>{
  // Publish only a complete local cache. Active calculators keep running
  // and the next navigation can use the update without closing every tab.
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll(urls.map(url=>new Request(url,{cache:'reload',credentials:'omit'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = url.hash = '';
  const path = url.href === self.registration.scope ? index : url.href;
  if (!urls.includes(path)) return;
  event.respondWith(caches.open(cacheName).then(async cache=>
    (await cache.match(path)) || fetch(event.request)));
});
