/* Quelle: vtool-dev/sw.src.js (build.py kopiert sie als sw.js nach vtool). Video-Lab Service Worker: App offline verfügbar; eigene Videos werden nie zwischengespeichert, nur die Beispielvideos der App (a/*.mp4). Staging (/staging/) und Field (eigener Worker) bleiben unberührt. */
const C='vlab-app-v1', CORE=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{ e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('vlab-app')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET') return; const u=new URL(r.url); if(u.origin!==location.origin) return;
  if(u.pathname.includes('/staging/')||u.pathname.includes('/field/')||u.pathname.includes('/s/')) return; // eigene Bereiche, nicht hier zwischenspeichern
  if(/\/a\/[^/]+\.mp4$/i.test(u.pathname)){ e.respondWith(exVid(r,u).catch(()=>fetch(r))); return; } // Beispielvideos der App: einmal laden, danach aus dem Speicher (auch offline)
  if(r.headers.has('range')||/\.(mp4|mov|m4v|webm|mkv)$/i.test(u.pathname)||/version\.json$/.test(u.pathname)) return; // Videos & Update-Prüfung direkt
  const nav=r.mode==='navigate', key=nav?'index.html':r;
  // a/: Schriften und Bilder der App, versioniert über ?v= → zuerst aus dem Speicher, sonst laden und merken (auch offline verfügbar)
  if(/\/a\/[^/]+$/.test(u.pathname)){ e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{ if(res.ok){ const cp=res.clone(); caches.open(C).then(c=>c.put(r,cp)); } return res; }))); return; }
  if(nav){ e.respondWith(navGo(e,r,u)); return; }
  // Zuerst Netz (immer die neuste Version), offline aus dem Speicher
  e.respondWith(fetch(r).then(res=>{ if(res.ok&&(nav||CORE.some(p=>p!=='./'&&u.pathname.endsWith(p)))){ const cp=res.clone(); caches.open(C).then(c=>c.put(key,cp)); } return res; })
    .catch(()=>caches.match(key).then(m=>m||caches.match('index.html'))));
});
/* Seite öffnen: neuste Version aus dem Netz. Ist sie nach 4 s nicht ganz da (schlechter Empfang am Hang), startet die gespeicherte;
   die neue lädt im Hintergrund fertig und gilt ab dem nächsten Start. «Aktualisieren» (?v=…) wartet immer auf das Netz. */
async function navGo(e,r,u){ const c=await caches.open(C), old=await c.match('index.html'), wait=!old||u.searchParams.has('v');
  const net=fetch(r).then(async res=>{ if(res.ok){ const p=c.put('index.html',res.clone()); if(wait) e.waitUntil(p.catch(()=>{})); else await p; } return res; });
  if(wait) return net.catch(x=>{ if(old) return old; throw x; });
  e.waitUntil(net.catch(()=>{})); return Promise.race([net.catch(()=>old),new Promise(q=>setTimeout(()=>q(old),4000))]); }
/* Beispielvideos: ganze Datei beim ersten Laden ohne Range ablegen (am Handy lädt die App sie so herunter), alte Fassungen derselben Datei löschen.
   Aus dem Speicher auch Teilstücke liefern (Range, für <video>). Range ohne Kopie im Speicher: direkt vom Netz. */
async function exVid(r,u){ const c=await caches.open(C), rg=r.headers.get('range'), m=await c.match(u.href);
  if(!m){ if(rg) return fetch(r); const res=await fetch(r);
    if(res.ok&&res.status===200){ const cp=res.clone(); c.put(u.href,cp).then(()=>c.keys()).then(ks=>Promise.all(ks.filter(k=>{ const v=new URL(k.url); return v.pathname===u.pathname&&v.href!==u.href; }).map(k=>c.delete(k)))).catch(()=>{}); }
    return res; }
  if(!rg) return m;
  const b=await m.blob(), q=/bytes=(\d*)-(\d*)/.exec(rg)||[]; let s0=q[1]?+q[1]:null, e0=q[2]?+q[2]:null;
  if(s0==null){ s0=Math.max(0,b.size-(e0||0)); e0=b.size-1; } else if(e0==null||e0>=b.size) e0=b.size-1;
  if(s0>e0||s0>=b.size) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+b.size}});
  return new Response(b.slice(s0,e0+1,'video/mp4'),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':'bytes '+s0+'-'+e0+'/'+b.size,'Content-Length':String(e0-s0+1),'Accept-Ranges':'bytes'}}); }
