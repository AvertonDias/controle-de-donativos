"use client";

import { useMemo } from 'react';
import { doc, setDoc, collection } from 'firebase/firestore';
import { useFirestore, useDoc, useCollection } from '@/firebase';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export interface JwDonateData {
  previousBalance: number;
  monthlyAmount: number;
  withdrawalAmount: number;
  notes?: string;
  withdrawalNotes?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface JwDonateConfig {
  baseBalance: number;
  startMonth: string; // "YYYY-MM"
  updatedAt?: string;
}

export interface JwDocEntry {
  id: string; // "YYYY-MM"
  monthlyAmount?: number;
  withdrawalAmount?: number;
  notes?: string;
  withdrawalNotes?: string;
  updatedAt?: string;
}

function sanitizeData<T extends Record<string, any>>(obj: T): T {
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned as T;
}

export function calculatePreviousBalanceForMonth(
  targetDocId: string, 
  allDocs: JwDocEntry[] | null | undefined, 
  config?: JwDonateConfig | null
): number {
  const baseBalance = typeof config?.baseBalance === 'number' ? config.baseBalance : 0;
  const startMonth = config?.startMonth || '';

  if (!allDocs || allDocs.length === 0) {
    if (startMonth && targetDocId < startMonth) return 0;
    return baseBalance;
  }

  // Se houver um mês de início e o mês alvo for estritamente anterior, o saldo é zero
  if (startMonth && targetDocId < startMonth) {
    return 0;
  }

  const sorted = [...allDocs]
    .filter(d => d.id && !d.id.startsWith('_'))
    .sort((a, b) => a.id.localeCompare(b.id));

  // Considera o ponto de partida do mês de início
  const effectiveStart = startMonth || (sorted.length > 0 ? sorted[0].id : '');

  const netSum = sorted
    .filter(d => (!effectiveStart || d.id >= effectiveStart) && d.id < targetDocId)
    .reduce((acc, curr) => {
      const m = typeof curr.monthlyAmount === 'number' ? curr.monthlyAmount : 0;
      const w = typeof curr.withdrawalAmount === 'number' ? curr.withdrawalAmount : 0;
      return acc + (m - w);
    }, 0);

  return baseBalance + netSum;
}

export function useJwDonate(selectedDate: Date, userId: string | undefined) {
  const firestore = useFirestore();

  // YYYY-MM do Mês Selecionado
  const year = selectedDate.getFullYear().toString();
  const month = (selectedDate.getMonth() + 1).toString().padStart(2, '0');
  const docId = `${year}-${month}`;

  // Configuração Base (Saldo Inicial Padrão e Mês de Início)
  const configRef = useMemo(() => {
    if (!firestore || !userId) return null;
    return doc(firestore, 'users', userId, 'jwDonateConfig', 'general');
  }, [firestore, userId]);

  // Coleção de Lançamentos Mensais
  const collectionRef = useMemo(() => {
    if (!firestore || !userId) return null;
    return collection(firestore, 'users', userId, 'jwDonate');
  }, [firestore, userId]);

  const { data: configData, loading: loadingConfig } = useDoc<JwDonateConfig>(configRef as any);
  const { data: allDocs, loading: loadingCollection } = useCollection<JwDocEntry>(collectionRef as any);

  const baseBalance = typeof configData?.baseBalance === 'number' ? configData.baseBalance : 0;
  const startMonth = configData?.startMonth || '';

  // Saldo Anterior do Mês Selecionado
  const calculatedPreviousBalance = useMemo(() => {
    return calculatePreviousBalanceForMonth(docId, allDocs, configData);
  }, [allDocs, docId, configData]);

  // Documento do Mês Selecionado
  const currentMonthDoc = useMemo(() => {
    if (!allDocs) return null;
    return allDocs.find(d => d.id === docId) || null;
  }, [allDocs, docId]);

  const jwData: JwDonateData = useMemo(() => {
    return {
      previousBalance: calculatedPreviousBalance,
      monthlyAmount: typeof currentMonthDoc?.monthlyAmount === 'number' ? currentMonthDoc.monthlyAmount : 0,
      withdrawalAmount: typeof currentMonthDoc?.withdrawalAmount === 'number' ? currentMonthDoc.withdrawalAmount : 0,
      notes: currentMonthDoc?.notes || '',
      withdrawalNotes: currentMonthDoc?.withdrawalNotes || '',
      updatedAt: currentMonthDoc?.updatedAt,
    };
  }, [calculatedPreviousBalance, currentMonthDoc]);

  const updateJwDonate = (newValues: Partial<JwDonateData>) => {
    if (!firestore || !userId) return;

    const monthDocRef = doc(firestore, 'users', userId, 'jwDonate', docId);

    const monthDataToSave = sanitizeData({
      monthlyAmount: newValues.monthlyAmount !== undefined ? newValues.monthlyAmount : currentMonthDoc?.monthlyAmount,
      withdrawalAmount: newValues.withdrawalAmount !== undefined ? newValues.withdrawalAmount : currentMonthDoc?.withdrawalAmount,
      notes: newValues.notes !== undefined ? newValues.notes : currentMonthDoc?.notes,
      withdrawalNotes: newValues.withdrawalNotes !== undefined ? newValues.withdrawalNotes : currentMonthDoc?.withdrawalNotes,
      updatedAt: new Date().toISOString(),
    });

    setDoc(monthDocRef, monthDataToSave, { merge: true })
      .catch(async (error) => {
        const permissionError = new FirestorePermissionError({
          path: monthDocRef.path,
          operation: 'update',
          requestResourceData: monthDataToSave,
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const updateBaseConfig = (newBaseBalance: number, newStartMonth: string) => {
    if (!firestore || !userId || !configRef) return;

    const configDataToSave = sanitizeData({
      baseBalance: newBaseBalance,
      startMonth: newStartMonth,
      updatedAt: new Date().toISOString(),
    });

    setDoc(configRef, configDataToSave, { merge: true })
      .catch(async (error) => {
        const permissionError = new FirestorePermissionError({
          path: configRef.path,
          operation: 'update',
          requestResourceData: configDataToSave,
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  return {
    jwData,
    updateJwDonate,
    baseBalance,
    startMonth,
    updateBaseConfig,
    loading: loadingConfig || loadingCollection
  };
}
