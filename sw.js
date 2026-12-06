const CACHE = 'calendario-v189';
const ESSENCIAIS = ['./', './index.html', './manifest.json', './apple-touch-icon.png', './icon-192.png'];
const ESPERA_REDE_MS = 4000;

self.addEventListener('install', e => {

  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(ESSENCIAIS.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith('calendario-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const GUARDAVEIS = /^https:\/\/(www\.gstatic\.com\/firebasejs\/|cdnjs\.cloudflare\.com\/|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/)/;

function guardar(req, res){
  if(res && (res.ok || res.type === 'opaque')){
    const copia = res.clone();
    caches.open(CACHE).then(c => c.put(req, copia)).catch(() => {});
  }
  return res;
}

function paginaPrimeiroRede(req){
  return new Promise(resolve => {
    let respondeu = false;
    const usarGuardada = () => caches.match(req, { ignoreSearch: true })
      .then(r => r || caches.match('./index.html'))
      .then(r => r || caches.match('./'));
    const timer = setTimeout(() => {
      usarGuardada().then(r => { if(r && !respondeu){ respondeu = true; resolve(r); } });
    }, ESPERA_REDE_MS);
    fetch(req).then(res => {
      clearTimeout(timer);
      if(res.ok) guardar(req, res);
      if(!respondeu){ respondeu = true; resolve(res); }
    }).catch(() => {
      clearTimeout(timer);
      usarGuardada().then(r => {
        if(respondeu) return;
        respondeu = true;
        resolve(r || new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="background:#0b0e13;color:#e8eef5;font:16px system-ui;padding:40px 20px;text-align:center">Sem internet. Abra de novo quando a conexão voltar.</body>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
      });
    });
  });
}

function guardadaPrimeiro(req){
  return caches.match(req).then(guardada => {
    const daRede = fetch(req).then(res => guardar(req, res)).catch(() => guardada);
    return guardada || daRede;
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  const mesmoSite = url.origin === self.location.origin;

  if(mesmoSite && url.pathname.endsWith('/versao.json')) return;
  if(req.mode === 'navigate' || (mesmoSite && (url.pathname.endsWith('/') || url.pathname.endsWith('.html')))){
    e.respondWith(paginaPrimeiroRede(req));
    return;
  }
  if(mesmoSite && /\.(png|json|webmanifest|ico|svg)$/.test(url.pathname)){ e.respondWith(guardadaPrimeiro(req)); return; }
  if(GUARDAVEIS.test(req.url)){ e.respondWith(guardadaPrimeiro(req)); return; }

});
