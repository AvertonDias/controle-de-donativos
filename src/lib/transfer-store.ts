"use client";

import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc,
  serverTimestamp 
} from "firebase/firestore";

export interface TransferRequest {
  id: string;
  fromSecretaryId: string;
  fromSecretaryName: string;
  fromSecretaryEmail?: string;
  congregationName?: string;
  helperName?: string;
  status: 'pending' | 'completed' | 'cancelled';
  createdAt: string;
  expiresAt: string;
  completedAt?: string;
  completedByUserId?: string;
  completedByName?: string;
}

/**
 * Cria uma solicitação de transferência de responsabilidade no Firestore
 */
export async function createTransferInvite(
  firestore: any,
  secretaryUser: { uid: string; email?: string | null; displayName?: string | null },
  secretaryName: string,
  helperName?: string
): Promise<string | null> {
  if (!firestore || !secretaryUser?.uid) return null;

  try {
    const transferId = `transf_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 dias

    const transferDocRef = doc(firestore, "transfers", transferId);
    await setDoc(transferDocRef, {
      id: transferId,
      fromSecretaryId: secretaryUser.uid,
      fromSecretaryName: secretaryName.trim() || secretaryUser.displayName || secretaryUser.email || "Secretário Atual",
      fromSecretaryEmail: secretaryUser.email || "",
      helperName: helperName || "",
      status: "pending",
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    });

    // Registra também nas configurações do secretário atual
    try {
      const secSettingsRef = doc(firestore, "users", secretaryUser.uid, "settings", "general");
      await setDoc(secSettingsRef, {
        activeTransferId: transferId,
        activeTransferCreatedAt: now.toISOString(),
      }, { merge: true });
    } catch (e) {
      console.warn("Aviso ao salvar activeTransferId nas configurações:", e);
    }

    return transferId;
  } catch (error) {
    console.error("Erro ao criar convite de transferência:", error);
    return null;
  }
}

/**
 * Cancela um convite de transferência pendente
 */
export async function cancelTransferInvite(firestore: any, secretaryId: string, transferId: string): Promise<boolean> {
  if (!firestore || !transferId) return false;
  try {
    const transferDocRef = doc(firestore, "transfers", transferId);
    await updateDoc(transferDocRef, {
      status: "cancelled",
      cancelledAt: new Date().toISOString(),
    });

    if (secretaryId) {
      const secSettingsRef = doc(firestore, "users", secretaryId, "settings", "general");
      await setDoc(secSettingsRef, {
        activeTransferId: "",
        activeTransferCreatedAt: "",
      }, { merge: true });
    }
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
 * (Configurações, Doações e Entradas de todos os meses/anos) para o novo Secretário.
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

  try {
    onProgress?.("Lendo configurações da congregação...", 10);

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
        ? (oldSettings.secretaryName || "Antigo Secretário") 
        : (oldSettings.accountsServantName || ""),
      receiptRemindersEnabled: oldSettings.receiptRemindersEnabled ?? true,
      reminderTime: oldSettings.reminderTime || "11:00",
      workMode: keepOldSecretaryAsHelper ? "team" : (oldSettings.workMode || "solo"),
      helperId: keepOldSecretaryAsHelper ? fromSecretaryId : (oldSettings.helperId === toUserId ? "" : (oldSettings.helperId || "")),
      helperEmail: keepOldSecretaryAsHelper ? (oldSettings.fromSecretaryEmail || "") : (oldSettings.helperId === toUserId ? "" : (oldSettings.helperEmail || "")),
      helperName: keepOldSecretaryAsHelper ? (oldSettings.secretaryName || "") : (oldSettings.helperId === toUserId ? "" : (oldSettings.helperName || "")),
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

    onProgress?.("Finalizando transferência...", 90);

    // 4. Se o antigo secretário for continuar como ajudante, vincula o membership dele
    if (keepOldSecretaryAsHelper) {
      const oldUserMembershipRef = doc(firestore, "users", fromSecretaryId, "membership", "team");
      await setDoc(oldUserMembershipRef, {
        secretaryId: toUserId,
        role: "accounts_servant",
        connectedAt: now,
      }, { merge: true });
    } else {
      // Caso contrário, limpa vínculo de ajudante
      const oldUserMembershipRef = doc(firestore, "users", fromSecretaryId, "membership", "team");
      await setDoc(oldUserMembershipRef, {
        secretaryId: "",
        role: "secretary_emeritus",
        transferredTo: toUserId,
        transferredAt: now,
      }, { merge: true });
    }

    // 5. Atualiza o registro do antigo secretário informando a transferência concluída
    await setDoc(oldSettingsRef, {
      responsibilityTransferred: true,
      transferredToId: toUserId,
      transferredToName: newSecretaryName,
      transferredAt: now,
      activeTransferId: "",
    }, { merge: true });

    // 6. Atualiza o documento de transferência se houver
    if (transferId) {
      const transferDocRef = doc(firestore, "transfers", transferId);
      await updateDoc(transferDocRef, {
        status: "completed",
        completedAt: now,
        completedByUserId: toUserId,
        completedByName: newSecretaryName,
      }).catch(e => console.warn("Aviso ao atualizar documento de transferência:", e));
    }

    onProgress?.("Transferência concluída com sucesso!", 100);

    return { success: true, entriesCount: totalEntries };
  } catch (error: any) {
    console.error("Erro na transferência de congregação:", error);
    return { success: false, entriesCount: 0, error: error.message || "Erro desconhecido" };
  }
}
