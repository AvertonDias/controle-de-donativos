"use client";

import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { LedgerEntry } from "./ledger-store";
import { 
  isNativeApp, 
  scheduleNativeNotification, 
  cancelNativeNotification,
  requestNativeNotificationPermission, 
  checkNativeNotificationPermission 
} from "./capacitor-adapter";

export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "BHYvcVHt3JU6LB0SFc3PRjz1vcARMhZz2VDvycQhVSJiaoJs0SxCK0As7ahE6WP2CBzFq7E_xx6TwzG2Ebn4208";

const NOTIFIED_STORAGE_KEY_PREFIX = "donativos_notified_receipt_ids_";
const inFlightReminders = new Set<string>();

interface SaoPauloDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function getSaoPauloNow(date: Date = new Date()): SaoPauloDateParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const getNum = (type: Intl.DateTimeFormatPartTypes, fallback: number) => {
    const val = parts.find((p) => p.type === type)?.value;
    const parsed = val ? Number(val) : NaN;
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  let hour = getNum("hour", 11);
  if (hour === 24) hour = 0;

  return {
    year: getNum("year", date.getUTCFullYear()),
    month: getNum("month", date.getUTCMonth() + 1),
    day: getNum("day", date.getUTCDate()),
    hour,
    minute: getNum("minute", 0),
  };
}

function toSaoPauloDateStr(isoDate: string | undefined | null): string | null {
  if (!isoDate || typeof isoDate !== "string") return null;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return null;
  const sp = getSaoPauloNow(parsed);
  return `${sp.year}-${String(sp.month).padStart(2, "0")}-${String(sp.day).padStart(2, "0")}`;
}

function normalizeEntryDate(val: unknown): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, 10);
}

function getNumericNotificationId(key: string): number {
  let numericId = 0;
  for (let i = 0; i < key.length; i++) {
    numericId = ((numericId << 5) - numericId + key.charCodeAt(i)) & 0x7fffffff;
  }
  return numericId || 1;
}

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
  if (typeof window === 'undefined') {
    return 'unsupported';
  }
  if (isNativeApp()) {
    return 'granted';
  }
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
  if (isNativeApp()) {
    const granted = await requestNativeNotificationPermission();
    return granted ? 'granted' : 'denied';
  }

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

