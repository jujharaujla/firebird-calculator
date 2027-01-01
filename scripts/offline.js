// A separate worker below /handheld/ owns the calculator assets.
const prefix='firebird-workspace:'+self.registration.scope+':';
const cacheName=prefix+version;
const paths=new Map(Object.entries(assets).map(([n,integrity])=>[new URL(n,self.registration.scope).href,integrity]));
// The previous Calculator lived at the root. Let an open copy display
// Save & Restart when this workspace takes over, without signalling the
// nested calculator while it installs its own worker for the first time.
self.addEventListener('message',event=>{
  if (event.data!=='firebird-version'||!event.source?.url) return;
  const url=new URL(event.source.url);
  url.search=url.hash='';
  if (url.href===self.registration.scope || url.href===self.registration.scope+'index.html')
    event.source.postMessage({type:'firebird-version',version});
});
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const store=await caches.open(cacheName);
    await store.addAll([...paths].map(([url,integrity])=>
      new Request(url,{integrity,cache:'reload',credentials:'omit'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for (const key of await caches.keys()) {
      if ((key.startsWith(prefix)&&key!==cacheName) || key.startsWith('firebird-assets:'+self.registration.scope+':')) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  if (event.request.method!=='GET') return;
  const url=new URL(event.request.url);
  url.search=url.hash='';
  const path=url.href===self.registration.scope?url.href+'index.html':url.href;
  if (!paths.has(path)) return;
  event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(path))||fetch(event.request)));
});
