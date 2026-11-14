"use client";

import { useMemo } from 'react';
import { doc, setDoc, collection } from 'firebase/firestore';
import { useFirestore, useCollection } from '@/firebase';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export interface ElectronicTransferMonthData {
  monthlyAmount: number;
  notes?: string;
  updatedAt?: string;
  updatedByRole?: 'secretary' | 'accounts_servant';
  updatedByName?: string;
}

export interface ElectronicTransferDocEntry {
  id: string; // "YYYY-MM"
  monthlyAmount?: number;
  notes?: string;
  updatedAt?: string;
  updatedByRole?: 'secretary' | 'accounts_servant';
  updatedByName?: string;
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

export function useElectronicTransfers(selectedDate: Date, userId: string | undefined) {
  const firestore = useFirestore();

  const year = selectedDate.getFullYear().toString();
  const month = (selectedDate.getMonth() + 1).toString().padStart(2, '0');
  const docId = `${year}-${month}`;

  const collectionRef = useMemo(() => {
    if (!firestore || !userId) return null;
    return collection(firestore, 'users', userId, 'electronicTransfers');
  }, [firestore, userId]);

  const { data: allDocs, loading } = useCollection<ElectronicTransferDocEntry>(collectionRef as any);

  const currentMonthDoc = useMemo(() => {
    if (!allDocs) return null;
    return allDocs.find((d) => d.id === docId) || null;
  }, [allDocs, docId]);

  const transferData: ElectronicTransferMonthData = useMemo(() => {
    return {
      monthlyAmount:
        typeof currentMonthDoc?.monthlyAmount === 'number' ? currentMonthDoc.monthlyAmount : 0,
      notes: currentMonthDoc?.notes || '',
      updatedAt: currentMonthDoc?.updatedAt,
      updatedByRole: currentMonthDoc?.updatedByRole,
      updatedByName: currentMonthDoc?.updatedByName,
    };
  }, [currentMonthDoc]);

  const updateMonthTransfer = (
    newValues: Partial<ElectronicTransferMonthData>,
    targetDocId?: string
  ) => {
    if (!firestore || !userId) return;

    const finalDocId = targetDocId || docId;
    const existingDoc = allDocs?.find((d) => d.id === finalDocId) || null;
    const monthDocRef = doc(firestore, 'users', userId, 'electronicTransfers', finalDocId);

    const payload = sanitizeData({
      monthlyAmount:
        newValues.monthlyAmount !== undefined
          ? newValues.monthlyAmount
          : existingDoc?.monthlyAmount ?? 0,
      notes: newValues.notes !== undefined ? newValues.notes : existingDoc?.notes ?? '',
      updatedByRole: newValues.updatedByRole ?? existingDoc?.updatedByRole,
      updatedByName: newValues.updatedByName ?? existingDoc?.updatedByName,
      updatedAt: new Date().toISOString(),
    });

    setDoc(monthDocRef, payload, { merge: true }).catch(async () => {
      const permissionError = new FirestorePermissionError({
        path: monthDocRef.path,
        operation: 'update',
        requestResourceData: payload,
      });
      errorEmitter.emit('permission-error', permissionError);
    });
  };

  return {
    transferData,
    allDocs: allDocs || [],
    hasRecord: Boolean(currentMonthDoc),
    updateMonthTransfer,
    loading,
  };
}
