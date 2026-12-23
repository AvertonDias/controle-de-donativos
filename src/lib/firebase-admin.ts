import type { App } from 'firebase-admin/app';
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { Messaging } from 'firebase-admin/messaging';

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

function getFirebaseProjectId(): string {
  return (
    process.env.ID_DO_PROJETO_FIREBASE?.trim() ||
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    ''
  );
}

export function isAdminConfigured(): boolean {
  const projectId = getFirebaseProjectId();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);
  return Boolean(projectId && clientEmail && privateKey.includes('BEGIN PRIVATE KEY'));
}

export async function getAdminServices(): Promise<FirebaseAdminServices | null> {
  if (!isAdminConfigured()) {
    return null;
  }

  try {
    const [appMod, authMod, firestoreMod, messagingMod] = await Promise.all([
      import('firebase-admin/app'),
      import('firebase-admin/auth'),
      import('firebase-admin/firestore'),
      import('firebase-admin/messaging'),
    ]);

    const projectId = getFirebaseProjectId();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL!.trim();
    const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);

    const app =
      appMod.getApps().length > 0
        ? appMod.getApp()
        : appMod.initializeApp({
            credential: appMod.cert({
              projectId,
              clientEmail,
              privateKey,
            }),
            projectId,
          });

    return {
      app,
      auth: authMod.getAuth(app),
      db: firestoreMod.getFirestore(app),
      messaging: messagingMod.getMessaging(app),
    };
  } catch (err) {
    console.error('Erro ao inicializar Firebase Admin SDK:', err);
    return null;
  }
}
