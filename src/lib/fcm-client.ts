"use client";

import { FirebaseApp } from 'firebase/app';
import { Firestore, doc, setDoc } from 'firebase/firestore';
import { isSupported, getMessaging, getToken } from 'firebase/messaging';
import { VAPID_PUBLIC_KEY } from './notification-service';
import { isNativeApp } from './capacitor-adapter';

const SYNC_CACHE_PREFIX = 'donativos_fcm_synced_';
const SYNC_INTERVAL_MS = 12 * 60 * 60 * 1000;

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

/**
 * Registra o token FCM Web Push do dispositivo atual e o persiste no Firestore
 * para permitir notificações em segundo plano mesmo com o WebApp fechado.
 */
export async function registerDevicePushToken(
  firebaseApp: FirebaseApp | undefined,
  firestore: Firestore | undefined,
  userId: string | undefined,
  forceRefresh: boolean = false
): Promise<string | null> {
  if (typeof window === 'undefined' || isNativeApp()) {
    return null;
  }
  if (!firebaseApp || !firestore || !userId) {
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

    const messaging = getMessaging(firebaseApp);
    const token = await getToken(messaging, {
      vapidKey: VAPID_PUBLIC_KEY,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return null;
    }

    const cacheKey = `${SYNC_CACHE_PREFIX}${userId}`;
    if (!forceRefresh) {
      try {
        const raw = localStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw) as { token?: string; ts?: number };
          if (
            parsed.token === token &&
            typeof parsed.ts === 'number' &&
            Date.now() - parsed.ts < SYNC_INTERVAL_MS
          ) {
            return token;
          }
        }
      } catch {
        // ignora erro de leitura local
      }
    }

    const tokenId = await hashToken(token);
    const tokenRef = doc(firestore, 'users', userId, 'fcmTokens', tokenId);
    await setDoc(
      tokenRef,
      {
        token,
        platform: 'web',
        userId,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    try {
      localStorage.setItem(cacheKey, JSON.stringify({ token, ts: Date.now() }));
    } catch {
      // ignora erro de quota local
    }

    return token;
  } catch (err) {
    console.warn('Aviso ao registrar token FCM Web Push:', err);
    return null;
  }
}
