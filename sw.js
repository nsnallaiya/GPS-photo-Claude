const F=['./','index.html','core.js','stitch.js','app.js','manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open('fm-v1').then(c=>c.addAll(F))));
self.addEventListener('fetch',e=>e.respondWith(fetch(e.request).catch(()=>caches.match(e.request))));
