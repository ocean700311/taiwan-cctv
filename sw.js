// 只存網頁本身，不碰任何影像；有網路一律拿最新的，沒網路才用存檔
const BOX='cctv-1';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
  const key=u.origin+u.pathname;
  // 網頁本身每次都問有沒有新版，不用瀏覽器留的舊檔
  e.respondWith((e.request.mode==='navigate'?fetch(e.request.url,{cache:'no-cache'}):fetch(e.request)).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(BOX).then(b=>b.put(key,c)))}return r}).catch(()=>caches.match(key).then(r=>r||Response.error())));
});
