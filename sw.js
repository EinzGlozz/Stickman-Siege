const CACHE_PREFIX='stickman-siege-';
const CACHE=CACHE_PREFIX+'v28';
const FILES=['./','./index.html','./style.css?v=28','./core.js?v=28','./game.js?v=28','./icon.svg','./icon-192.png','./icon-512.png','./manifest.webmanifest','./assets/patch-magazine.svg','./assets/patch-fire.svg','./assets/patch-garden.svg'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
  event.respondWith((async()=>{
    try{
      const response=await fetch(request);
      if(response.ok){
        const copy=response.clone();
        try{await (await caches.open(CACHE)).put(request,copy);}catch{}
      }
      return response;
    }catch{
      const cache=await caches.open(CACHE);
      return (await cache.match(request))
        || (request.mode==='navigate'&&await cache.match('./index.html'))
        || Response.error();
    }
  })());
});
