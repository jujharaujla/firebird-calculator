const VERSION = "f7971ca83bc3eaa2";
const FILES = ["index.html","terms.html","privacy.html","licenses.html","manifest.webmanifest","information.css","assets/firebird.svg","assets/qt-keys.png","assets/qt-active.png","assets/app-192.png","assets/app-512.png","assets/inter.woff2","assets/source-sans.woff2","licenses/pyro-puzzles.txt","licenses/emscripten.txt","licenses/gcc-runtime.txt","licenses/gif-h.txt","licenses/gpl-3.0.txt","licenses/inter.txt","licenses/source-sans.txt","licenses/libgloss.txt","licenses/llvm.txt","licenses/llvm-abi.txt","licenses/musl.txt","licenses/newlib.txt","licenses/zlib.txt","runtime/a386a7041e2eb7e4/app.js","runtime/a386a7041e2eb7e4/worker.js","runtime/a386a7041e2eb7e4/firebird.wasm","runtime/a386a7041e2eb7e4/screen.css","runtime/a386a7041e2eb7e4/runtime/calculator.bin"];
const HASHES = ["sha256-lvQvQWntdL9rjI+25rHcwKSdd1+IQzajENRoy1yMA3U=","sha256-YsSb23wchCYHrK0Oqt2OibovELWdpDQww3vEQ2Ayhq8=","sha256-6OE36fRI1d5fDy0DLUQgWBETEyQ/bkkuc4NFmxcHuWs=","sha256-6RUlSV3KAeACKRShxf5hhfTn2AIBwcAjwW1axfTY8k4=","sha256-0LmdJmGu0LZJWhyVK0xJNZn7Lfxz4kvvQXjza8frCkg=","sha256-oxKlXhq/+AV0EGUtPJPRAJ/UVHaA4LxYuPJABXNWofU=","sha256-Os/Yl67Brl3mKmS4AR1tKqlDBNYuin1RZJMoaQgOXsY=","sha256-AmgV/72+N8Em6ASBdlpnJAzA9/sSkW+UxrWvEWO5Nas=","sha256-pyAAgmGqLyI4C77pQGGD9XLbNDHC10a6th6ZzsGaQEc=","sha256-Ke/Kl6djedvTzbGOE1cCTtlONKR8JOTwvZEq9Ua7VX0=","sha256-L+kh4HhfAHb+EQabnhqAbz6Ei71cffE/VWQFtprIX1E=","sha256-dgc1Txx8Ov+qg9XvvHCzVSjV9KnSl29VN8IaX/ycqpA=","sha256-GRQ9ygdZcryE4/2eq3QW3UDMVl3MskNaBEvfq+Bgx9U=","sha256-4+u5UyW/GthNSM0JiiN1hqxV43qx8QP24KTfRztrDa4=","sha256-Ygp4CE/HypfAtd6pq/iR8//K39vzBSdvCZycThL8HYY=","sha256-nWtDzk2N4Mh4vxa1TY56ENm9QrdReBU+OvaoFb3JD3Q=","sha256-iNm062BXnBkew5HKBMFhMFctfu3EqG2qWL8oxuFMm80=","sha256-jOtLnuWt7d5Hsx6XXB2QxzrSe2sWWh3NgMfFRetluQM=","sha256-Owpfyj0XlCzeiJBpiJ3tu70HXptZmWjIKpX02UTps0U=","sha256-f6wvbGvEcUTiw16PQRR7PIyJVJDUS0YmalMS/pM2TS4=","sha256-87fz5EJrH6b2AZja563+3ZS3eyjbLRCK3AJTV1AR4P8=","sha256-U53Xrthuik8Sy90ObFDBicfXSEfk/sxkzixu46Ado4s=","sha256-4rNb5J9yhKRbe6yo/Hs6t0QOeQI5KyUopFeBa1uyoVw=","sha256-+bxEI3MjUOsLP37X6R1TAphHb4/sDGxCehwEreImVa8=","sha256-mlm07jrwZwRf4Op4eGIBxC1UdW/kjLzPRPPfw5hHRxc=","sha256-hF78d4V9SF2R+z4LiEqqkpNoxxeugYa2b+HtJJV1MkM=","sha256-DOWrxSTef2QIHh6nuOfum2Hvd+fPDy6aErzwmPO/I1E=","sha256-mn5X94tqOcbH3OtAIoa3nPwW+CW8CZ7OK1Gy3KzsJKQ=","sha256-i0zDaWpF652Y1WnZ4+dCCauPfrhBbhWU6btgH1kegK8=","sha256-IDQjzOsrP1gQF5mDyuaH/SrrcPSzLHXjFRN5vDatPbo=","sha256-ABn0EGrl4woZ+u7l9CUJjrf+byN86elP8wuCHK99tjc="];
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
