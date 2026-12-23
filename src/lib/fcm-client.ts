"use client";

import { FirebaseApp } from 'firebase/app';
import { Firestore, doc, setDoc, deleteDoc } from 'firebase/firestore';
import { isSupported, getMessaging, getToken, deleteToken } from 'firebase/messaging';
import { VAPID_PUBLIC_KEY } from './notification-service';
import {
  isNativeApp,
  getAppPlatform,
  ensureNativePushListeners,
  triggerNativePushRegistration,
  checkNativeNotificationPermission,
  getLatestNativePushToken,
} from './capacitor-adapter';

const SYNC_CACHE_PREFIX = 'donativos_fcm_synced_';
const SYNC_INTERVAL_MS = 12 * 60 * 60 * 1000;

interface CachedPushSync {
  token?: string;
  tokenId?: string;
  platform?: string;
  ts?: number;
}

async function hashToken(token: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(token);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .slice(0, 16)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fallback abaixo
    }
  }

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < token.length; i++) {
    const ch = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function readSyncCache(userId: string): CachedPushSync | null {
  try {
    const raw = localStorage.getItem(`${SYNC_CACHE_PREFIX}${userId}`);
    return raw ? (JSON.parse(raw) as CachedPushSync) : null;
  } catch {
    return null;
  }
}

function writeSyncCache(userId: string, data: CachedPushSync) {
  try {
    localStorage.setItem(`${SYNC_CACHE_PREFIX}${userId}`, JSON.stringify(data));
  } catch {
    // ignora erro de quota ou storage bloqueado
  }
}

function clearSyncCache(userId: string) {
  try {
    localStorage.removeItem(`${SYNC_CACHE_PREFIX}${userId}`);
  } catch {
    // ignora erro de storage bloqueado
  }
}

async function persistTokenDoc(
  firestore: Firestore,
  userId: string,
  token: string,
  platform: string,
  forceRefresh: boolean
): Promise<string> {
  const cached = readSyncCache(userId);
  if (
    !forceRefresh &&
    cached?.token === token &&
    cached?.platform === platform &&
    typeof cached?.ts === 'number' &&
    Date.now() - cached.ts < SYNC_INTERVAL_MS
  ) {
    return token;
  }

  const tokenId = await hashToken(token);
  const tokenRef = doc(firestore, 'users', userId, 'fcmTokens', tokenId);
  await setDoc(
    tokenRef,
    {
      token,
      platform,
      userId,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );

  // Se o token mudou neste mesmo aparelho, remove o registro antigo do usuário atual
  if (cached?.tokenId && cached.tokenId !== tokenId) {
    try {
      await deleteDoc(doc(firestore, 'users', userId, 'fcmTokens', cached.tokenId));
    } catch {
      // ignora caso já tenha sido removido pelo servidor
    }
  }

  writeSyncCache(userId, { token, tokenId, platform, ts: Date.now() });
  return token;
}

/**
 * Registra o token FCM do dispositivo atual (Web Push no PWA ou FCM nativo no Capacitor/Android)
 * e persiste em users/{userId}/fcmTokens/{hash} para entrega mesmo com o app fechado.
 */
export async function registerDevicePushToken(
  firebaseApp: FirebaseApp | undefined,
  firestore: Firestore | undefined,
  userId: string | undefined,
  forceRefresh: boolean = false
): Promise<string | null> {
  if (typeof window === 'undefined' || !firestore || !userId) {
    return null;
  }

  // Caminho nativo (APK Android / iOS via @capacitor/push-notifications)
  if (isNativeApp()) {
    try {
      const hasPerm = await checkNativeNotificationPermission();
      if (!hasPerm) return null;

      const platform = getAppPlatform();
      const nativePlatform = platform === 'ios' ? 'ios' : 'android';

      const tokenPromise = new Promise<string | null>((resolve) => {
        let settled = false;
        const finish = (val: string | null) => {
          if (settled) return;
          settled = true;
          resolve(val);
        };

        const timeoutId = setTimeout(() => {
          finish(getLatestNativePushToken());
        }, 6000);

        ensureNativePushListeners({
          onToken: (tokenVal) => {
            persistTokenDoc(firestore, userId, tokenVal, nativePlatform, forceRefresh)
              .then((saved) => {
                clearTimeout(timeoutId);
                finish(saved);
              })
              .catch(() => {
                clearTimeout(timeoutId);
                finish(null);
              });
          },
          onError: () => {
            clearTimeout(timeoutId);
            finish(null);
          },
        })
          .then(async () => {
            const started = await triggerNativePushRegistration();
            if (!started) {
              clearTimeout(timeoutId);
              finish(null);
            }
          })
          .catch(() => {
            clearTimeout(timeoutId);
            finish(null);
          });
      });

      const token = await tokenPromise;
      if (token) {
        await persistTokenDoc(firestore, userId, token, nativePlatform, forceRefresh).catch(() => {});
      }
      return token;
    } catch (err) {
      console.warn('Aviso ao registrar token FCM nativo:', err);
      return null;
    }
  }

  // Caminho Web / PWA (FCM Web via Service Worker)
  if (!firebaseApp) {
    return null;
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return null;
  }
  if (!('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const messagingSupported = await isSupported().catch(() => false);
    if (!messagingSupported) {
      return null;
    }

    let registration = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!registration) {
      registration = await navigator.serviceWorker.register('/sw.js');
    }
    await navigator.serviceWorker.ready;

    const vapidKey = VAPID_PUBLIC_KEY?.trim();
    if (!vapidKey) {
      console.warn('Aviso: NEXT_PUBLIC_VAPID_PUBLIC_KEY não configurada para FCM Web.');
      return null;
    }

    const messaging = getMessaging(firebaseApp);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return null;
    }

    return await persistTokenDoc(firestore, userId, token, 'web', forceRefresh);
  } catch (err) {
    console.warn('Aviso ao registrar token FCM Web Push:', err);
    return null;
  }
}

/**
 * Remove o token FCM deste aparelho da conta atual (ex.: ao sair da conta).
 */
export async function unregisterDevicePushToken(
  firebaseApp: FirebaseApp | undefined,
  firestore: Firestore | undefined,
  userId: string | undefined
): Promise<void> {
  if (typeof window === 'undefined' || !userId) return;

  const cached = readSyncCache(userId);
  clearSyncCache(userId);

  if (firestore && cached?.tokenId) {
    try {
      await deleteDoc(doc(firestore, 'users', userId, 'fcmTokens', cached.tokenId));
    } catch {
      // ignora caso já tenha sido removido ou usuário já sem sessão
    }
  }

  if (!isNativeApp() && firebaseApp) {
    try {
      const supported = await isSupported().catch(() => false);
      if (supported) {
        await deleteToken(getMessaging(firebaseApp)).catch(() => {});
      }
    } catch {
      // ignora erro secundário ao invalidar token local
    }
  }
}
