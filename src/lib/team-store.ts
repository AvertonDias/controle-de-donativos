"use client";

import { useState, useEffect } from 'react';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { getStoredRole, saveStoredRole } from '@/lib/role-store';

export interface HelperInfo {
  id?: string;
  name?: string;
  email?: string;
  connectedAt?: string;
}

export interface HelperInvite {
  id: string;
  secretaryId: string;
  congregationName?: string;
  invitedEmail?: string;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt: string;
  expiresAtIso?: string;
  expiresAt?: any;
  acceptedByUid?: string;
  acceptedByEmail?: string;
  acceptedByName?: string;
  acceptedAt?: string;
  revokedAt?: string;
}

const STORAGE_SECRETARY_KEY = 'app_linked_secretary_';
const STORAGE_PENDING_INVITE_TOKEN = 'app_pending_invite_token';
const LEGACY_STORAGE_PENDING_INVITE = 'app_pending_invite_secretary_id';
const INVITE_TTL_DAYS = 7;

export function generateSecureToken(byteLength: number = 24): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(byteLength);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error('Gerador criptográfico indisponível neste ambiente.');
}

export function isValidInviteToken(token: string | null | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  return /^[a-zA-Z0-9_-]{32,128}$/.test(token.trim());
}

export function savePendingInviteToken(token: string) {
  if (typeof window === 'undefined') return;
  if (!isValidInviteToken(token)) return;
  try {
    localStorage.setItem(STORAGE_PENDING_INVITE_TOKEN, token.trim());
    localStorage.removeItem(LEGACY_STORAGE_PENDING_INVITE);
  } catch (e) {
    console.error('Erro ao salvar token de convite pendente:', e);
  }
}

export function getPendingInviteToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = localStorage.getItem(STORAGE_PENDING_INVITE_TOKEN);
    return isValidInviteToken(val) ? val!.trim() : null;
  } catch {
    return null;
  }
}

export function clearPendingInviteToken() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_PENDING_INVITE_TOKEN);
    localStorage.removeItem(LEGACY_STORAGE_PENDING_INVITE);
  } catch (e) {
    console.error('Erro ao limpar token de convite pendente:', e);
  }
}

/**
 * Mantido apenas para compatibilidade de imports; nunca expõe um UID/token não aceito
 * como secretaryId de acesso.
 */
export function savePendingInvite(token: string) {
  savePendingInviteToken(token);
}

export function getPendingInvite(): string | null {
  return null;
}

export function clearPendingInvite() {
  clearPendingInviteToken();
}

export function clearHelperMembership(userId?: string) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.removeItem(`${STORAGE_SECRETARY_KEY}${userId}`);
    localStorage.removeItem(`app_user_role_${userId}`);
    localStorage.removeItem(`app_role_${userId}`);
    clearPendingInviteToken();
    saveStoredRole('secretary', userId);
  } catch (e) {
    console.error('Erro ao limpar membership:', e);
  }
}

export function getStoredLinkedSecretary(userId?: string): string | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const val = localStorage.getItem(`${STORAGE_SECRETARY_KEY}${userId}`);
    return val && val !== userId ? val : null;
  } catch {
    return null;
  }
}

export function saveStoredLinkedSecretary(userId: string, secretaryId: string | null) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    if (secretaryId && secretaryId !== userId) {
      localStorage.setItem(`${STORAGE_SECRETARY_KEY}${userId}`, secretaryId);
      localStorage.setItem(`app_user_role_${userId}`, 'accounts_servant');
    } else {
      localStorage.removeItem(`${STORAGE_SECRETARY_KEY}${userId}`);
      localStorage.removeItem(`app_role_${userId}`);
      localStorage.setItem(`app_user_role_${userId}`, 'secretary');
    }
  } catch (e) {
    console.error('Erro ao salvar secretário vinculado:', e);
  }
}

/**
 * Cria um convite seguro com token criptográfico aleatório, validade de 7 dias,
 * uso único e restrição opcional de e-mail.
 */
