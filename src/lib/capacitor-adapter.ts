import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications, Channel } from '@capacitor/local-notifications';
import { PushNotifications, type Token, type PushNotificationSchema, type ActionPerformed } from '@capacitor/push-notifications';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

export const ANDROID_RECEIPT_CHANNEL_ID = 'donativos-lembretes-reuniao';
export const ANDROID_TEAM_CHANNEL_ID = 'donativos-equipe';

let nativeInitialized = false;
let pushListenersInitialized = false;
let latestNativeToken: string | null = null;

type NativePushTokenHandler = (token: string) => void;
type NativePushErrorHandler = (error: unknown) => void;
type NativePushForegroundHandler = (notification: PushNotificationSchema) => void;

let currentTokenHandler: NativePushTokenHandler | null = null;
let currentErrorHandler: NativePushErrorHandler | null = null;
let currentForegroundHandler: NativePushForegroundHandler | null = null;

/**
 * Garante que a URL aberta por um toque em notificação seja sempre uma rota interna segura.
 */
export function sanitizeNotificationUrl(raw?: unknown): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed;
}

/**
 * Retorna se o app está rodando dentro do contêiner nativo (Android ou iOS)
 */
export function isNativeApp(): boolean {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform();
}

/**
 * Retorna a plataforma atual ('android', 'ios' ou 'web')
 */
export function getAppPlatform(): string {
  if (typeof window === 'undefined') return 'server';
  return Capacitor.getPlatform();
}

function navigateFromNotification(rawUrl?: unknown) {
  if (typeof window === 'undefined') return;
  const safeUrl = sanitizeNotificationUrl(rawUrl);
  if (window.location.pathname + window.location.search === safeUrl) return;
  window.location.assign(safeUrl);
}

/**
 * Inicializa os canais de notificação nativos (Local + Push FCM) no Android 8.0+.
 */
async function ensureAndroidNotificationChannels(): Promise<void> {
  const receiptChannel: Channel = {
    id: ANDROID_RECEIPT_CHANNEL_ID,
    name: 'Lembretes de Recibos de Reunião',
    description: 'Avisos no dia seguinte à reunião quando houver recibos pendentes',
    importance: 5,
    visibility: 1,
    vibration: true,
    lights: true,
    lightColor: '#2563EB',
  };

  const teamChannel: Channel = {
    id: ANDROID_TEAM_CHANNEL_ID,
    name: 'Atualizações da Equipe',
    description: 'Avisos de novos lançamentos e confirmações entre Secretário e Servo de Contas',
    importance: 5,
    visibility: 1,
    vibration: true,
    lights: true,
    lightColor: '#2563EB',
  };

  await LocalNotifications.createChannel(receiptChannel).catch((err) => {
    console.warn('Aviso ao criar canal de lembretes (LocalNotifications):', err);
  });
  await LocalNotifications.createChannel(teamChannel).catch((err) => {
    console.warn('Aviso ao criar canal da equipe (LocalNotifications):', err);
  });

  await PushNotifications.createChannel(receiptChannel).catch((err) => {
    console.warn('Aviso ao criar canal de lembretes (PushNotifications):', err);
  });
  await PushNotifications.createChannel(teamChannel).catch((err) => {
    console.warn('Aviso ao criar canal da equipe (PushNotifications):', err);
  });
}

/**
 * Inicializa os recursos nativos do Android/Capacitor:
 * - Canais de Notificação de alta prioridade (lembretes e equipe)
 * - Barra de status com as cores do app
 * - Tratamento do botão Voltar nativo do Android
 * - Listeners para toque em notificações locais e push remotas (FCM)
 */
export async function initializeNativeAndroidFeatures(): Promise<void> {
  if (!isNativeApp() || nativeInitialized) return;
  nativeInitialized = true;

  try {
    await SplashScreen.hide().catch(() => {});

    await StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    await StatusBar.setBackgroundColor({ color: '#1E40AF' }).catch(() => {});

    await ensureAndroidNotificationChannels();

    await LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
      const targetUrl = action?.notification?.extra?.url;
      navigateFromNotification(targetUrl);
    }).catch(() => {});

    await ensureNativePushListeners();

    await App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack && window.history.length > 1) {
        window.history.back();
      } else {
        App.exitApp();
      }
    }).catch(() => {});
  } catch (error) {
    nativeInitialized = false;
    console.warn('Erro ao inicializar recursos nativos do Capacitor:', error);
  }
}

/**
 * Garante listeners únicos do @capacitor/push-notifications para token, erro e toque.
 */
export async function ensureNativePushListeners(handlers?: {
  onToken?: NativePushTokenHandler;
  onError?: NativePushErrorHandler;
  onForegroundNotification?: NativePushForegroundHandler;
}): Promise<void> {
  if (!isNativeApp()) return;

  if (handlers?.onToken) currentTokenHandler = handlers.onToken;
  if (handlers?.onError) currentErrorHandler = handlers.onError;
  if (handlers?.onForegroundNotification) currentForegroundHandler = handlers.onForegroundNotification;

  if (pushListenersInitialized) return;
  pushListenersInitialized = true;

  const attached: PluginListenerHandle[] = [];
  try {
    attached.push(
      await PushNotifications.addListener('registration', (token: Token) => {
        if (token?.value) {
          latestNativeToken = token.value;
          currentTokenHandler?.(token.value);
        }
      })
    );

    attached.push(
      await PushNotifications.addListener('registrationError', (err) => {
        console.warn('Aviso ao registrar push nativo (confira google-services.json):', err);
        currentErrorHandler?.(err);
      })
    );

    attached.push(
      await PushNotifications.addListener('pushNotificationReceived', (notification) => {
        currentForegroundHandler?.(notification);
      })
    );

    attached.push(
      await PushNotifications.addListener('pushNotificationActionPerformed', (action: ActionPerformed) => {
        const data = action?.notification?.data as Record<string, unknown> | undefined;
        navigateFromNotification(data?.url);
      })
    );
  } catch (err) {
    pushListenersInitialized = false;
    attached.forEach((h) => {
      h.remove().catch(() => {});
    });
    console.warn('Aviso ao configurar listeners de push nativo:', err);
  }
}

