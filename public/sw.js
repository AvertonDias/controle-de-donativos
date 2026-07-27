// Service Worker para PWA - Controle de Donativos com Suporte a Notificações
const CACHE_NAME = 'donativos-v3';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

// Evento fetch obrigatório para PWA (network-first com fallback para cache)
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).catch(() => {
      return caches.match(event.request);
    })
  );
});

// Manipulador para receber Notificações Web Push mesmo com o aplicativo fechado
self.addEventListener('push', (event) => {
  let data = { title: 'Lembrete de Donativos', body: 'Você tem lembretes de recibos pendentes.' };
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text();
    }
  }

  const origin = self.location ? self.location.origin : '';
  const iconUrl = origin ? `${origin}/Icon.png` : '/Icon.png';
  const badgeUrl = origin ? `${origin}/controne%20de%20donativos%20pb.png` : '/controne%20de%20donativos%20pb.png';

  const options = {
    body: data.body || 'Confira os recibos no Controle de Donativos.',
    icon: iconUrl,
    badge: badgeUrl,
    vibrate: [200, 100, 200],
    data: { url: data.url || '/' },
    renotify: true,
    tag: data.tag || 'donativos-reminder'
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Controle de Donativos', options)
  );
});

// Manipulador de clique na notificação - Abre ou foca o aplicativo
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const urlToOpen = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Procura se o app já tem alguma aba aberta e foca nela
      for (const client of clientList) {
        if ('focus' in client) {
          if ('navigate' in client && !client.url.endsWith(urlToOpen)) {
            client.navigate(urlToOpen);
          }
          return client.focus();
        }
      }
      // Se o app estava totalmente fechado, abre uma nova janela/aba do app
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});

// Recebe mensagens do cliente web para agendar ou disparar notificações
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const { title, options } = event.data;
    const origin = self.location ? self.location.origin : '';
    const iconUrl = origin ? `${origin}/Icon.png` : '/Icon.png';
    const badgeUrl = origin ? `${origin}/controne%20de%20donativos%20pb.png` : '/controne%20de%20donativos%20pb.png';

    self.registration.showNotification(title, {
      icon: iconUrl,
      badge: badgeUrl,
      vibrate: [200, 100, 200],
      renotify: true,
      data: { url: '/' },
      ...options,
    });
  }
});
