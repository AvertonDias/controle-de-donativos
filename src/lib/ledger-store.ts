
"use client";

import { useMemo } from 'react';
import { collection, query, orderBy, addDoc, deleteDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { useFirestore, useCollection } from '@/firebase';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export interface LedgerEntry {
  id: string;
  date: string;
  dueDate?: string;
  worldwideWork: number;
  congregation: number;
  dailySum: number;
  observations?: string;
  createdAt?: any;
  status?: 'pending' | 'confirmed';
  createdByRole?: 'secretary' | 'accounts_servant';
  createdByName?: string;
  confirmedAt?: string;
  confirmedBy?: string;
  filledBy?: string;
  checkedBy?: string;
  entryType?: 'values' | 'observation_only';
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

export function useLedger(selectedDate: Date, userId: string | undefined) {
  const firestore = useFirestore();

  const year = selectedDate.getFullYear().toString();
  const month = (selectedDate.getMonth() + 1).toString().padStart(2, '0');

  const donationsQuery = useMemo(() => {
    if (!firestore || !userId) return null;
    // O caminho agora inclui o userId para isolamento total de dados
    return query(
      collection(firestore, 'users', userId, 'donations', year, 'months', month, 'entries'), 
      orderBy('date', 'desc')
    );
  }, [firestore, year, month, userId]);

  const queryKey = userId ? `${userId}:${year}:${month}` : '';
  const { data: entries, loading } = useCollection<LedgerEntry>(donationsQuery as any);
  const safeEntries = useMemo(() => entries || [], [entries]);

  const addEntry = (entry: Omit<LedgerEntry, 'id' | 'dailySum'>) => {
    if (!firestore || !userId) return;

    const [eYear, eMonth] = entry.date.split('-');
    const dailySum = (entry.worldwideWork || 0) + (entry.congregation || 0);
    const donationData = sanitizeData({
      ...entry,
      dailySum,
      createdAt: serverTimestamp(),
    });

    const targetCollection = collection(firestore, 'users', userId, 'donations', eYear, 'months', eMonth, 'entries');
    
    addDoc(targetCollection, donationData)
      .catch(async (error) => {
        const permissionError = new FirestorePermissionError({
          path: targetCollection.path,
          operation: 'create',
          requestResourceData: donationData,
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const updateEntry = (id: string, originalDate: string, entry: Omit<LedgerEntry, 'id' | 'dailySum' | 'createdAt'>) => {
    if (!firestore || !userId) return;

    const [oldYear, oldMonth] = originalDate.split('-');
    const [newYear, newMonth] = entry.date.split('-');
    
    const dailySum = (entry.worldwideWork || 0) + (entry.congregation || 0);
    const donationData = sanitizeData({
      ...entry,
      dailySum,
    });

    // Se a data mudou de mês ou ano, precisamos mover o registro para a subcoleção correta
    if (oldYear !== newYear || oldMonth !== newMonth) {
      deleteEntry(id, originalDate);
      addEntry(entry);
      return;
    }

    const docRef = doc(firestore, 'users', userId, 'donations', newYear, 'months', newMonth, 'entries', id);
    updateDoc(docRef, donationData)
      .catch(async (error) => {
        const permissionError = new FirestorePermissionError({
          path: docRef.path,
          operation: 'update',
          requestResourceData: donationData,
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const deleteEntry = (id: string, date: string) => {
    if (!firestore || !userId) return;

    const [y, m] = date.split('-');
    const docRef = doc(firestore, 'users', userId, 'donations', y, 'months', m, 'entries', id);
    
    deleteDoc(docRef)
      .catch(async (error) => {
        const permissionError = new FirestorePermissionError({
          path: docRef.path,
          operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const confirmEntry = (id: string, date: string, confirmedByName?: string) => {
    if (!firestore || !userId) return;

    const [y, m] = date.split('-');
    const docRef = doc(firestore, 'users', userId, 'donations', y, 'months', m, 'entries', id);

    const updateData = sanitizeData({
      status: 'confirmed',
      confirmedAt: new Date().toISOString(),
      confirmedBy: confirmedByName || 'Secretário',
    });

    updateDoc(docRef, updateData)
      .catch(async (error) => {
        const permissionError = new FirestorePermissionError({
          path: docRef.path,
          operation: 'update',
          requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  return { 
    entries: safeEntries, 
    addEntry, 
    updateEntry,
    deleteEntry, 
    confirmEntry,
    isLoaded: !loading && !!userId,
    loadedForKey: !loading && !!userId ? queryKey : '',
  };
}
