/* ស្មេរអង្គរ offline cache. Bump the version name when files change. */
const CACHE='smer-angkor-v7';
const SHELL=['./','index.html','manifest.webmanifest','img/logo.png','img/logo-sm.png','img/banner.jpg','img/thamupol-chet.jpg','img/bonsab-cheatepul-sneha.jpg','img/kol-kar-duk-noam.jpg','img/rien-pi-kampoul-manus.jpg','img/qr-aba.jpg','img/qr-acleda.jpg','img/qr-wing.jpg','img/icon-192.png','img/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||r.url.includes('/audio/'))return;
  const u=new URL(r.url);const ok=u.origin===location.origin||/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);if(!ok)return;
  e.respondWith(caches.open(CACHE).then(async c=>{const hit=await c.match(r);const net=fetch(r).then(res=>{if(res&&(res.ok||res.type==='opaque'))c.put(r,res.clone());return res}).catch(()=>hit);return hit||net}));
});
