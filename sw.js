// SERVICE WORKER (v5): deixa o app instalável e abrindo rápido, mesmo com internet ruim.
// Estratégia: os arquivos do próprio app ficam guardados no celular; a cada abertura o app usa a cópia
// guardada e, ao mesmo tempo, busca a versão nova no GitHub Pages (que vale na próxima abertura).
// Dados (Firebase) e fontes NÃO passam por aqui: o Firebase tem o próprio cache.
// Ao publicar uma versão nova, aumente o número abaixo para os celulares baixarem tudo de novo.
const VERSAO = 'estoque-lab-v7';
const ARQUIVOS = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './js/app.js', './js/config/firebase-config.js', './js/config/app-config.js',
  './js/core/stock.js', './js/core/relatorio.js', './js/core/dates.js', './js/core/csv.js', './js/core/image.js',
  './js/data/store.js', './js/data/local-store.js', './js/data/firebase-store.js', './js/data/seed.js', './js/data/fila.js',
  './js/ui/dom.js', './js/ui/graficos.js',
  './js/pages/painel.js', './js/pages/registrar.js', './js/pages/itens.js', './js/pages/aulas.js', './js/pages/experimentos.js',
  './js/pages/historico.js', './js/pages/relatorio.js', './js/pages/professores.js', './js/pages/qr.js', './js/pages/contagem.js',
  './icons/icone-192.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Firebase, fontes, CDN: direto pela rede
  e.respondWith(caches.open(VERSAO).then(async (cache) => {
    const guardado = await cache.match(e.request, { ignoreSearch: true });
    const daRede = fetch(e.request).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => guardado);
    return guardado || daRede;
  }));
});