export async function sendReceiptNotification(title: string, body: string, tag?: string): Promise<boolean> {
  if (isNativeApp()) {
    return await scheduleNativeNotification({
      title,
      body,
      extra: { tag: tag || 'receipt-reminder' }
    });
  }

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
    renotify: false,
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

function getScopedStorageKey(subscriberUid?: string, targetUserId?: string): string {
  const s = subscriberUid?.trim() || 'anon';
  const t = targetUserId?.trim() || s;
  return `${NOTIFIED_STORAGE_KEY_PREFIX}${s}_${t}`;
}

function getNotifiedIds(subscriberUid?: string, targetUserId?: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getScopedStorageKey(subscriberUid, targetUserId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function markAsNotified(id: string, subscriberUid?: string, targetUserId?: string) {
  if (typeof window === 'undefined') return;
  try {
    const storageKey = getScopedStorageKey(subscriberUid, targetUserId);
    const ids = getNotifiedIds(subscriberUid, targetUserId);
    if (!ids.includes(id)) {
      ids.push(id);
      // Mantém apenas os últimos 120 registros locais
      const trimmed = ids.length > 120 ? ids.slice(-120) : ids;
      localStorage.setItem(storageKey, JSON.stringify(trimmed));
    }
  } catch (e) {
    console.error("Erro ao salvar ID notificado:", e);
  }
}

export interface ReceiptReminderOptions {
  subscriberUid?: string;
  acceptedTermsAt?: string;
}

/**
 * Verifica se em dias de reunião recentes houve algum recibo/donativo registrado.
 * Se em algum dia de reunião nenhum recibo tiver sido lançado, no dia SEGUINTE à reunião
 * (no horário configurado, no fuso America/Sao_Paulo) envia um único lembrete por pendência.
 */
export function checkAndTriggerReceiptReminders(
  entries: LedgerEntry[],
  remindersEnabled: boolean = true,
  reminderTimeStr: string = "11:00",
  meetingDays: number[] = [],
  loadedMonths?: Set<string>,
  options?: ReceiptReminderOptions & {
    alreadySentDates?: Set<string>;
    onReminderSent?: (dateStr: string) => Promise<void> | void;
    targetUserId?: string;
  }
): () => void {
  if (typeof window === 'undefined' || !remindersEnabled) return () => {};
  if (!Array.isArray(meetingDays) || meetingDays.length === 0) return () => {};
  if (!isNativeApp() && getNotificationPermissionStatus() !== 'granted') return () => {};

  const subscriberUid = options?.subscriberUid;
  const targetUserId = options?.targetUserId;
  const startDateStr = toSaoPauloDateStr(options?.acceptedTermsAt);
  const alreadySentDates = options?.alreadySentDates;

  const [parsedHour, parsedMinute] = (reminderTimeStr || "11:00").split(':').map(Number);
  const targetHour = Number.isFinite(parsedHour) ? parsedHour : 11;
  const targetMinute = Number.isFinite(parsedMinute) ? parsedMinute : 0;

  const spNow = getSaoPauloNow();
  const todayUtcEpoch = Date.UTC(spNow.year, spNow.month - 1, spNow.day);
  const spNowTotalMinutes = spNow.hour * 60 + spNow.minute;
  const targetTotalMinutes = targetHour * 60 + targetMinute;

  const notifiedIds = getNotifiedIds(subscriberUid, targetUserId);
  const scheduledTimers: ReturnType<typeof setTimeout>[] = [];

  // Indexa todas as datas já lançadas de forma normalizada (YYYY-MM-DD)
  const existingDates = new Set<string>();
  for (const e of entries) {
    const normalized = normalizeEntryDate(e?.date);
    if (normalized) existingDates.add(normalized);
  }

  for (let offset = 1; offset <= 4; offset++) {
    const meetingDateUtc = new Date(todayUtcEpoch - offset * 24 * 60 * 60 * 1000);
    const dayOfWeek = meetingDateUtc.getUTCDay();
    if (!meetingDays.includes(dayOfWeek)) continue;

    const year = String(meetingDateUtc.getUTCFullYear());
    const month = String(meetingDateUtc.getUTCMonth() + 1).padStart(2, '0');
    const day = String(meetingDateUtc.getUTCDate()).padStart(2, '0');
    const yearMonthKey = `${year}-${month}`;
    const dateStr = `${yearMonthKey}-${day}`;

    // Nunca notifica reuniões anteriores ao início de uso da conta
    if (startDateStr && dateStr < startDateStr) continue;

    // Nunca dispara se o mês correspondente não foi carregado completamente
    if (loadedMonths && !loadedMonths.has(yearMonthKey)) continue;

    const reminderKey = `meeting_no_receipt_${dateStr}`;
    const nativeId = getNumericNotificationId(`${subscriberUid || 'u'}_${reminderKey}`);

    // Se já existe lançamento nessa data de reunião, cancela eventual agendamento nativo e ignora
    if (existingDates.has(dateStr)) {
      if (isNativeApp()) {
        cancelNativeNotification(nativeId).catch(() => {});
      }
      continue;
    }

    // Evita repetir se já foi notificado localmente ou no Firestore (sentReminders)
    if (notifiedIds.includes(reminderKey) || alreadySentDates?.has(dateStr)) continue;

    const lockKey = `${subscriberUid || 'anon'}:${targetUserId || 'anon'}:${dateStr}`;
    if (inFlightReminders.has(lockKey)) continue;

    const buildNotificationContent = () => {
      const formattedDate = `${day}/${month}/${year}`;
      return {
        title: "🔔 Recibo Pendente de Lançamento",
        body: `Você tem recibos pendentes referentes à reunião de ${offset === 1 ? `ontem (${formattedDate})` : `dia ${formattedDate}`}. Por favor, verifique o Controle de Donativos.`,
      };
    };

    const dispatchOnce = async () => {
      if (inFlightReminders.has(lockKey)) return;
      if (getNotifiedIds(subscriberUid, targetUserId).includes(reminderKey)) return;

      inFlightReminders.add(lockKey);
      try {
        const { title, body } = buildNotificationContent();
        const sent = await sendReceiptNotification(title, body, `meeting-${dateStr}`);
        if (sent) {
          markAsNotified(reminderKey, subscriberUid, targetUserId);
          await options?.onReminderSent?.(dateStr);
        }
      } finally {
        inFlightReminders.delete(lockKey);
      }
    };

    // Se foi há 2-4 dias, ou foi ontem e já passou o horário configurado em São Paulo
    if (offset > 1 || spNowTotalMinutes >= targetTotalMinutes) {
      void dispatchOnce();
    } else {
      // Ainda não chegou o horário de lembrete de hoje (reunião foi ontem)
      const msUntilTarget = (targetTotalMinutes - spNowTotalMinutes) * 60 * 1000;
      if (msUntilTarget > 0 && msUntilTarget <= 24 * 60 * 60 * 1000) {
        if (isNativeApp()) {
          const scheduleAt = new Date(Date.now() + msUntilTarget);
          const { title, body } = buildNotificationContent();
          scheduleNativeNotification({
            id: nativeId,
            title,
            body,
            scheduleAt,
            extra: { tag: `meeting-${dateStr}` }
          }).catch(() => {});
        }

        const timerId = setTimeout(() => {
          void dispatchOnce();
        }, msUntilTarget);
        scheduledTimers.push(timerId);
      }
    }
  }

  return () => {
    scheduledTimers.forEach((timerId) => clearTimeout(timerId));
  };
}

/**
 * Busca diretamente no Firestore os lançamentos dos meses reais que cobrem os últimos 4 dias
 * (no fuso America/Sao_Paulo, resolvendo virada de mês/ano sem depender do cache da tela)
 * e deduplica com `users/{subscriberUid}/sentReminders/{dateStr}`.
 */
export async function checkAndTriggerRecentReceiptReminders(
  firestore: any,
  targetUserId: string | undefined,
  _currentViewEntries: LedgerEntry[],
  _selectedMonth: Date,
  remindersEnabled: boolean = true,
  reminderTimeStr: string = "11:00",
  meetingDays: number[] = [],
  options?: ReceiptReminderOptions
): Promise<() => void> {
  if (typeof window === 'undefined' || !remindersEnabled || !firestore || !targetUserId) {
    return () => {};
  }

  if (!Array.isArray(meetingDays) || meetingDays.length === 0) {
    return () => {};
  }

  const subscriberUid = options?.subscriberUid || targetUserId;

  if (isNativeApp()) {
    const hasPerm = await checkNativeNotificationPermission();
    if (!hasPerm) return () => {};
  } else if (getNotificationPermissionStatus() !== 'granted') {
    return () => {};
  }

  const spNow = getSaoPauloNow();
  const todayUtcEpoch = Date.UTC(spNow.year, spNow.month - 1, spNow.day);
  const startDateStr = toSaoPauloDateStr(options?.acceptedTermsAt);
  const neededMonths = new Map<string, { year: string; month: string }>();
  const candidateMeetingDates: string[] = [];

  for (let offset = 1; offset <= 4; offset++) {
    const d = new Date(todayUtcEpoch - offset * 24 * 60 * 60 * 1000);
    if (!meetingDays.includes(d.getUTCDay())) continue;

    const y = String(d.getUTCFullYear());
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${day}`;

    if (startDateStr && dateStr < startDateStr) continue;

    candidateMeetingDates.push(dateStr);
    neededMonths.set(`${y}-${m}`, { year: y, month: m });
  }

  // Sem reuniões candidatas no período, não precisa ler o Firestore
  if (candidateMeetingDates.length === 0) {
    return () => {};
  }

  const loadedMonths = new Set<string>();
  const combinedMap = new Map<string, LedgerEntry>();

  // Sempre busca os meses reais diretamente no Firestore para nunca depender de lista stale da UI
  await Promise.all(
    Array.from(neededMonths.entries()).map(async ([key, { year, month }]) => {
      try {
        const entriesRef = collection(firestore, 'users', targetUserId, 'donations', year, 'months', month, 'entries');
        const snap = await getDocs(entriesRef);
        loadedMonths.add(key);
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Omit<LedgerEntry, 'id'>;
          const entry: LedgerEntry = { id: docSnap.id, ...data };
          combinedMap.set(entry.id || entry.date, entry);
        });
      } catch (err) {
        console.warn(`Aviso ao carregar lançamentos recentes de ${key} para lembretes:`, err);
      }
    })
  );

  // Verifica marcadores já enviados no Firestore (dedupe entre dispositivos/logins/cron)
  const alreadySentDates = new Set<string>();
  await Promise.all(
    candidateMeetingDates.map(async (dateStr) => {
      try {
        const markerRef = doc(firestore, 'users', subscriberUid, 'sentReminders', dateStr);
        const markerSnap = await getDoc(markerRef);
        if (markerSnap.exists()) {
          alreadySentDates.add(dateStr);
        }
      } catch {
        // Se falhar leitura do marcador, ainda respeita o cache local por usuário
      }
    })
  );

  return checkAndTriggerReceiptReminders(
    Array.from(combinedMap.values()),
    remindersEnabled,
    reminderTimeStr,
    meetingDays,
    loadedMonths,
    {
      subscriberUid,
      targetUserId,
      acceptedTermsAt: options?.acceptedTermsAt,
      alreadySentDates,
      onReminderSent: async (dateStr: string) => {
        try {
          const markerRef = doc(firestore, 'users', subscriberUid, 'sentReminders', dateStr);
          await setDoc(
            markerRef,
            {
              dateStr,
              targetUserId,
              sentAt: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch {
          // Cache local já foi gravado
        }
      },
    }
  );
}
