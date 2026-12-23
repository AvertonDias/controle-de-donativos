"use client";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { generateSecureToken } from "@/lib/team-store";

export interface TransferRequest {
  id: string;
  fromSecretaryId: string;
  fromSecretaryName: string;
  fromSecretaryEmail?: string;
  congregationName?: string;
  helperName?: string;
  targetHelperId?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  createdAt: string;
  expiresAt: string;
  expiresAtServer?: any;
  completedAt?: string;
  completedAtServer?: any;
  completedByUserId?: string;
  completedByName?: string;
}

/**
 * Cria uma solicitação de transferência de responsabilidade no Firestore
 * usando identificador criptográfico aleatório e validade de 7 dias.
 */
export async function createTransferInvite(
  firestore: any,
  secretaryUser: { uid: string; email?: string | null; displayName?: string | null },
  secretaryName: string,
  helperName?: string,
  targetHelperId?: string
): Promise<string | null> {
  if (!firestore || !secretaryUser?.uid) return null;

  try {
    const transferId = `transf_${generateSecureToken(24)}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 dias

    const payload: Record<string, any> = {
      id: transferId,
      fromSecretaryId: secretaryUser.uid,
      fromSecretaryName:
        secretaryName.trim() || secretaryUser.displayName || secretaryUser.email || "Secretário Atual",
      fromSecretaryEmail: secretaryUser.email || "",
      helperName: helperName || "",
      status: "pending",
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      expiresAtServer: Timestamp.fromDate(expiresAt),
    };

    if (targetHelperId?.trim()) {
      payload.targetHelperId = targetHelperId.trim();
    }

    const batch = writeBatch(firestore);
    const transferDocRef = doc(firestore, "transfers", transferId);
    batch.set(transferDocRef, payload);

    const secSettingsRef = doc(firestore, "users", secretaryUser.uid, "settings", "general");
    batch.set(
      secSettingsRef,
      {
        activeTransferId: transferId,
        activeTransferCreatedAt: now.toISOString(),
      },
      { merge: true }
    );

    await batch.commit();

    return transferId;
  } catch (error) {
    console.error("Erro ao criar convite de transferência:", error);
    return null;
  }
}

/**
 * Cancela um convite de transferência pendente
 */
export async function cancelTransferInvite(
  firestore: any,
  secretaryId: string,
  transferId: string
): Promise<boolean> {
  if (!firestore || !transferId) return false;
  try {
    const batch = writeBatch(firestore);
    const transferDocRef = doc(firestore, "transfers", transferId);
    batch.update(transferDocRef, {
      status: "cancelled",
      cancelledAt: new Date().toISOString(),
    });

    if (secretaryId) {
      const secSettingsRef = doc(firestore, "users", secretaryId, "settings", "general");
      batch.set(
        secSettingsRef,
        {
          activeTransferId: "",
          activeTransferCreatedAt: "",
        },
        { merge: true }
      );
    }
    await batch.commit();
    return true;
  } catch (error) {
    console.error("Erro ao cancelar transferência:", error);
    return false;
  }
}

export interface TransferProgressCallback {
  (step: string, percentage: number): void;
}

/**
 * Executa a migração e transferência completa de todos os dados da congregação
 * (Configurações, Doações e Transferências Eletrônicas) para o novo Secretário.
 *
 * Quando executada pelo novo secretário via link, abre primeiro uma janela temporária
 * de 15 minutos (`status: 'in_progress'`) validada pelas regras do Firestore e fecha
 * imediatamente ao concluir (`status: 'completed'`, `activeTransferId: ''`).
 */
export async function transferCongregationData(
  firestore: any,
  fromSecretaryId: string,
  toUserId: string,
  newSecretaryName: string,
  transferId?: string,
  keepOldSecretaryAsHelper: boolean = false,
  onProgress?: TransferProgressCallback
): Promise<{ success: boolean; entriesCount: number; error?: string }> {
  if (!firestore || !fromSecretaryId || !toUserId) {
    return { success: false, entriesCount: 0, error: "IDs inválidos para transferência" };
  }

  if (fromSecretaryId === toUserId) {
    return { success: false, entriesCount: 0, error: "A conta de origem e destino são as mesmas." };
  }

  if (!transferId) {
    return {
      success: false,
      entriesCount: 0,
      error: "É necessário um link de transferência válido para concluir a migração com segurança.",
    };
  }

  try {
    const transferDocRef = doc(firestore, "transfers", transferId);

    onProgress?.("Validando autorização de transferência...", 5);
    await updateDoc(transferDocRef, {
      status: "in_progress",
      completedByUserId: toUserId,
      completedByName: newSecretaryName.trim(),
      completedAtServer: serverTimestamp(),
    });

    onProgress?.("Lendo configurações da congregação...", 15);

    // 1. Ler configurações do secretário de origem
    const oldSettingsRef = doc(firestore, "users", fromSecretaryId, "settings", "general");
    const oldSettingsSnap = await getDoc(oldSettingsRef);
    const oldSettings = oldSettingsSnap.exists() ? oldSettingsSnap.data() : {};

    onProgress?.("Transferindo configurações...", 25);

    const now = new Date().toISOString();

    // 2. Criar / atualizar configurações na conta do novo secretário
    const newSettingsRef = doc(firestore, "users", toUserId, "settings", "general");
    const newSettingsPayload: Record<string, any> = {
      meetingDays: oldSettings.meetingDays || [4, 6],
      secretaryName: newSecretaryName.trim() || oldSettings.secretaryName || "Novo Secretário",
      accountsServantName: keepOldSecretaryAsHelper
        ? oldSettings.secretaryName || "Antigo Secretário"
        : oldSettings.accountsServantName || "",
      receiptRemindersEnabled: oldSettings.receiptRemindersEnabled ?? true,
      reminderTime: oldSettings.reminderTime || "11:00",
      workMode: keepOldSecretaryAsHelper ? "team" : oldSettings.workMode || "solo",
      congregationName: oldSettings.congregationName || "",
      helperId: keepOldSecretaryAsHelper
        ? fromSecretaryId
        : oldSettings.helperId === toUserId
        ? ""
        : oldSettings.helperId || "",
      helperEmail: keepOldSecretaryAsHelper
        ? ""
        : oldSettings.helperId === toUserId
        ? ""
        : oldSettings.helperEmail || "",
      helperName: keepOldSecretaryAsHelper
        ? oldSettings.secretaryName || ""
        : oldSettings.helperId === toUserId
        ? ""
        : oldSettings.helperName || "",
      transferredFromSecretaryId: fromSecretaryId,
      transferredAt: now,
      activeTransferId: "",
    };

    await setDoc(newSettingsRef, newSettingsPayload, { merge: true });

    onProgress?.("Buscando registros e doações da congregação...", 40);

    // 3. Copiar todas as doações de todos os anos e meses
    let totalEntries = 0;
    const currentYear = new Date().getFullYear();
    const startYear = Math.min(2020, currentYear - 3);
    const endYear = Math.max(2032, currentYear + 3);
    const totalYears = endYear - startYear + 1;

    let yearsProcessed = 0;

    for (let year = startYear; year <= endYear; year++) {
      for (let month = 1; month <= 12; month++) {
        const monthStr = month.toString().padStart(2, "0");
        const fromEntriesRef = collection(
          firestore,
          "users",
          fromSecretaryId,
          "donations",
          year.toString(),
          "months",
          monthStr,
          "entries"
        );

        try {
          const snapshot = await getDocs(fromEntriesRef);
          if (!snapshot.empty) {
            const copyPromises = snapshot.docs.map(async (docSnap) => {
              const entryData = docSnap.data();
              const toDocRef = doc(
                firestore,
                "users",
                toUserId,
                "donations",
                year.toString(),
                "months",
                monthStr,
                "entries",
                docSnap.id
              );
              await setDoc(toDocRef, entryData, { merge: true });
              totalEntries++;
            });
            await Promise.all(copyPromises);
          }
        } catch (subError) {
          console.warn(`Aviso ao copiar doações de ${year}/${monthStr}:`, subError);
        }
      }
      yearsProcessed++;
      const currentPct = 40 + Math.round((yearsProcessed / totalYears) * 45);
      onProgress?.(`Transferindo registros (${totalEntries} transferidos)...`, currentPct);
    }

    // 3b. Copiar transferências eletrônicas mensais (YYYY-MM)
    try {
      const fromTransfersCol = collection(firestore, "users", fromSecretaryId, "electronicTransfers");
      const tSnapshot = await getDocs(fromTransfersCol);
      if (!tSnapshot.empty) {
        const copyTransferPromises = tSnapshot.docs.map(async (docSnap) => {
          const transferData = docSnap.data();
          const toDocRef = doc(firestore, "users", toUserId, "electronicTransfers", docSnap.id);
          await setDoc(toDocRef, transferData, { merge: true });
          totalEntries++;
        });
        await Promise.all(copyTransferPromises);
      }
    } catch (subError) {
      console.warn("Aviso ao copiar transferências eletrônicas mensais:", subError);
    }

    onProgress?.("Finalizando transferência...", 92);

    // 4. Finalização atômica: encerra a janela de transferência imediatamente
    const finalBatch = writeBatch(firestore);

    if (keepOldSecretaryAsHelper) {
      const newTeamMemberRef = doc(firestore, "users", toUserId, "teamMembers", fromSecretaryId);
      finalBatch.set(newTeamMemberRef, {
        secretaryId: toUserId,
        helperId: fromSecretaryId,
        transferId,
        role: "accounts_servant",
        status: "active",
        helperName: oldSettings.secretaryName || "",
        helperEmail: "",
        connectedAt: now,
        updatedAt: serverTimestamp(),
      });

      const oldUserMembershipRef = doc(firestore, "users", fromSecretaryId, "membership", "team");
      finalBatch.set(
        oldUserMembershipRef,
        {
          secretaryId: toUserId,
          transferId,
          role: "accounts_servant",
          connectedAt: now,
        },
        { merge: true }
      );
    } else {
      const oldUserMembershipRef = doc(firestore, "users", fromSecretaryId, "membership", "team");
      finalBatch.set(
        oldUserMembershipRef,
        {
          secretaryId: "",
          role: "secretary_emeritus",
          transferredTo: toUserId,
          transferredAt: now,
        },
        { merge: true }
      );
    }

    finalBatch.update(oldSettingsRef, {
      responsibilityTransferred: true,
      transferredToId: toUserId,
      transferredToName: newSecretaryName.trim(),
      transferredAt: now,
      activeTransferId: "",
    });

    finalBatch.update(transferDocRef, {
      status: "completed",
      completedAt: now,
      completedAtServer: serverTimestamp(),
      completedByUserId: toUserId,
      completedByName: newSecretaryName.trim(),
    });

    await finalBatch.commit();

    onProgress?.("Transferência concluída com sucesso!", 100);

    return { success: true, entriesCount: totalEntries };
  } catch (error: any) {
    console.error("Erro na transferência de congregação:", error);
    return {
      success: false,
      entriesCount: 0,
      error: error?.code === "permission-denied"
        ? "Convite de transferência inválido, expirado ou não autorizado."
        : error?.message || "Erro desconhecido",
    };
  }
}
