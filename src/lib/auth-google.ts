import {
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  type Auth,
  type UserCredential,
} from 'firebase/auth';
import { isNativeApp } from '@/lib/capacitor-adapter';

/**
 * Autentica com o Google usando o plugin nativo no APK (Capacitor)
 * e mantém o fluxo padrão via popup na Web/PWA.
 *
 * Com `skipNativeAuth: true`, o plugin nativo devolve o `idToken` do Google
 * e concluímos o login no Firebase JS SDK (`signInWithCredential`), mantendo
 * `useUser()`, Firestore e `getAdditionalUserInfo()` funcionando de forma unificada.
 */
export async function signInWithGoogleUnified(auth: Auth): Promise<UserCredential> {
  if (isNativeApp()) {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    const result = await FirebaseAuthentication.signInWithGoogle({
      skipNativeAuth: true,
    });

    const idToken = result?.credential?.idToken;
    if (!idToken) {
      const err = new Error(
        'Não foi possível obter o token do Google neste aparelho. Confira se o SHA-1 do APK está cadastrado no Firebase.'
      ) as Error & { code?: string };
      err.code = 'auth/missing-google-id-token';
      throw err;
    }

    const credential = GoogleAuthProvider.credential(idToken, result.credential?.accessToken);
    return signInWithCredential(auth, credential);
  }

  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

/**
 * Identifica quando o próprio usuário cancelou a seleção da conta Google
 * (tanto no popup web quanto no seletor nativo do Android).
 */
export function isGoogleAuthCancelled(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; message?: unknown };
  const code = typeof err.code === 'string' ? err.code.toLowerCase() : '';
  const message = typeof err.message === 'string' ? err.message.toLowerCase() : '';

  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code.includes('cancel') ||
    message.includes('cancel') ||
    message.includes('12501') ||
    message.includes('user cancelled')
  );
}