export async function createHelperInvite(
  firestore: any,
  secretaryUser: { uid: string },
  congregationName?: string,
  invitedEmail?: string
): Promise<HelperInvite | null> {
  if (!firestore || !secretaryUser?.uid) return null;

  try {
    const token = generateSecureToken(24);
    const now = new Date();
    const expiresDate = new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);
    const normalizedEmail = invitedEmail?.trim().toLowerCase() || '';
    const trimmedCong = congregationName?.trim() || '';

    const invitePayload: Record<string, any> = {
      id: token,
      secretaryId: secretaryUser.uid,
      status: 'pending',
      createdAt: now.toISOString(),
      createdAtServer: serverTimestamp(),
      expiresAt: Timestamp.fromDate(expiresDate),
      expiresAtIso: expiresDate.toISOString(),
    };

    if (trimmedCong) {
      invitePayload.congregationName = trimmedCong;
    }
    if (normalizedEmail) {
      invitePayload.invitedEmail = normalizedEmail;
    }

    const batch = writeBatch(firestore);
    const inviteRef = doc(firestore, 'invites', token);
    batch.set(inviteRef, invitePayload);

    const settingsRef = doc(firestore, 'users', secretaryUser.uid, 'settings', 'general');
    batch.set(
      settingsRef,
      {
        activeInviteToken: token,
        workMode: 'team',
      },
      { merge: true }
    );

    await batch.commit();

    return {
      id: token,
      secretaryId: secretaryUser.uid,
      congregationName: trimmedCong,
      invitedEmail: normalizedEmail,
      status: 'pending',
      createdAt: now.toISOString(),
      expiresAtIso: expiresDate.toISOString(),
      expiresAt: Timestamp.fromDate(expiresDate),
    };
  } catch (error) {
    console.error('Erro ao criar convite seguro de ajudante:', error);
    return null;
  }
}

/**
 * Revoga (cancela) um convite pendente do secretário.
 */
export async function revokeHelperInvite(
  firestore: any,
  secretaryId: string,
  token: string
): Promise<boolean> {
  if (!firestore || !secretaryId || !isValidInviteToken(token)) return false;

  try {
    const batch = writeBatch(firestore);
    const inviteRef = doc(firestore, 'invites', token.trim());
    batch.update(inviteRef, {
      status: 'revoked',
      revokedAt: new Date().toISOString(),
    });

    const settingsRef = doc(firestore, 'users', secretaryId, 'settings', 'general');
    batch.set(settingsRef, { activeInviteToken: '' }, { merge: true });

    await batch.commit();
    return true;
  } catch (error) {
    console.error('Erro ao revogar convite:', error);
    return false;
  }
}

/**
 * Lê um convite existente pelo token (permitido apenas ao dono ou ao convidado autorizado).
 */
export async function getHelperInviteByToken(
  firestore: any,
  token: string | undefined | null
): Promise<HelperInvite | null> {
  if (!firestore || !isValidInviteToken(token)) return null;
  try {
    const inviteRef = doc(firestore, 'invites', token!.trim());
    const snap = await getDoc(inviteRef);
    if (!snap.exists()) return null;
    const data = snap.data() as HelperInvite;
    return { ...data, id: snap.id };
  } catch {
    return null;
  }
}

/**
 * Aceita um convite de ajudante usando writeBatch atômico validado pelas regras do Firestore.
 * Requer token forte, não expirado, com status 'pending' e uso único.
 */
