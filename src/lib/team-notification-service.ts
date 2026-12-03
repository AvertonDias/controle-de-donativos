"use client";

import { useEffect } from 'react';
import { getAuth } from 'firebase/auth';
import { collection, addDoc, serverTimestamp, query, orderBy, onSnapshot, limit } from 'firebase/firestore';
import { sendReceiptNotification } from './notification-service';
import { isNativeApp } from './capacitor-adapter';

const DEFAULT_API_BASE_URL = 'https://controle-de-donativos.vercel.app';

export interface TeamNotificationData {
  id?: string;
  targetUserId: string;
  toRole: 'secretary' | 'accounts_servant';
  fromRole: 'secretary' | 'accounts_servant';
  fromName: string;
  type: 'entry_created' | 'entry_confirmed';
  title: string;
  message: string;
  entryId?: string;
  date: string;
  dailySum?: number;
  createdTimestamp: number;
  createdAt?: any;
}

function getTeamPushEndpoint(): string {
  if (!isNativeApp()) {
    return '/api/push/team';
  }
  const baseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  return `${baseUrl}/api/push/team`;
}

async function dispatchServerTeamPush(payload: {
  targetUserId: string;
  type: 'entry_created' | 'entry_confirmed';
  title: string;
  message: string;
  notifId?: string;
  date?: string;
}) {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  try {
    const auth = getAuth();
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 8000) : null;

    try {
      await fetch(getTeamPushEndpoint(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
        signal: controller?.signal,
      });
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  } catch {
    // Silencioso para não interromper fluxo offline/local quando o servidor de push não está disponível
  }
}

/**
 * Envia notificação para a outra parte da equipe quando um novo lançamento é feito
 */
export async function sendTeamEntryCreatedNotification(
  firestore: any,
  targetUserId: string,
  fromRole: 'secretary' | 'accounts_servant',
  fromName: string,
  entry: { id?: string; date: string; worldwideWork: number; congregation: number; dailySum: number }
) {
  if (!firestore || !targetUserId) return;

  const toRole: 'secretary' | 'accounts_servant' = fromRole === 'accounts_servant' ? 'secretary' : 'accounts_servant';
  const formattedSum = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(entry.dailySum || 0);
  const formattedDate = entry.date ? entry.date.split('-').reverse().join('/') : 'hoje';

  let title = '';
  let message = '';

  if (fromRole === 'accounts_servant') {
    title = '🔔 Novo Lançamento do Servo de Contas';
    message = `${fromName || 'O Servo de Contas'} lançou uma contagem de ${formattedSum} (${formattedDate}) aguardando sua conferência.`;
  } else {
    title = '🔔 Novo Recibo do Secretário';
    message = `${fromName || 'O Secretário'} lançou um recibo de ${formattedSum} (${formattedDate}). Confirme se o valor está certo.`;
  }

  try {
    const notifCollection = collection(firestore, 'users', targetUserId, 'team_notifications');
    const docRef = await addDoc(notifCollection, {
      targetUserId,
      toRole,
      fromRole,
      fromName: fromName || (fromRole === 'accounts_servant' ? 'Servo de Contas' : 'Secretário'),
      type: 'entry_created',
      title,
      message,
      entryId: entry.id || '',
      date: entry.date,
      dailySum: entry.dailySum || 0,
      createdAt: serverTimestamp(),
      createdTimestamp: Date.now(),
    });

    dispatchServerTeamPush({
      targetUserId,
      type: 'entry_created',
      title,
      message,
      notifId: docRef.id,
      date: entry.date,
    });
  } catch (err) {
    console.error('Erro ao enviar notificação de lançamento na equipe:', err);
  }
}

/**
 * Envia notificação para a outra parte da equipe quando um recibo é confirmado
 */
export async function sendTeamEntryConfirmedNotification(
  firestore: any,
  targetUserId: string,
  fromRole: 'secretary' | 'accounts_servant',
  fromName: string,
  entry: { id: string; date: string }
) {
  if (!firestore || !targetUserId) return;

  const toRole: 'secretary' | 'accounts_servant' = fromRole === 'accounts_servant' ? 'secretary' : 'accounts_servant';
  const formattedDate = entry.date ? entry.date.split('-').reverse().join('/') : 'recente';

  let title = '';
  let message = '';

  if (fromRole === 'secretary') {
    title = '✅ Recibo Aprovado pelo Secretário';
    message = `${fromName || 'O Secretário'} conferiu e confirmou o recibo do dia ${formattedDate} no livro caixa.`;
  } else {
    title = '✅ Valor Confirmado pelo Servo';
    message = `${fromName || 'O Servo de Contas'} atestou que o valor do recibo do dia ${formattedDate} está correto.`;
  }

  try {
    const notifCollection = collection(firestore, 'users', targetUserId, 'team_notifications');
    const docRef = await addDoc(notifCollection, {
      targetUserId,
      toRole,
      fromRole,
      fromName: fromName || (fromRole === 'accounts_servant' ? 'Servo de Contas' : 'Secretário'),
      type: 'entry_confirmed',
      title,
      message,
      entryId: entry.id,
      date: entry.date,
      createdAt: serverTimestamp(),
      createdTimestamp: Date.now(),
    });

    dispatchServerTeamPush({
      targetUserId,
      type: 'entry_confirmed',
      title,
      message,
      notifId: docRef.id,
      date: entry.date,
    });
  } catch (err) {
    console.error('Erro ao enviar notificação de confirmação na equipe:', err);
  }
}

/**
 * Hook para escutar notificações da equipe em tempo real e emitir push e alerta
 */
export function useTeamNotificationListener(
  firestore: any,
  targetUserId: string | undefined,
  currentRole: 'secretary' | 'accounts_servant',
  isTeamMode: boolean,
  onNotify?: (title: string, message: string) => void
) {
  useEffect(() => {
    if (!firestore || !targetUserId || !isTeamMode) return;

    try {
      const notifsRef = collection(firestore, 'users', targetUserId, 'team_notifications');
      const q = query(notifsRef, orderBy('createdTimestamp', 'desc'), limit(15));

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          if (snapshot.empty) return;

          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const data = change.doc.data() as TeamNotificationData;
              const docId = change.doc.id;

              // Verifica se a notificação é para este usuário
              if (data && data.toRole === currentRole) {
                const now = Date.now();
                const createdTime = data.createdTimestamp || now;
                const ageMs = now - createdTime;

                // Não notifica eventos que ocorreram há mais de 15 minutos antes de abrir
                const storageKey = `team_notif_seen_${docId}`;
                const hasSeen = typeof window !== 'undefined' ? localStorage.getItem(storageKey) : null;

                if (!hasSeen && ageMs < 15 * 60 * 1000) {
                  if (typeof window !== 'undefined') {
                    localStorage.setItem(storageKey, 'true');
                  }

                  // 1. Emite notificação do sistema / push do navegador
                  sendReceiptNotification(data.title, data.message, `team-${docId}`);

                  // 2. Dispara callback de toast em tela
                  if (onNotify) {
                    onNotify(data.title, data.message);
                  }
                }
              }
            }
          });
        },
        (error) => {
          console.warn('Aviso ao escutar notificações de equipe:', error);
        }
      );

      return () => unsubscribe();
    } catch (e) {
      console.warn('Erro ao configurar listener de notificações de equipe:', e);
    }
  }, [firestore, targetUserId, currentRole, isTeamMode, onNotify]);
}
