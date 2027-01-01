const version="0b9f0d9c91b2b479", assets={"runtime/0b9f0d9c91b2b479/keypad.js":"sha256-HozOOl0G717PjS4XOhG5+UI3UOyP7BNKYDVuEYBus+E=","runtime/0b9f0d9c91b2b479/link.js":"sha256-rm9mF7Jql3MP7AviQIb1/AoZYAQ0Y1ylx3v/pK3UbJk=","runtime/0b9f0d9c91b2b479/main.js":"sha256-1vMgQHFBJZjDfAEUBIXGlLJUbpkHKj5YRonTKtVkGzI=","runtime/0b9f0d9c91b2b479/studio.js":"sha256-C3OK3TvjzKZve1D8DU0FkLtXnNFa3Em3iPum3xg3NRU=","runtime/0b9f0d9c91b2b479/compare.js":"sha256-fL2YLwETWNi5sHlPiIJRYNlrsVW7aPOT8ImJi4SL9BE=","runtime/0b9f0d9c91b2b479/usb.js":"sha256-q5o05o0zJCZ6WEMouj7c9QRRLWL7yLo/XemrHyXCFn4=","runtime/0b9f0d9c91b2b479/wire.js":"sha256-tnZnuU4GlWJPdOVFOkXFJbek7YfdpMRFftm4sWQKnJY=","runtime/0b9f0d9c91b2b479/handheld.js":"sha256-bOnlyUXmtnw1OitpMkpLAknHZY1lEUVfUJP508KD55w=","runtime/0b9f0d9c91b2b479/style.css":"sha256-ZmbAVtGhyLGR+TVVONXxMPME1pC7JuKWlrJpR7fQp/o=","runtime/0b9f0d9c91b2b479/workspace.css":"sha256-hOocBG0BSbEJ3eHVOnnikEadhHPS1FtqFCXGA7QkIS8=","runtime/0b9f0d9c91b2b479/info.css":"sha256-yWUnhJR/7epm4VDisWDXG3wjzfLNvQI0zvV7ZrrwG+o=","firebird.svg":"sha256-Os/Yl67Brl3mKmS4AR1tKqlDBNYuin1RZJMoaQgOXsY=","NOTICE.txt":"sha256-DupXkLAB+i/J7cKrRJZ8t61aSL731w7HnfU/hGGzRps=","manifest.webmanifest":"sha256-RCXvg75xMj9ktjSdFQrNqQOD4pogQHu/P/kudEIjnjU=","firebird-samples.zip":"sha256-f7ii8Dn+k97vgf86PW9yrNMpeaZA3iRzZPhMnSvHAWw=","index.html":"sha256-mnCK4ewQOd+tErMdpukyZbcR0p1I3rYuBsxHMxQwQE8=","about.html":"sha256-Ukk4nLSu7TXybxe760vP/x3kFiJouvcKQFdM4mXuMUg=","status.html":"sha256-ZIKza8xAAXWDoDQ29bG8/8L2zHQtWlFeV3SId5l53S0="};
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
