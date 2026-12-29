// Service Worker para PWA - Controle de Donativos com Suporte a Web Push (FCM)
const CACHE_NAME = 'donativos-v6';

function sanitizeRelativeUrl(raw) {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed;
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => clients.claim())
  );
});

// Evento fetch obrigatório para PWA (network-first com fallback para cache, ignorando rotas /api/)
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  try {
    const url = new URL(event.request.url);
    if (url.pathname.startsWith('/__/') || url.pathname.startsWith('/api/')) return;
  } catch (e) {
    // ignora URL inválida
  }

  event.respondWith(
    fetch(event.request).catch(() => {
      return caches.match(event.request);
    })
  );
});

// Manipulador para receber Notificações Web Push (FCM) mesmo com o aplicativo fechado
self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json() || {};
    } catch (e) {
      payload = { body: event.data.text() };
    }
  }

  const notif = payload.notification || {};
  const dataPayload = payload.data || {};

  const title =
    notif.title ||
    dataPayload.title ||
    payload.title ||
    'Controle de Donativos';

  const body =
    notif.body ||
    dataPayload.body ||
    payload.body ||
    'Confira os recibos no Controle de Donativos.';

  const tag = dataPayload.tag || payload.tag || 'donativos-reminder';
  const rawTargetUrl =
    dataPayload.url ||
    payload.url ||
    (payload.fcmOptions && payload.fcmOptions.link) ||
    '/';
  const targetUrl = sanitizeRelativeUrl(rawTargetUrl);
  const source = dataPayload.source || payload.source || '';

  const origin = self.location ? self.location.origin : '';
  const iconUrl = origin ? `${origin}/Icon.png` : '/Icon.png';
  const badgeUrl = origin
    ? `${origin}/controne%20de%20donativos%20pb.png`
    : '/controne%20de%20donativos%20pb.png';

  const options = {
    body,
    icon: notif.icon || iconUrl,
    badge: badgeUrl,
    vibrate: [200, 100, 200],
    data: { url: targetUrl },
    renotify: true,
    tag,
  };

  event.waitUntil(
    clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Se for evento de equipe e o app já está aberto e em foco,
        // o listener em tempo real da tela já exibe o alerta e notificação.
        const hasFocusedWindow = clientList.some(
          (c) => c.visibilityState === 'visible' && c.focused
        );
        if (source === 'team' && hasFocusedWindow) {
          return Promise.resolve();
        }
        return self.registration.showNotification(title, options);
      })
  );
});

// Manipulador de clique na notificação - Abre ou foca a tela certa com segurança
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl = (event.notification.data && event.notification.data.url) || '/';
  const safePath = sanitizeRelativeUrl(rawUrl);
  const fullTargetUrl = self.location
    ? new URL(safePath, self.location.origin).href
    : safePath;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if ('navigate' in client && client.url !== fullTargetUrl) {
            return client.navigate(fullTargetUrl).then(() => client.focus()).catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(fullTargetUrl);
      }
    })
  );
});

// Recebe mensagens do cliente web para disparar notificações locais via SW
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const { title, options } = event.data;
    const origin = self.location ? self.location.origin : '';
    const iconUrl = origin ? `${origin}/Icon.png` : '/Icon.png';
    const badgeUrl = origin
      ? `${origin}/controne%20de%20donativos%20pb.png`
      : '/controne%20de%20donativos%20pb.png';

    const safeDataUrl = sanitizeRelativeUrl(options && options.data && options.data.url);

    self.registration.showNotification(title, {
      icon: iconUrl,
      badge: badgeUrl,
      vibrate: [200, 100, 200],
      renotify: true,
      ...options,
      data: { ...(options && options.data), url: safeDataUrl },
    });
  }
});
