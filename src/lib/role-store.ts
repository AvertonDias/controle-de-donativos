"use client";

import { useState, useEffect } from 'react';

export type AppRole = 'secretary' | 'accounts_servant';

const STORAGE_KEY_PREFIX = 'app_user_role_';

export function getStoredRole(userId?: string): AppRole {
  if (typeof window === 'undefined') return 'secretary';
  try {
    const key = `${STORAGE_KEY_PREFIX}${userId || 'default'}`;
    const saved = localStorage.getItem(key);
    if (saved === 'secretary' || saved === 'accounts_servant') {
      return saved;
    }
  } catch (e) {
    console.error('Erro ao ler papel do usuário:', e);
  }
  return 'secretary';
}

export function saveStoredRole(role: AppRole, userId?: string) {
  if (typeof window === 'undefined') return;
  try {
    const key = `${STORAGE_KEY_PREFIX}${userId || 'default'}`;
    localStorage.setItem(key, role);
    window.dispatchEvent(new CustomEvent('app_role_changed', { detail: { role, userId } }));
  } catch (e) {
    console.error('Erro ao salvar papel do usuário:', e);
  }
}

export function useAppRole(userId?: string) {
  const [role, setRoleState] = useState<AppRole>(() => getStoredRole(userId));

  useEffect(() => {
    setRoleState(getStoredRole(userId));

    const handleRoleChange = (e: any) => {
      const detail = e.detail;
      if (!userId || !detail?.userId || detail.userId === userId) {
        setRoleState(getStoredRole(userId));
      }
    };

    window.addEventListener('app_role_changed', handleRoleChange);
    window.addEventListener('storage', handleRoleChange);

    return () => {
      window.removeEventListener('app_role_changed', handleRoleChange);
      window.removeEventListener('storage', handleRoleChange);
    };
  }, [userId]);

  const switchRole = (newRole: AppRole) => {
    saveStoredRole(newRole, userId);
    setRoleState(newRole);
  };

  return {
    role,
    setRole: switchRole,
    isSecretary: role === 'secretary',
    isAccountsServant: role === 'accounts_servant',
    roleLabel: role === 'secretary' ? 'Secretário' : 'Servo de Contas',
  };
}
