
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

  const { data: settingsData, loading, error } = useDoc<UserSettings>(settingsRef as any);

  const settings = useMemo<UserSettings>(() => {
    if (!settingsData) return DEFAULT_SETTINGS;

    const { id: _ignoredId, ...rest } = settingsData as UserSettings & { id?: string };
    return {
      ...DEFAULT_SETTINGS,
      ...rest,
      meetingDays: Array.isArray(rest.meetingDays)
        ? rest.meetingDays.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6)
        : [],
      secretaryName: typeof rest.secretaryName === 'string' ? rest.secretaryName : "",
      accountsServantName: typeof rest.accountsServantName === 'string' ? rest.accountsServantName : "",
      acceptedTermsAt: typeof rest.acceptedTermsAt === 'string' ? rest.acceptedTermsAt : "",
      acceptedTermsVersion: typeof rest.acceptedTermsVersion === 'string' ? rest.acceptedTermsVersion : "",
      receiptRemindersEnabled: typeof rest.receiptRemindersEnabled === 'boolean' ? rest.receiptRemindersEnabled : true,
      reminderTime: typeof rest.reminderTime === 'string' && rest.reminderTime ? rest.reminderTime : "11:00",
      workMode: rest.workMode === 'team' ? 'team' : 'solo',
      congregationName: typeof rest.congregationName === 'string' ? rest.congregationName : "",
      helperId: typeof rest.helperId === 'string' ? rest.helperId : "",
      helperEmail: typeof rest.helperEmail === 'string' ? rest.helperEmail : "",
      helperName: typeof rest.helperName === 'string' ? rest.helperName : "",
      helperConnectedAt: typeof rest.helperConnectedAt === 'string' ? rest.helperConnectedAt : "",
      inviteCode: typeof rest.inviteCode === 'string' ? rest.inviteCode : "",
      activeInviteToken: typeof rest.activeInviteToken === 'string' ? rest.activeInviteToken : "",
      activeTransferId: typeof rest.activeTransferId === 'string' ? rest.activeTransferId : "",
      activeTransferCreatedAt: typeof rest.activeTransferCreatedAt === 'string' ? rest.activeTransferCreatedAt : "",
      responsibilityTransferred: Boolean(rest.responsibilityTransferred),
      transferredToId: typeof rest.transferredToId === 'string' ? rest.transferredToId : "",
      transferredToName: typeof rest.transferredToName === 'string' ? rest.transferredToName : "",
      transferredAt: typeof rest.transferredAt === 'string' ? rest.transferredAt : "",
      transferredFromSecretaryId: typeof rest.transferredFromSecretaryId === 'string' ? rest.transferredFromSecretaryId : "",
    };
  }, [settingsData]);

  const updateSettings = (newSettings: Partial<UserSettings>) => {
    if (!settingsRef) return Promise.resolve();

    const { id: _ignoredId, ...cleanNewSettings } = newSettings as Partial<UserSettings> & { id?: string };
    const data = sanitizeData(cleanNewSettings);
    if (Object.keys(data).length === 0) return Promise.resolve();

    return setDoc(settingsRef, data, { merge: true })
      .catch(async () => {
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
    loading,
    error,
    hasSettingsDoc: Boolean(settingsData),
  };
}
