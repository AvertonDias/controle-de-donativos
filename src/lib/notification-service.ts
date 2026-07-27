"use client";

import { LedgerEntry } from "./ledger-store";

export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "BNEmLe6Iu26UW0zmatjmd81r6PyGBmWFQusyDvk9RfEXcgzhSh9ScRO1d4emxZpcCXeSxsbuCu5eGK1RNk46lVY";

const NOTIFIED_STORAGE_KEY = "donativos_notified_receipt_ids";

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeToPushNotifications() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return null;
  }
  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const convertedKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedKey
      });
    }
    return subscription;
  } catch (err) {
    console.error("Erro ao inscrever em Web Push com a chave VAPID:", err);
    return null;
  }
}

export function getNotificationPermissionStatus(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      await subscribeToPushNotifications();
    }
    return permission;
  } catch (err) {
    console.error("Erro ao solicitar permissão de notificação:", err);
    return Notification.permission;
  }
}

export async function sendReceiptNotification(title: string, body: string, tag?: string) {
  if (getNotificationPermissionStatus() !== 'granted') {
    return false;
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const iconUrl = origin ? `${origin}/Icon.png` : '/Icon.png';
  const badgeUrl = origin ? `${origin}/controne%20de%20donativos%20pb.png` : '/controne%20de%20donativos%20pb.png';

  const options: any = {
    body,
    icon: iconUrl,
    badge: badgeUrl,
    tag: tag || 'receipt-reminder',
    renotify: true,
    vibrate: [200, 100, 200],
    data: { url: '/' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      if (registration && 'showNotification' in registration) {
        await registration.showNotification(title, options);
        return true;
      }
    }
    // Fallback para Notification API nativa
    new Notification(title, options);
    return true;
  } catch (err) {
    console.error("Erro ao disparar notificação:", err);
    return false;
  }
}

function getNotifiedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(NOTIFIED_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function markAsNotified(id: string) {
  if (typeof window === 'undefined') return;
  try {
    const ids = getNotifiedIds();
    if (!ids.includes(id)) {
      ids.push(id);
      localStorage.setItem(NOTIFIED_STORAGE_KEY, JSON.stringify(ids));
    }
  } catch (e) {
    console.error("Erro ao salvar ID notificado:", e);
  }
}

/**
 * Verifica registros de recibos/donativos e agenda ou dispara
 * notificação push para as 11:00 da manhã no dia seguinte ao vencimento.
 */
export function checkAndTriggerReceiptReminders(
  entries: LedgerEntry[],
  remindersEnabled: boolean = true,
  reminderTimeStr: string = "11:00"
) {
  if (typeof window === 'undefined' || !remindersEnabled) return;
  if (getNotificationPermissionStatus() !== 'granted') return;

  const [targetHour, targetMinute] = reminderTimeStr.split(':').map(Number);
  const now = new Date();
  const notifiedIds = getNotifiedIds();

  entries.forEach((entry) => {
    // Usar dueDate se definido, ou a própria data do registro
    const baseDateStr = entry.dueDate || entry.date;
    if (!baseDateStr) return;

    // A data base é no formato YYYY-MM-DD (ex: 2026-07-28)
    const [year, month, day] = baseDateStr.split('-').map(Number);
    if (!year || !month || !day) return;

    // O dia seguinte ao vencimento às 11:00 AM
    const nextDay11AM = new Date(year, month - 1, day + 1, targetHour || 11, targetMinute || 0, 0);

    const receiptKey = `${entry.id}_${baseDateStr}`;
    if (notifiedIds.includes(receiptKey)) return;

    const timeDiffMs = nextDay11AM.getTime() - now.getTime();

    // Se já passou do dia seguinte às 11:00 AM, mas está dentro dos últimos 7 dias
    const maxPastMs = 7 * 24 * 60 * 60 * 1000;
    if (timeDiffMs <= 0 && Math.abs(timeDiffMs) <= maxPastMs) {
      const formattedDate = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
      sendReceiptNotification(
        "🔔 Lembrete de Recibo Vencido",
        `O recibo/lançamento do dia ${formattedDate} venceu ontem. Confira as pendências no Controle de Donativos.`,
        `receipt-${entry.id}`
      );
      markAsNotified(receiptKey);
    } else if (timeDiffMs > 0 && timeDiffMs <= 24 * 60 * 60 * 1000) {
      // Se falta menos de 24 horas para o horário das 11:00 AM do dia seguinte, agendamos um timer local
      setTimeout(() => {
        const formattedDate = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
        sendReceiptNotification(
          "🔔 Lembrete de Recibo Vencido",
          `O recibo/lançamento do dia ${formattedDate} venceu ontem. Confira as pendências no Controle de Donativos.`,
          `receipt-${entry.id}`
        );
        markAsNotified(receiptKey);
      }, timeDiffMs);
    }
  });
}