export function getLatestNativePushToken(): string | null {
  return latestNativeToken;
}

/**
 * Solicita permissão nativa de notificação no Android 13+ (POST_NOTIFICATIONS)
 * para push remoto (FCM) e notificações locais.
 */
export async function requestNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    let pushGranted = false;
    try {
      const pushStatus = await PushNotifications.requestPermissions();
      pushGranted = pushStatus.receive === 'granted';
    } catch {
      pushGranted = false;
    }

    let localGranted = false;
    try {
      const localStatus = await LocalNotifications.requestPermissions();
      localGranted = localStatus.display === 'granted';
    } catch {
      localGranted = false;
    }

    return pushGranted || localGranted;
  } catch (error) {
    console.error('Erro ao pedir permissão nativa:', error);
    return false;
  }
}

/**
 * Verifica o estado real da permissão nativa de notificação.
 */
export async function getNativeNotificationPermissionState(): Promise<'granted' | 'denied' | 'default'> {
  if (!isNativeApp()) return 'denied';
  try {
    const pushStatus = await PushNotifications.checkPermissions();
    if (pushStatus.receive === 'granted') return 'granted';
    if (pushStatus.receive === 'denied') return 'denied';
    return 'default';
  } catch {
    try {
      const localStatus = await LocalNotifications.checkPermissions();
      if (localStatus.display === 'granted') return 'granted';
      if (localStatus.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'default';
    }
  }
}

export type ExactAlarmStatus = 'granted' | 'denied' | 'prompt' | 'unsupported';

/**
 * Retorna true apenas quando o app está rodando nativamente no Android.
 */
export function isAndroidNativeApp(): boolean {
  return isNativeApp() && getAppPlatform() === 'android';
}

/**
 * Verifica a permissão de "Alarmes e lembretes" (SCHEDULE_EXACT_ALARM) no Android 12+.
 * No site/PWA e iOS retorna 'unsupported'. Em Android < 12 o plugin retorna 'granted'.
 */
export async function getAndroidExactAlarmStatus(): Promise<ExactAlarmStatus> {
  if (!isAndroidNativeApp()) return 'unsupported';
  try {
    const res = await LocalNotifications.checkExactNotificationSetting();
    const state = res?.exact_alarm;
    if (state === 'granted') return 'granted';
    if (state === 'prompt' || state === 'prompt-with-rationale') return 'prompt';
    return 'denied';
  } catch (error) {
    console.warn('Aviso ao verificar configuração de Alarmes e lembretes:', error);
    return 'unsupported';
  }
}

/**
 * Abre a tela de configurações do sistema "Alarmes e lembretes" no Android 12+.
 */
export async function openAndroidExactAlarmSettings(): Promise<ExactAlarmStatus> {
  if (!isAndroidNativeApp()) return 'unsupported';
  try {
    const res = await LocalNotifications.changeExactNotificationSetting();
    const state = res?.exact_alarm;
    if (state === 'granted') return 'granted';
    if (state === 'prompt' || state === 'prompt-with-rationale') return 'prompt';
    return 'denied';
  } catch (error) {
    console.warn('Aviso ao abrir configuração de Alarmes e lembretes:', error);
    return 'unsupported';
  }
}

/**
 * Verifica se a notificação nativa está permitida
 */
export async function checkNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) return false;
  const state = await getNativeNotificationPermissionState();
  return state === 'granted';
}

/**
 * Dispara o registro do aparelho no FCM nativo via Capacitor.
 */
export async function triggerNativePushRegistration(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const hasPerm = await checkNativeNotificationPermission();
    if (!hasPerm) return false;
    await ensureNativePushListeners();
    await PushNotifications.register();
    return true;
  } catch (err) {
    console.warn('Aviso ao chamar PushNotifications.register():', err);
    return false;
  }
}

/**
 * Dispara ou agenda uma notificação nativa local no Android via Capacitor
 */
export async function scheduleNativeNotification({
  id = Math.floor(Math.random() * 100000),
  title,
  body,
  scheduleAt,
  extra = {}
}: {
  id?: number;
  title: string;
  body: string;
  scheduleAt?: Date;
  extra?: Record<string, any>;
}): Promise<boolean> {
  if (!isNativeApp()) return false;

  try {
    const hasPerm = await checkNativeNotificationPermission();
    if (!hasPerm) {
      const requested = await requestNativeNotificationPermission();
      if (!requested) return false;
    }

    const scheduleObj = scheduleAt ? { at: scheduleAt, allowWhileIdle: true } : undefined;

    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title,
          body,
          channelId: extra?.source === 'team' ? ANDROID_TEAM_CHANNEL_ID : ANDROID_RECEIPT_CHANNEL_ID,
          schedule: scheduleObj,
          smallIcon: 'ic_stat_donativos',
          iconColor: '#2563EB',
          extra: {
            url: '/',
            ...extra,
          },
          autoCancel: true
        }
      ]
    });
    return true;
  } catch (error) {
    console.error('Erro ao agendar notificação nativa:', error);
    return false;
  }
}

/**
 * Cancela uma notificação nativa agendada pelo ID numérico.
 */
export async function cancelNativeNotification(id: number): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id }] });
  } catch {
    // Ignora caso a notificação não exista ou já tenha sido entregue
  }
}
