// VERSION, FILES and HASHES come from scripts/build.mjs. Only the enumerated
// static application is eligible. Never intercept user files or other sites.
const prefix = 'firebird-assets:' + self.registration.scope + ':';
const cacheName = prefix + VERSION;
const urls = FILES.map(file => new URL(file,self.registration.scope).href);
const index = new URL('index.html',self.registration.scope).href;

self.addEventListener('message',event=>{
  if (event.data==='firebird-version'&&event.source)
    event.source.postMessage({type:'firebird-version',version:VERSION});
});

self.addEventListener('install',event=>{
  // Publish only a complete local cache. Active calculators keep running
  // and the next navigation can use the update without closing every tab.
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    // Reject a partial rollout instead of pinning a mixture of old and new
    // files offline. The previous worker stays active until a full install.
    await cache.addAll(urls.map((url,i)=>new Request(url,{
      cache:'reload',credentials:'omit',integrity:HASHES[i],
    })));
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
