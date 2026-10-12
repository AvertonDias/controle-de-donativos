"use client";

import { useState, useEffect } from 'react';
import { doc, getDoc, setDoc, updateDoc, onSnapshot, collection, query, where, getDocs } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { getStoredRole, saveStoredRole } from '@/lib/role-store';

export interface HelperInfo {
  id?: string;
  name?: string;
  email?: string;
  connectedAt?: string;
}

const STORAGE_SECRETARY_KEY = 'app_linked_secretary_';
const STORAGE_PENDING_INVITE = 'app_pending_invite_secretary_id';

export function savePendingInvite(secretaryId: string) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_PENDING_INVITE, secretaryId);
  } catch (e) {
    console.error('Erro ao salvar convite pendente:', e);
  }
}

export function getPendingInvite(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(STORAGE_PENDING_INVITE);
  } catch (e) {
    return null;
  }
}

export function clearPendingInvite() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_PENDING_INVITE);
  } catch (e) {
    console.error('Erro ao limpar convite pendente:', e);
  }
}

export function clearHelperMembership(userId?: string) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.removeItem(`${STORAGE_SECRETARY_KEY}${userId}`);
    localStorage.removeItem(`app_user_role_${userId}`);
    localStorage.removeItem(STORAGE_PENDING_INVITE);
    saveStoredRole('secretary', userId);
  } catch (e) {
    console.error('Erro ao limpar membership:', e);
  }
}

export function getStoredLinkedSecretary(userId?: string): string | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    return localStorage.getItem(`${STORAGE_SECRETARY_KEY}${userId}`);
  } catch (e) {
    return null;
  }
}

export function saveStoredLinkedSecretary(userId: string, secretaryId: string | null) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    if (secretaryId) {
      localStorage.setItem(`${STORAGE_SECRETARY_KEY}${userId}`, secretaryId);
      localStorage.setItem(`app_user_role_${userId}`, 'accounts_servant');
    } else {
      localStorage.removeItem(`${STORAGE_SECRETARY_KEY}${userId}`);
      localStorage.setItem(`app_user_role_${userId}`, 'secretary');
    }
  } catch (e) {
    console.error('Erro ao salvar secretário vinculado:', e);
  }
}

/**
 * Conecta o ajudante atual à conta do secretário no Firestore
 */
export async function linkHelperAccount(
  firestore: any,
  secretaryId: string,
  helperUser: { uid: string; email?: string | null; displayName?: string | null }
) {
  if (!firestore || !secretaryId || !helperUser?.uid) return false;
  // Não vincula o secretário a ele mesmo
  if (secretaryId === helperUser.uid) return false;

  try {
    const helperName = helperUser.displayName?.trim() || helperUser.email?.split('@')[0] || 'Servo de Contas';
    const helperEmail = helperUser.email || '';
    const now = new Date().toISOString();

    // 1. Registra imediatamente no documento de membership do próprio ajudante
    const helperMembershipRef = doc(firestore, 'users', helperUser.uid, 'membership', 'team');
    await setDoc(helperMembershipRef, {
      secretaryId: secretaryId,
      role: 'accounts_servant',
      connectedAt: now,
      helperEmail,
      helperName,
    }, { merge: true });

    // 2. Salva localmente para garantir resposta instantânea da interface
    saveStoredLinkedSecretary(helperUser.uid, secretaryId);
    clearPendingInvite();

    // 3. Garante que os termos e políticas constem como aceitos para o ajudante não ver modal invasivo
    try {
      const helperSettingsRef = doc(firestore, 'users', helperUser.uid, 'settings', 'general');
      await setDoc(helperSettingsRef, {
        acceptedTermsAt: now,
        acceptedTermsVersion: "v1_2026-07",
      }, { merge: true });
      if (typeof window !== 'undefined') {
        localStorage.setItem(`donativos_terms_accepted_${helperUser.uid}`, 'true');
      }
    } catch (e) {
      // Ignora erro menor de sync local
    }

    // 4. Atualiza as configurações do secretário para registrar o ajudante e confirmar a equipe
    try {
      const secretarySettingsRef = doc(firestore, 'users', secretaryId, 'settings', 'general');
      await setDoc(secretarySettingsRef, {
        helperId: helperUser.uid,
        helperEmail: helperEmail,
        helperName: helperName,
        helperConnectedAt: now,
        workMode: 'team',
      }, { merge: true });
    } catch (secError) {
      console.warn('Aviso ao sincronizar dados no perfil do secretário:', secError);
    }

    // 5. Cria registro na coleção de convites para redundância
    try {
      const inviteRef = doc(firestore, 'invites', secretaryId);
      await setDoc(inviteRef, {
        secretaryId: secretaryId,
        helperId: helperUser.uid,
        helperEmail: helperEmail,
        updatedAt: now,
      }, { merge: true });
    } catch (invError) {
      console.warn('Aviso ao salvar registro de convite:', invError);
    }

    return true;
  } catch (error) {
    console.error('Erro ao vincular ajudante:', error);
    // Mesmo se falhar remotamente em alguma etapa, se tiver salvo o local, tenta manter
    saveStoredLinkedSecretary(helperUser.uid, secretaryId);
    return false;
  }
}

/**
 * Desvincula o ajudante nas configurações do secretário
 */
