const version="37823b24caebb528", assets={"runtime/37823b24caebb528/keypad.js":"sha256-z5oPXy9AWozsTEEbC1CsdgNYPEkstFO1OKoosqBBbV8=","runtime/37823b24caebb528/link.js":"sha256-MD44StyLmZnnCeNtrk5T5wHavGc3OINYOKaQLkSiotU=","runtime/37823b24caebb528/main.js":"sha256-nyhdx9aKVXx9xGEdkwvChi+RZHfEhhcGf7Zm9W/RNMc=","runtime/37823b24caebb528/studio.js":"sha256-C3OK3TvjzKZve1D8DU0FkLtXnNFa3Em3iPum3xg3NRU=","runtime/37823b24caebb528/compare.js":"sha256-fL2YLwETWNi5sHlPiIJRYNlrsVW7aPOT8ImJi4SL9BE=","runtime/37823b24caebb528/usb.js":"sha256-q5o05o0zJCZ6WEMouj7c9QRRLWL7yLo/XemrHyXCFn4=","runtime/37823b24caebb528/wire.js":"sha256-tnZnuU4GlWJPdOVFOkXFJbek7YfdpMRFftm4sWQKnJY=","runtime/37823b24caebb528/handheld.js":"sha256-bOnlyUXmtnw1OitpMkpLAknHZY1lEUVfUJP508KD55w=","runtime/37823b24caebb528/style.css":"sha256-lZsb3p3XMR5hKykK1OnbfqFj2QwWtimJv4bWrqsxCdE=","runtime/37823b24caebb528/workspace.css":"sha256-UOGPcIiNw5dTFN4A2qIT2NsFxxFPKmcX2PPs7suK25E=","runtime/37823b24caebb528/info.css":"sha256-Ym+O+24rEWItOq67ebTIhq+6iJalD7rZSnL7anqUTx8=","runtime/37823b24caebb528/theme.css":"sha256-e/AtnU1J2RawCjD389qPDRKM7KUead2xmHqdo6aTWtM=","runtime/37823b24caebb528/inter.woff2":"sha256-dgc1Txx8Ov+qg9XvvHCzVSjV9KnSl29VN8IaX/ycqpA=","firebird.svg":"sha256-Os/Yl67Brl3mKmS4AR1tKqlDBNYuin1RZJMoaQgOXsY=","NOTICE.txt":"sha256-DupXkLAB+i/J7cKrRJZ8t61aSL731w7HnfU/hGGzRps=","manifest.webmanifest":"sha256-RCXvg75xMj9ktjSdFQrNqQOD4pogQHu/P/kudEIjnjU=","firebird-samples.zip":"sha256-f7ii8Dn+k97vgf86PW9yrNMpeaZA3iRzZPhMnSvHAWw=","index.html":"sha256-QEjWIXGxAAyFGODxv3YvgpN+2IS6IhL9+S+tCVtKBYs=","about.html":"sha256-dPXVPOFu0sJigXCtpQ7VvhTnJkz+eR7gwpQ7v07B/ok=","status.html":"sha256-yPkgv73tOTmL5QYrF5H1RItN73YQdf3xPBuBKfFXKAs="};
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
