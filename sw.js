const CACHE = 'ahwe-v17';
const ASSETS = ['./','./index.html','./board.html','./cards.html','./ludo.html','./style.css','./app.js','./questions.js','./mqtt.min.js','./manifest.webmanifest',
  './Cairo.ttf','./ArefRuqaa-Bold.ttf','./icon-192.png','./icon-512.png','./maskable-512.png',
  './face-a.jpg','./face-h.jpg','./face-both.jpg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c)=>c.addAll(ASSETS)).then(()=>self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k)=>Promise.all(k.filter((x)=>x!==CACHE).map((x)=>caches.delete(x)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then((hit)=> hit || fetch(e.request).then((res)=>{ const cp=res.clone(); if(res && res.ok) caches.open(CACHE).then((c)=>c.put(e.request,cp)).catch(()=>{}); return res; }).catch(()=>caches.match('./index.html'))));
});
