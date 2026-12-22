/* Video-Lab Field: App offline verfügbar (Videos liegen in der App-Datenbank, nicht im Cache). */
const C='vlab-field-v1', CORE=['./','index.html','manifest.webmanifest'];
self.addEventListener('install',e=>{ e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('vlab-field')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{ const r=e.request; if(r.method!=='GET') return; const u=new URL(r.url); if(u.origin!==location.origin||!u.pathname.includes('/field/')) return;
  const nav=r.mode==='navigate', key=nav?'index.html':r; if(nav){ e.respondWith(navGo(e,r)); return; }
  e.respondWith(fetch(r).then(res=>{ if(res.ok){ const cp=res.clone(); caches.open(C).then(c=>c.put(key,cp)); } return res; }).catch(()=>caches.match(key).then(m=>m||caches.match('index.html')))); });
/* Seite öffnen: neuste Version, aber höchstens 4 s warten, dann die gespeicherte (wie sw.src.js) */
async function navGo(e,r){ const c=await caches.open(C), old=await c.match('index.html');
  const net=fetch(r).then(async res=>{ if(res.ok){ const p=c.put('index.html',res.clone()); if(old) await p; else e.waitUntil(p.catch(()=>{})); } return res; });
  if(!old) return net; e.waitUntil(net.catch(()=>{})); return Promise.race([net.catch(()=>old),new Promise(q=>setTimeout(()=>q(old),4000))]); }