export async function acceptHelperInvite(
  firestore: any,
  token: string,
  helperUser: { uid: string; email?: string | null; displayName?: string | null; emailVerified?: boolean }
): Promise<{ ok: boolean; secretaryId?: string; reason?: string }> {
  if (!firestore || !helperUser?.uid) {
    return { ok: false, reason: 'Sessão inválida. Faça login novamente.' };
  }

  const trimmedToken = (token || '').trim();
  if (!isValidInviteToken(trimmedToken)) {
    clearPendingInviteToken();
    return {
      ok: false,
      reason: 'Link de convite inválido ou antigo. Solicite um novo link ao Secretário.',
    };
  }

  try {
    const inviteRef = doc(firestore, 'invites', trimmedToken);
    const inviteSnap = await getDoc(inviteRef);

    if (!inviteSnap.exists()) {
      clearPendingInviteToken();
      return { ok: false, reason: 'Convite não encontrado ou cancelado.' };
    }

    const invite = inviteSnap.data() as HelperInvite;
    const secretaryId = invite.secretaryId;

    if (!secretaryId || secretaryId === helperUser.uid) {
      clearPendingInviteToken();
      return { ok: false, reason: 'Você não pode aceitar o próprio convite.' };
    }

    if (invite.status !== 'pending') {
      clearPendingInviteToken();
      return {
        ok: false,
        reason: invite.status === 'accepted'
          ? 'Este convite já foi utilizado.'
          : 'Este convite foi cancelado pelo Secretário.',
      };
    }

    const expiresMs =
      invite.expiresAt && typeof invite.expiresAt.toMillis === 'function'
        ? invite.expiresAt.toMillis()
        : invite.expiresAtIso
        ? Date.parse(invite.expiresAtIso)
        : 0;

    if (!expiresMs || Date.now() >= expiresMs) {
      clearPendingInviteToken();
      return {
        ok: false,
        reason: 'Este convite expirou. Solicite um novo link ao Secretário.',
      };
    }

    const invitedEmail = (invite.invitedEmail || '').trim().toLowerCase();
    const userEmail = (helperUser.email || '').trim().toLowerCase();
    if (invitedEmail) {
      if (userEmail !== invitedEmail) {
        return {
          ok: false,
          reason: `Este convite é exclusivo para o e-mail ${invitedEmail}.`,
        };
      }
      if (!helperUser.emailVerified) {
        return {
          ok: false,
          reason: 'Confirme seu e-mail (ou entre com a conta Google correspondente) para aceitar este convite restrito.',
        };
      }
    }

    const helperName =
      helperUser.displayName?.trim() ||
      helperUser.email?.split('@')[0] ||
      'Servo de Contas';
    const helperEmail = helperUser.email || '';
    const nowIso = new Date().toISOString();

    const batch = writeBatch(firestore);

    // 1. Consome o convite (uso único)
    batch.update(inviteRef, {
      status: 'accepted',
      acceptedByUid: helperUser.uid,
      acceptedByEmail: helperEmail,
      acceptedByName: helperName,
      acceptedAt: nowIso,
      acceptedAtServer: serverTimestamp(),
    });

    // 2. Cria o vínculo verificável no documento do secretário
    const teamMemberRef = doc(firestore, 'users', secretaryId, 'teamMembers', helperUser.uid);
    batch.set(teamMemberRef, {
      secretaryId,
      helperId: helperUser.uid,
      inviteId: trimmedToken,
      role: 'accounts_servant',
      status: 'active',
      helperEmail,
      helperName,
      connectedAt: nowIso,
      updatedAt: serverTimestamp(),
    });

    // 3. Atualiza as configurações do secretário para manter compatibilidade de exibição
    const secretarySettingsRef = doc(firestore, 'users', secretaryId, 'settings', 'general');
    batch.update(secretarySettingsRef, {
      helperId: helperUser.uid,
      helperEmail,
      helperName,
      helperConnectedAt: nowIso,
      workMode: 'team',
      activeInviteToken: '',
    });

    // 4. Registra o vínculo no documento de membership do próprio ajudante
    const helperMembershipRef = doc(firestore, 'users', helperUser.uid, 'membership', 'team');
    const membershipPayload: Record<string, any> = {
      secretaryId,
      inviteId: trimmedToken,
      role: 'accounts_servant',
      connectedAt: nowIso,
      helperEmail,
      helperName,
    };
    if (invite.congregationName) {
      membershipPayload.congregationName = invite.congregationName;
    }
    batch.set(helperMembershipRef, membershipPayload, { merge: true });

    await batch.commit();

    saveStoredLinkedSecretary(helperUser.uid, secretaryId);
    clearPendingInviteToken();

    // Aceite dos termos no perfil próprio do ajudante (fora do batch cruzado)
    try {
      const helperSettingsRef = doc(firestore, 'users', helperUser.uid, 'settings', 'general');
      await setDoc(
        helperSettingsRef,
        {
          acceptedTermsAt: nowIso,
          acceptedTermsVersion: 'v1_2026-07',
        },
        { merge: true }
      );
      if (typeof window !== 'undefined') {
        localStorage.setItem(`donativos_terms_accepted_${helperUser.uid}`, 'true');
      }
    } catch {
      // ignora erro secundário local
    }

    return { ok: true, secretaryId };
  } catch (error: any) {
    console.error('Erro ao aceitar convite de ajudante:', error);
    const code = error?.code || '';
    if (code === 'permission-denied') {
      return {
        ok: false,
        reason: 'Convite inválido, expirado, já utilizado ou restrito a outro e-mail verificado.',
      };
    }
    return { ok: false, reason: 'Não foi possível validar o convite agora.' };
  }
}

