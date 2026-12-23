import { Capacitor } from '@capacitor/core';
import { LocalNotifications, Channel } from '@capacitor/local-notifications';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

export const ANDROID_RECEIPT_CHANNEL_ID = 'donativos-lembretes-reuniao';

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

/**
 * Inicializa os recursos nativos do Android/Capacitor:
 * - Canal de Notificação de alta prioridade com som e vibração
 * - Barra de status com as cores do app
 * - Tratamento do botão Voltar nativo do Android
 * - Listener para clique em notificações
 */
export async function initializeNativeAndroidFeatures(): Promise<void> {
  if (!isNativeApp()) return;

  try {
    // 1. Esconder Splash Screen após carregamento
    await SplashScreen.hide().catch(() => {});

    // 2. Configurar Barra de Status Nativa do Android
    await StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    await StatusBar.setBackgroundColor({ color: '#1E40AF' }).catch(() => {});

    // 3. Criar Canal de Notificação no Android 8.0+
    const channel: Channel = {
      id: ANDROID_RECEIPT_CHANNEL_ID,
      name: 'Lembretes de Recibos de Reunião',
      description: 'Notificações de lembrete no dia seguinte à reunião se houver recibos pendentes',
      importance: 5, // High / Max notification importance
      visibility: 1, // Public notification on lock screen
      sound: 'beep.wav',
      vibration: true,
      lights: true,
      lightColor: '#2563EB',
    };
    await LocalNotifications.createChannel(channel).catch((err) => {
      console.warn('Erro ao registrar canal de notificação nativo:', err);
    });

    // 4. Configurar clique na notificação nativa
    await LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
      console.log('Notificação nativa clicada:', action);
      if (typeof window !== 'undefined') {
        window.location.href = '/';
      }
    }).catch(() => {});

    // 5. Botão Voltar nativo do Android
    await App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack && window.history.length > 1) {
        window.history.back();
      } else {
        // Se já estiver na tela inicial, minimiza ou fecha o app
        App.exitApp();
      }
    }).catch(() => {});

  } catch (error) {
    console.warn('Erro ao inicializar recursos nativos do Capacitor:', error);
  }
}

/**
 * Solicita permissão nativa de notificação no Android 13+ (POST_NOTIFICATIONS)
 */
export async function requestNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const status = await LocalNotifications.requestPermissions();
    return status.display === 'granted';
  } catch (error) {
    console.error('Erro ao pedir permissão nativa:', error);
    return false;
  }
}

/**
 * Verifica se a notificação nativa está permitida
 */
export async function checkNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const status = await LocalNotifications.checkPermissions();
    return status.display === 'granted';
  } catch {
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
          channelId: ANDROID_RECEIPT_CHANNEL_ID,
          schedule: scheduleObj,
          smallIcon: 'ic_stat_icon_config_sample',
          iconColor: '#2563EB',
          extra,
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

