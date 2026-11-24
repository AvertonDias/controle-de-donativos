import { cert, getApp, getApps, initializeApp, App } from 'firebase-admin/app';
import { getAuth, Auth } from 'firebase-admin/auth';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import { getMessaging, Messaging } from 'firebase-admin/messaging';

export interface FirebaseAdminServices {
  app: App;
  auth: Auth;
  db: Firestore;
  messaging: Messaging;
}

function normalizePrivateKey(rawKey?: string): string {
  if (!rawKey) return '';
  let key = rawKey.trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, '\n').trim();
}

export function isAdminConfigured(): boolean {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);
  return Boolean(projectId && clientEmail && privateKey.includes('BEGIN PRIVATE KEY'));
}

export function getAdminServices(): FirebaseAdminServices | null {
  if (!isAdminConfigured()) {
    return null;
  }

  try {
    const projectId = process.env.FIREBASE_PROJECT_ID!.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL!.trim();
    const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);

    const app =
      getApps().length > 0
        ? getApp()
        : initializeApp({
            credential: cert({
              projectId,
              clientEmail,
              privateKey,
            }),
            projectId,
          });

    return {
      app,
      auth: getAuth(app),
      db: getFirestore(app),
      messaging: getMessaging(app),
    };
  } catch (err) {
    console.error('Erro ao inicializar Firebase Admin SDK:', err);
    return null;
  }
}