/**
 * Desvincula o ajudante nas configurações do secretário e revoga o acesso imediatamente.
 */
export async function unlinkHelperAccount(
  firestore: any,
  secretaryId: string,
  helperId?: string
): Promise<boolean> {
  if (!firestore || !secretaryId) return false;
  try {
    let targetHelperId = helperId?.trim() || '';
    const secretarySettingsRef = doc(firestore, 'users', secretaryId, 'settings', 'general');

    if (!targetHelperId) {
      const snap = await getDoc(secretarySettingsRef);
      if (snap.exists()) {
        const val = snap.data()?.helperId;
        if (typeof val === 'string') targetHelperId = val.trim();
      }
    }

    const nowIso = new Date().toISOString();
    const batch = writeBatch(firestore);

    batch.update(secretarySettingsRef, {
      helperId: '',
      helperEmail: '',
      helperName: '',
      helperConnectedAt: '',
      activeInviteToken: '',
    });

    if (targetHelperId) {
      const teamMemberRef = doc(firestore, 'users', secretaryId, 'teamMembers', targetHelperId);
      batch.set(
        teamMemberRef,
        {
          secretaryId,
          helperId: targetHelperId,
          status: 'revoked',
          revokedAt: nowIso,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    await batch.commit();

    // Limpeza auxiliar do membership do ajudante (falha silenciosa caso conta tenha sido removida)
    if (targetHelperId) {
      try {
        const helperMembershipRef = doc(firestore, 'users', targetHelperId, 'membership', 'team');
        await updateDoc(helperMembershipRef, {
          secretaryId: '',
          role: 'secretary',
          revokedAt: nowIso,
        });
      } catch {
        // O acesso já foi revogado em teamMembers e settings/general
      }
    }

    return true;
  } catch (error) {
    console.error('Erro ao desvincular ajudante:', error);
    return false;
  }
}

/**
 * Hook para gerenciar e recuperar a associação de equipe do usuário logado em tempo real.
 * Não confia em localStorage para auto-gravar vínculos no Firestore e verifica revogação.
 */
export function useTeamMembership(userId?: string) {
  const firestore = useFirestore();
  // Nunca confia em localStorage antes de confirmar teamMembers ativo no Firestore
  const [linkedSecretaryId, setLinkedSecretaryId] = useState<string | null>(null);
  const [congregationName, setCongregationName] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('app_congregation_name') || '';
    }
    return '';
  });
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (!userId) {
      setLinkedSecretaryId(null);
      setLoading(false);
      return;
    }

    if (!firestore) {
      setLinkedSecretaryId(null);
      setLoading(false);
      return;
    }

    let isCancelled = false;
    setLoading(true);
    setLinkedSecretaryId(null);

    let memberUnsubscribe: (() => void) | null = null;
    let currentWatchedSecretary = '';

    const membershipRef = doc(firestore, 'users', userId, 'membership', 'team');

    const stopMemberWatch = () => {
      if (memberUnsubscribe) {
        memberUnsubscribe();
        memberUnsubscribe = null;
      }
      currentWatchedSecretary = '';
    };

    const clearObsoleteWorkspaceLink = (clearFirestoreMembership: boolean) => {
      if (isCancelled) return;
      setLinkedSecretaryId(null);
      saveStoredLinkedSecretary(userId, null);
      if (clearFirestoreMembership) {
        updateDoc(membershipRef, {
          secretaryId: '',
          role: 'secretary',
          revokedAt: new Date().toISOString(),
        }).catch(() => {});
      }
      setLoading(false);
    };

    const watchAndVerifyMember = (secretaryId: string) => {
      if (currentWatchedSecretary === secretaryId) return;
      stopMemberWatch();
      currentWatchedSecretary = secretaryId;

      const memberRef = doc(firestore, 'users', secretaryId, 'teamMembers', userId);
      memberUnsubscribe = onSnapshot(
        memberRef,
        async (memberSnap) => {
          if (isCancelled) return;

          if (memberSnap.exists()) {
            const mData = memberSnap.data();
            const isValidActive =
              mData?.status === 'active' &&
              mData?.secretaryId === secretaryId &&
              mData?.helperId === userId;

            if (isValidActive) {
              setLinkedSecretaryId(secretaryId);
              saveStoredLinkedSecretary(userId, secretaryId);
              setLoading(false);
            } else {
              clearObsoleteWorkspaceLink(true);
            }
            return;
          }

          // Compatibilidade apenas se existir vínculo legado ativo confirmado em settings/general
          try {
            const secSettingsRef = doc(firestore, 'users', secretaryId, 'settings', 'general');
            const secSettingsSnap = await getDoc(secSettingsRef);
            if (isCancelled) return;
            if (secSettingsSnap.exists() && secSettingsSnap.data()?.helperId === userId) {
              setLinkedSecretaryId(secretaryId);
              saveStoredLinkedSecretary(userId, secretaryId);
              setLoading(false);
              return;
            }
          } catch {
            // Sem permissão para ler settings/general do outro UID: vínculo obsoleto/inválido
          }

          clearObsoleteWorkspaceLink(true);
        },
        (error) => {
          clearObsoleteWorkspaceLink(error?.code === 'permission-denied');
        }
      );
    };

    const unsubscribe = onSnapshot(
      membershipRef,
      (snapshot) => {
        if (isCancelled) return;

        if (snapshot.exists()) {
          const data = snapshot.data();
          if (typeof data?.congregationName === 'string' && data.congregationName) {
            setCongregationName(data.congregationName);
            if (typeof window !== 'undefined') {
              localStorage.setItem('app_congregation_name', data.congregationName);
            }
          }

          if (typeof data?.secretaryId === 'string' && data.secretaryId && data.secretaryId !== userId) {
            watchAndVerifyMember(data.secretaryId);
            return;
          }
        }

        // Sem vínculo ativo no Firestore: limpa cache local obsoleto e usa próprio UID
        stopMemberWatch();
        clearObsoleteWorkspaceLink(false);
      },
      (error) => {
        console.warn('Aviso ao escutar associação de equipe:', error);
        stopMemberWatch();
        clearObsoleteWorkspaceLink(false);
      }
    );

    return () => {
      isCancelled = true;
      unsubscribe();
      stopMemberWatch();
    };
  }, [firestore, userId]);

  const activeSecretary =
    !loading && linkedSecretaryId && linkedSecretaryId !== userId ? linkedSecretaryId : null;
  const isHelper = Boolean(activeSecretary);
  const effectiveUserId = loading ? '' : (activeSecretary || userId || '');
  const effectiveRole = isHelper ? 'accounts_servant' : 'secretary';

  // Garante coerência com role-store quando o vínculo está confirmado
  useEffect(() => {
    if (!userId || loading) return;
    if (isHelper) {
      if (getStoredRole(userId) !== 'accounts_servant') {
        saveStoredRole('accounts_servant', userId);
      }
    } else if (getStoredRole(userId) !== 'secretary') {
      saveStoredRole('secretary', userId);
    }
  }, [userId, isHelper, loading]);

  return {
    isHelper,
    linkedSecretaryId: activeSecretary,
    effectiveUserId,
    effectiveRole,
    congregationName,
    loading,
  };
}
