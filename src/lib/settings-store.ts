
"use client";

import { useMemo } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { useFirestore, useDoc } from '@/firebase';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export interface UserSettings {
  meetingDays: number[]; // [0, 1, 2, 3, 4, 5, 6] onde 0 é domingo
  secretaryName: string;
  accountsServantName: string;
  acceptedTermsAt?: string;
  acceptedTermsVersion?: string;
  receiptRemindersEnabled?: boolean;
  reminderTime?: string; // Horário da notificação (Padrão "11:00")
  workMode?: 'solo' | 'team'; // 'solo' = apenas secretário; 'team' = secretário + ajudante
  congregationName?: string; // Nome da Congregação (exibido no topo da tela)
  helperId?: string;
  helperEmail?: string;
  helperName?: string;
  helperConnectedAt?: string;
  inviteCode?: string;
  activeInviteToken?: string;
  activeTransferId?: string;
  activeTransferCreatedAt?: string;
  responsibilityTransferred?: boolean;
  transferredToId?: string;
  transferredToName?: string;
  transferredAt?: string;
  transferredFromSecretaryId?: string;
}

const DEFAULT_SETTINGS: UserSettings = {
  meetingDays: [4, 6], // Quinta e Sábado por padrão
  secretaryName: "",
  accountsServantName: "",
  acceptedTermsAt: "",
  acceptedTermsVersion: "",
  receiptRemindersEnabled: true,
  reminderTime: "11:00",
  workMode: "solo",
  congregationName: "",
  helperId: "",
  helperEmail: "",
  helperName: "",
  helperConnectedAt: "",
  inviteCode: "",
  activeTransferId: "",
  activeTransferCreatedAt: "",
  responsibilityTransferred: false,
  transferredToId: "",
  transferredToName: "",
  transferredAt: "",
  transferredFromSecretaryId: "",
};

function sanitizeData<T extends Record<string, any>>(obj: T): T {
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned as T;
}

export function useUserSettings(userId: string | undefined) {
  const firestore = useFirestore();

  const settingsRef = useMemo(() => {
    if (!firestore || !userId) return null;
    return doc(firestore, 'users', userId, 'settings', 'general');
  }, [firestore, userId]);

  const { data: settingsData, loading } = useDoc<UserSettings>(settingsRef as any);

  const settings = settingsData || DEFAULT_SETTINGS;

  const updateSettings = (newSettings: Partial<UserSettings>) => {
    if (!settingsRef) return;

    const data = sanitizeData({ ...settings, ...newSettings });
    
    setDoc(settingsRef, data, { merge: true })
      .catch(async (error) => {
        const permissionError = new FirestorePermissionError({
          path: settingsRef.path,
          operation: 'update',
          requestResourceData: data,
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  return {
    settings,
    updateSettings,
    loading
  };
}
