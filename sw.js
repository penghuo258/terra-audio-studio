const version='terra-mix-05-'+self.registration.scope;
const files='./ index.html studio.css terra.css audio.js analysis.js mixlab.js stretch.js app.js storage.js notes.js midi.js pitch.js record.js separate.js 0.png hub.css hub.js ja.js batch.js app.webmanifest icon.svg 192.png 512.png'.split(' ');
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==version&&k.startsWith('terra-mix-')&&k.endsWith('-'+self.registration.scope))await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith((async()=>{
const c=await caches.open(version),cached=await c.match(e.request,{ignoreSearch:true})
if(cached)return cached
const res=await fetch(e.request)
if(res.ok&&['/sep-a.js','/sep-b.js'].some(p=>new URL(e.request.url).pathname.endsWith(p)))try{await c.put(e.request,res.clone())}catch{}
return res})())})
