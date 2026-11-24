"use client";

import { collection, getDocs } from "firebase/firestore";
import { LedgerEntry } from "./ledger-store";
import { 
  isNativeApp, 
  scheduleNativeNotification, 
  requestNativeNotificationPermission, 
  checkNativeNotificationPermission 
} from "./capacitor-adapter";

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

export async function sendReceiptNotification(title: string, body: string, tag?: string) {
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
 * Verifica se em dias de reunião recentes houve algum recibo/donativo registrado.
 * Se em algum dia de reunião nenhum recibo tiver sido marcado, no dia SEGUINTE à reunião 
 * (no horário configurado, ex: 11:00 AM) envia a notificação de lembrete.
 * Retorna uma função de limpeza para cancelar timers agendados caso os dados mudem.
 */
export function checkAndTriggerReceiptReminders(
  entries: LedgerEntry[],
  remindersEnabled: boolean = true,
  reminderTimeStr: string = "11:00",
  meetingDays: number[] = [4, 6],
  loadedMonths?: Set<string>
): () => void {
  if (typeof window === 'undefined' || !remindersEnabled) return () => {};
  if (getNotificationPermissionStatus() !== 'granted') return () => {};

  const [parsedHour, parsedMinute] = (reminderTimeStr || "11:00").split(':').map(Number);
  const targetHour = Number.isFinite(parsedHour) ? parsedHour : 11;
  const targetMinute = Number.isFinite(parsedMinute) ? parsedMinute : 0;
  const now = new Date();
  const notifiedIds = getNotifiedIds();
  const scheduledTimers: ReturnType<typeof setTimeout>[] = [];

  // Verifica os dias recentes (de 1 a 4 dias atrás) para ver se algum era dia de reunião
  for (let offset = 1; offset <= 4; offset++) {
    const meetingDate = new Date(now);
    meetingDate.setDate(now.getDate() - offset);

    const dayOfWeek = meetingDate.getDay(); // 0 = Dom, 1 = Seg, ..., 6 = Sáb
    if (!meetingDays.includes(dayOfWeek)) continue; // Não foi dia de reunião

    const year = meetingDate.getFullYear();
    const month = String(meetingDate.getMonth() + 1).padStart(2, '0');
    const day = String(meetingDate.getDate()).padStart(2, '0');
    const yearMonthKey = `${year}-${month}`;
    const dateStr = `${yearMonthKey}-${day}`;

    // Se temos o controle dos meses carregados e o mês desta data não pôde ser carregado,
    // evita falso positivo de recibo ausente (especialmente na virada de mês)
    if (loadedMonths && !loadedMonths.has(yearMonthKey)) continue;

    // Verifica se já existe algum lançamento cadastrado nessa data de reunião
    const hasEntryForDate = entries.some(e => e.date === dateStr);
    if (hasEntryForDate) continue; // Já foi lançado um recibo para este dia de reunião

    const reminderKey = `meeting_no_receipt_${dateStr}`;
    if (notifiedIds.includes(reminderKey)) continue; // Já notificado para este dia de reunião

    // A notificação deve ocorrer no DIA SEGUINTE à reunião (meetingDate + 1 dia) no horário configurado
    const nextDayTargetTime = new Date(year, meetingDate.getMonth(), meetingDate.getDate() + 1, targetHour, targetMinute, 0);

    const timeDiffMs = nextDayTargetTime.getTime() - now.getTime();

    const buildNotificationContent = () => {
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const meetingDay = new Date(meetingDate.getFullYear(), meetingDate.getMonth(), meetingDate.getDate());
      const diffDays = Math.round((today.getTime() - meetingDay.getTime()) / (1000 * 60 * 60 * 24));
      const formattedDate = `${day}/${month}/${year}`;
      return {
        title: "🔔 Recibo Pendente de Lançamento",
        body: `Você tem recibos pendentes referentes à reunião de ${diffDays <= 1 ? `ontem (${formattedDate})` : `dia ${formattedDate}`}. Por favor, verifique o Controle de Donativos.`,
      };
    };

    // Se já chegou o dia seguinte à reunião e o horário de notificação já passou (ou é agora)
    if (timeDiffMs <= 0) {
      // Notifica se ainda estiver dentro do limite de tempo razoável (últimos 7 dias)
      const maxPastMs = 7 * 24 * 60 * 60 * 1000;
      if (Math.abs(timeDiffMs) <= maxPastMs) {
        const { title, body } = buildNotificationContent();
        sendReceiptNotification(title, body, `meeting-${dateStr}`);
        markAsNotified(reminderKey);
      }
    } else if (timeDiffMs > 0 && timeDiffMs <= 24 * 60 * 60 * 1000) {
      const { title, body } = buildNotificationContent();

      if (isNativeApp()) {
        let numericId = 0;
        for (let i = 0; i < reminderKey.length; i++) {
          numericId = ((numericId << 5) - numericId + reminderKey.charCodeAt(i)) & 0x7fffffff;
        }
        scheduleNativeNotification({
          id: numericId,
          title,
          body,
          scheduleAt: nextDayTargetTime,
          extra: { tag: `meeting-${dateStr}` }
        });
      }

      // Se estamos no dia seguinte à reunião e falta poucas horas para o horário configurado, agendamos o timer
      const timerId = setTimeout(() => {
        const recheckNotified = getNotifiedIds();
        if (recheckNotified.includes(reminderKey)) return;

        sendReceiptNotification(title, body, `meeting-${dateStr}`);
        markAsNotified(reminderKey);
      }, timeDiffMs);

      scheduledTimers.push(timerId);
    }
  }

  return () => {
    scheduledTimers.forEach((timerId) => clearTimeout(timerId));
  };
}

/**
 * Busca no Firestore os lançamentos dos meses reais que cobrem os últimos 4 dias
 * (resolvendo a virada de mês/ano e independentemente do mês selecionado na tela)
 * e executa a checagem de lembretes de recibos pendentes.
 */
export async function checkAndTriggerRecentReceiptReminders(
  firestore: any,
  targetUserId: string | undefined,
  currentViewEntries: LedgerEntry[],
  selectedMonth: Date,
  remindersEnabled: boolean = true,
  reminderTimeStr: string = "11:00",
  meetingDays: number[] = [4, 6]
): Promise<() => void> {
  if (typeof window === 'undefined' || !remindersEnabled || !firestore || !targetUserId) {
    return () => {};
  }

  if (isNativeApp()) {
    const hasPerm = await checkNativeNotificationPermission();
    if (!hasPerm) return () => {};
  } else if (getNotificationPermissionStatus() !== 'granted') {
    return () => {};
  }

  const now = new Date();
  const neededMonths = new Map<string, { year: string; month: string }>();

  for (let offset = 1; offset <= 4; offset++) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const y = d.getFullYear().toString();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    neededMonths.set(`${y}-${m}`, { year: y, month: m });
  }

  const selectedMonthKey = `${selectedMonth.getFullYear()}-${String(selectedMonth.getMonth() + 1).padStart(2, '0')}`;
  const loadedMonths = new Set<string>();
  const combinedMap = new Map<string, LedgerEntry>();

  // Já garante os dados do mês atualmente visualizado na tela
  if (neededMonths.has(selectedMonthKey)) {
    loadedMonths.add(selectedMonthKey);
    currentViewEntries.forEach((entry) => {
      combinedMap.set(entry.id || entry.date, entry);
    });
  }

  // Busca no Firestore os meses necessários (inclui o mês anterior na virada do mês)
  await Promise.all(
    Array.from(neededMonths.entries()).map(async ([key, { year, month }]) => {
      if (key === selectedMonthKey) return;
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

  return checkAndTriggerReceiptReminders(
    Array.from(combinedMap.values()),
    remindersEnabled,
    reminderTimeStr,
    meetingDays,
    loadedMonths
  );
}