export async function unlinkHelperAccount(firestore: any, secretaryId: string) {
  if (!firestore || !secretaryId) return false;
  try {
    const secretarySettingsRef = doc(firestore, 'users', secretaryId, 'settings', 'general');
    await updateDoc(secretarySettingsRef, {
      helperId: '',
      helperEmail: '',
      helperName: '',
      helperConnectedAt: '',
    });
    return true;
  } catch (error) {
    console.error('Erro ao desvincular ajudante:', error);
    return false;
  }
}

/**
 * Hook para gerenciar e recuperar a associação de equipe do usuário logado em tempo real
 */
export function useTeamMembership(userId?: string) {
  const firestore = useFirestore();
  const [linkedSecretaryId, setLinkedSecretaryId] = useState<string | null>(() => getStoredLinkedSecretary(userId));
  const [isRoleAssistant, setIsRoleAssistant] = useState<boolean>(() => {
    return userId ? getStoredRole(userId) === 'accounts_servant' : false;
  });
  const [congregationName, setCongregationName] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('app_congregation_name') || '';
    }
    return '';
  });
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    // Inicializa instantaneamente com o armazenado no localStorage se disponível
    const stored = getStoredLinkedSecretary(userId);
    if (stored && stored !== userId) {
      setLinkedSecretaryId(stored);
    }

    const storedRole = getStoredRole(userId);
    if (storedRole === 'accounts_servant') {
      setIsRoleAssistant(true);
    }

    // Verifica primeiro se tem convite pendente guardado para este usuário
    const pendingInvite = getPendingInvite();
    if (pendingInvite && pendingInvite !== userId) {
      setLinkedSecretaryId(pendingInvite);
      saveStoredLinkedSecretary(userId, pendingInvite);
      setIsRoleAssistant(true);
    }

    if (!firestore) {
      setLoading(false);
      return;
    }

    // Escuta em tempo real o documento de associação da equipe
    const membershipRef = doc(firestore, 'users', userId, 'membership', 'team');
    const unsubscribe = onSnapshot(
      membershipRef,
      async (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          if (data?.role === 'accounts_servant') {
            setIsRoleAssistant(true);
            saveStoredRole('accounts_servant', userId);
          }
          if (data?.congregationName) {
            setCongregationName(data.congregationName);
            if (typeof window !== 'undefined') {
              localStorage.setItem('app_congregation_name', data.congregationName);
            }
          }
          if (data?.secretaryId && data.secretaryId !== userId) {
            setLinkedSecretaryId(data.secretaryId);
            saveStoredLinkedSecretary(userId, data.secretaryId);
            setIsRoleAssistant(true);
            setLoading(false);
            return;
          }
        }
        
        // Se não encontrou secretaryId direto, consulta a coleção de convites
        try {
          const invQuery = query(collection(firestore, 'invites'), where('helperId', '==', userId));
          const invSnap = await getDocs(invQuery);
          if (!invSnap.empty) {
            const foundSecId = invSnap.docs[0].data()?.secretaryId;
            if (foundSecId && foundSecId !== userId) {
              setLinkedSecretaryId(foundSecId);
              saveStoredLinkedSecretary(userId, foundSecId);
              setIsRoleAssistant(true);
              setDoc(membershipRef, {
                secretaryId: foundSecId,
                role: 'accounts_servant',
                connectedAt: new Date().toISOString(),
              }, { merge: true }).catch(() => {});
              setLoading(false);
              return;
            }
          }
        } catch (e) {
          // Busca de fallback silenciosa
        }

        // Se não encontrou no Firestore, verifica o localStorage ou convite pendente
        const currentPending = getPendingInvite();
        if (currentPending && currentPending !== userId) {
          setLinkedSecretaryId(currentPending);
          saveStoredLinkedSecretary(userId, currentPending);
          setIsRoleAssistant(true);
          // Auto-registra no Firestore para consistência
          setDoc(membershipRef, {
            secretaryId: currentPending,
            role: 'accounts_servant',
            connectedAt: new Date().toISOString(),
          }, { merge: true }).catch(() => {});
        } else {
          const stored = getStoredLinkedSecretary(userId);
          if (stored && stored !== userId) {
            setLinkedSecretaryId(stored);
            setIsRoleAssistant(true);
            setDoc(membershipRef, {
              secretaryId: stored,
              role: 'accounts_servant',
              connectedAt: new Date().toISOString(),
            }, { merge: true }).catch(() => {});
          }
        }
        setLoading(false);
      },
      (error) => {
        console.warn('Erro ao escutar associação de equipe:', error);
        const stored = getStoredLinkedSecretary(userId);
        if (stored && stored !== userId) {
          setLinkedSecretaryId(stored);
          setIsRoleAssistant(true);
        }
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [firestore, userId]);

  const storedSecretary = userId ? getStoredLinkedSecretary(userId) : null;
  const storedRole = userId ? getStoredRole(userId) : 'secretary';
  const activeSecretary = (linkedSecretaryId && linkedSecretaryId !== userId) ? linkedSecretaryId : (storedSecretary && storedSecretary !== userId ? storedSecretary : null);
  const isHelper = Boolean(activeSecretary);
  const effectiveUserId = activeSecretary ? activeSecretary : (userId || '');
  const effectiveRole = isHelper ? 'accounts_servant' : 'secretary';

  return {
    isHelper,
    linkedSecretaryId: activeSecretary,
    effectiveUserId,
    effectiveRole,
    congregationName,
    loading
  };
}
