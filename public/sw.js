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

// Manipulador de clique na notificação push
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes('/') && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('/');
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
    self.registration.showNotification(title, {
      icon: iconUrl,
      badge: iconUrl,
      image: iconUrl,
      vibrate: [200, 100, 200],
      ...options,
    });
  }
});
