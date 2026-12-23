"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore, useFirebaseApp } from "@/firebase";
import { useUserSettings } from "@/lib/settings-store";
import { useJwDonate } from "@/lib/jw-donate-store";
import { doc, setDoc } from "firebase/firestore";
import {
  unlinkHelperAccount,
  useTeamMembership,
  createHelperInvite,
  revokeHelperInvite,
  getHelperInviteByToken,
  HelperInvite,
} from "@/lib/team-store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { 
  Menu, 
  Calendar, 
  Save, 
  AlertTriangle, 
  User, 
  Users, 
  Bell, 
  Clock, 
  Send, 
  CheckCircle, 
  CheckCircle2, 
  XCircle, 
  Copy, 
  Check, 
  Share2, 
  UserPlus, 
  Trash2,
  ArrowRightLeft,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Loader2,
  Building,
  Globe,
  PlayCircle
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import Image from "next/image";
import { Progress } from "@/components/ui/progress";
import { 
  createTransferInvite, 
  cancelTransferInvite,
} from "@/lib/transfer-store";
import { 
  getNotificationPermissionStatusAsync, 
  requestNotificationPermission, 
  sendReceiptNotification 
} from "@/lib/notification-service";
import { registerDevicePushToken } from "@/lib/fcm-client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AppVersionLabel } from "@/components/app-version-label";
import {
  ExactAlarmPromptDialog,
  useExactAlarmPrompt,
} from "@/components/exact-alarm-prompt";

const DAYS_OF_WEEK = [
  { id: 0, label: "Domingo" },
  { id: 1, label: "Segunda-feira" },
  { id: 2, label: "Terça-feira" },
  { id: 3, label: "Quarta-feira" },
  { id: 4, label: "Quinta-feira" },
  { id: 5, label: "Sexta-feira" },
  { id: 6, label: "Sábado" },
];

export default function SettingsPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const { user, loading: userLoading } = useUser();
  const { isHelper, effectiveUserId, loading: teamLoading } = useTeamMembership(user?.uid);
  const isDefiniteHelper = !teamLoading && isHelper;

  const targetUserId = !teamLoading ? (effectiveUserId || user?.uid) : undefined;
  const { settings, updateSettings, loading: settingsLoading } = useUserSettings(targetUserId);
  const { isMobile, openMobile, open } = useSidebar();
  const { toast } = useToast();
  const {
    exactAlarmStatus,
    dialogOpen: exactAlarmDialogOpen,
    setDialogOpen: setExactAlarmDialogOpen,
    checkAndPromptIfNeeded,
    handleDismiss: handleDismissExactAlarm,
    handleContinue: handleContinueExactAlarm,
  } = useExactAlarmPrompt();
  
  const [selectedDays, setSelectedDays] = React.useState<number[]>([]);
  const [secretaryName, setSecretaryName] = React.useState("");
  const [accountsServantName, setAccountsServantName] = React.useState("");
  const [workMode, setWorkMode] = React.useState<'solo' | 'team'>('solo');
  const [congregationName, setCongregationName] = React.useState("");
  const [receiptRemindersEnabled, setReceiptRemindersEnabled] = React.useState(true);
  const [reminderTime, setReminderTime] = React.useState("11:00");
  const [permissionStatus, setPermissionStatus] = React.useState<string>("default");
  const [showExitConfirm, setShowExitConfirm] = React.useState(false);
  const [showUnlinkConfirm, setShowUnlinkConfirm] = React.useState(false);
  const [copiedInvite, setCopiedInvite] = React.useState(false);
  const [unlinking, setUnlinking] = React.useState(false);
  const [activeInvite, setActiveInvite] = React.useState<HelperInvite | null>(null);
  const [loadingInvite, setLoadingInvite] = React.useState(false);
  const [creatingInvite, setCreatingInvite] = React.useState(false);
  const [revokingInvite, setRevokingInvite] = React.useState(false);
  const [invitedEmailInput, setInvitedEmailInput] = React.useState("");

  // Estados de Transferência de Responsabilidade
  const [transferLoading, setTransferLoading] = React.useState(false);
  const [transferProgressMsg, setTransferProgressMsg] = React.useState("");
  const [transferProgressPct, setTransferProgressPct] = React.useState(0);
  const [copiedTransfer, setCopiedTransfer] = React.useState(false);
  const [showTransferHelperConfirm, setShowTransferHelperConfirm] = React.useState(false);
  const [showCancelTransferConfirm, setShowCancelTransferConfirm] = React.useState(false);

  const isSidebarOpen = isMobile ? openMobile : open;

  React.useEffect(() => {
    if (!userLoading && !user) {
      router.push("/login");
    }
    getNotificationPermissionStatusAsync()
      .then((status) => setPermissionStatus(status))
      .catch(() => {});
  }, [user, userLoading, router]);

  // Ajudantes não podem acessar as configurações da congregação
  React.useEffect(() => {
    if (isDefiniteHelper) {
      toast({
        title: "Acesso restrito ao Secretário",
        description: "As configurações da congregação são gerenciadas exclusivamente pelo Secretário titular.",
      });
      router.replace("/");
    }
  }, [isDefiniteHelper, router, toast]);

  React.useEffect(() => {
    if (settings) {
      setSelectedDays(Array.isArray(settings.meetingDays) ? settings.meetingDays : []);
      setSecretaryName(settings.secretaryName || "");
      setAccountsServantName(settings.accountsServantName || "");
      setWorkMode(settings.workMode || "solo");
      setCongregationName(settings.congregationName || "");
      setReceiptRemindersEnabled(settings.receiptRemindersEnabled ?? true);
      setReminderTime(settings.reminderTime || "11:00");
    }
  }, [settings]);

  // Carrega detalhes do convite ativo seguro (por token armazenado nas configurações do secretário)
  React.useEffect(() => {
    const token = settings?.activeInviteToken?.trim();
    if (!firestore || !user?.uid || !token || settings?.helperId) {
      setActiveInvite(null);
      return;
    }

    let cancelled = false;
    setLoadingInvite(true);
    getHelperInviteByToken(firestore, token)
      .then((invite) => {
        if (cancelled) return;
        if (!invite || invite.status !== 'pending') {
          setActiveInvite(null);
          return;
        }
        const expiresMs =
          invite.expiresAt && typeof invite.expiresAt.toMillis === 'function'
            ? invite.expiresAt.toMillis()
            : invite.expiresAtIso
            ? Date.parse(invite.expiresAtIso)
            : 0;
        if (!expiresMs || Date.now() >= expiresMs) {
          setActiveInvite(null);
          return;
        }
        setActiveInvite(invite);
      })
      .finally(() => {
        if (!cancelled) setLoadingInvite(false);
      });

    return () => {
      cancelled = true;
    };
  }, [firestore, user?.uid, settings?.activeInviteToken, settings?.helperId]);

  const hasChanges = React.useMemo(() => {
    const sortedCurrentDays = [...selectedDays].sort((a, b) => a - b);
    const sortedSavedDays = [...(settings?.meetingDays || [])].sort((a, b) => a - b);
    
    return (
      JSON.stringify(sortedCurrentDays) !== JSON.stringify(sortedSavedDays) ||
      secretaryName !== (settings?.secretaryName || "") ||
      accountsServantName !== (settings?.accountsServantName || "") ||
      workMode !== (settings?.workMode || "solo") ||
      congregationName !== (settings?.congregationName || "") ||
      receiptRemindersEnabled !== (settings?.receiptRemindersEnabled ?? true) ||
      reminderTime !== (settings?.reminderTime || "11:00")
    );
  }, [selectedDays, secretaryName, accountsServantName, workMode, congregationName, receiptRemindersEnabled, reminderTime, settings]);

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__SETTINGS_DIRTY__ = hasChanges;
    }
    return () => {
      if (typeof window !== 'undefined') {
        (window as any).__SETTINGS_DIRTY__ = false;
      }
    };
  }, [hasChanges]);

  React.useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasChanges]);

  const toggleDay = (dayId: number) => {
    setSelectedDays(prev => 
      prev.includes(dayId) 
        ? prev.filter(id => id !== dayId) 
        : [...prev, dayId].sort()
    );
  };

  const handleToggleNotifications = async () => {
    if (receiptRemindersEnabled) {
      setReceiptRemindersEnabled(false);
      toast({
        title: "Notificações Desativadas",
        description: "Os lembretes automáticos de recibos foram desativados.",
      });
    } else {
      setReceiptRemindersEnabled(true);
      const res = await requestNotificationPermission();
      setPermissionStatus(res);
      if (res === 'granted') {
        const token = await registerDevicePushToken(firebaseApp, firestore, user?.uid, true);
        toast({
          title: token ? "Notificações Ativadas!" : "Permissão Concedida",
          description: token
            ? "Você receberá lembretes automáticos e avisos da equipe mesmo com o aplicativo fechado."
            : "Permissão liberada, mas não foi possível registrar o push remoto neste aparelho agora (confira VAPID no PWA ou google-services.json no APK).",
        });
        await checkAndPromptIfNeeded();
      } else if (res === 'denied') {
        toast({
          variant: "destructive",
          title: "Permissão Bloqueada",
          description: "Ativamos os lembretes no app, mas por favor autorize notificações nas configurações do aparelho ou navegador.",
        });
      }
    }
  };

  const handleTestNotification = async () => {
    let status = await getNotificationPermissionStatusAsync();
    let justGranted = false;
    if (status !== 'granted') {
      status = await requestNotificationPermission();
      setPermissionStatus(status);
      justGranted = status === 'granted';
    }
    
    if (status === 'granted') {
      const token = await registerDevicePushToken(firebaseApp, firestore, user?.uid, true);
      const timeStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const success = await sendReceiptNotification(
        "🔔 Lembrete de Teste - Controle de Donativos",
        token
          ? `As notificações push estão ativas e funcionando! (${timeStr})`
          : `Notificação local de teste funcionando! Push em segundo plano ainda não registrado. (${timeStr})`,
        `test-notification-${Date.now()}`
      );
      if (success) {
        toast({
          title: token ? "Notificação de Teste Enviada!" : "Notificação Local Enviada",
          description: token
            ? "Este aparelho está registrado para receber notificações mesmo com o app fechado."
            : "A notificação local funcionou, mas o token de push remoto não foi registrado (confira VAPID no PWA ou google-services.json no APK).",
        });
        if (justGranted) {
          await checkAndPromptIfNeeded();
        }
      } else {
        toast({
          variant: "destructive",
          title: "Erro ao enviar notificação",
          description: "Não foi possível disparar a notificação. Verifique se as notificações do sistema/navegador estão ativas.",
        });
      }
    } else {
      toast({
        variant: "destructive",
        title: "Permissão Negada",
        description: "É necessário autorizar as notificações no seu navegador para receber os alertas.",
      });
    }
  };

  const handleSave = () => {
    if (selectedDays.length < 2) {
      toast({
        variant: "destructive",
        title: "Selecione pelo menos 2 dias",
        description: "Por favor, selecione pelo menos 2 dias de reunião para salvar as configurações.",
      });
      return;
    }

    const trimmedCongregation = congregationName.trim();
    updateSettings({ 
      meetingDays: selectedDays,
      secretaryName,
      accountsServantName,
      receiptRemindersEnabled,
      reminderTime,
      workMode,
      congregationName: trimmedCongregation
    });

    if (typeof window !== 'undefined') {
      (window as any).__SETTINGS_DIRTY__ = false;
      try {
        localStorage.setItem('app_congregation_name', trimmedCongregation);
      } catch {
        // Ignora indisponibilidade de armazenamento local
      }
    }

    // Se houver ajudante conectado, sincroniza o nome da congregação no registro do ajudante
    if (firestore && settings?.helperId) {
      try {
        const helperMembershipRef = doc(firestore, 'users', settings.helperId, 'membership', 'team');
        setDoc(helperMembershipRef, {
          congregationName: trimmedCongregation
        }, { merge: true }).catch(() => {});
      } catch (e) {
        // Ignora erro menor de sync
      }
    }

    toast({
      title: "Configurações salvas!",
      description: "As configurações foram atualizadas com sucesso.",
    });
    router.push("/");
  };

  const inviteUrl =
    typeof window !== 'undefined' && activeInvite?.id
      ? `${window.location.origin}/register?invite=${encodeURIComponent(activeInvite.id)}`
      : '';

  const inviteExpiresLabel = React.useMemo(() => {
    if (!activeInvite) return '';
    const ms =
      activeInvite.expiresAt && typeof activeInvite.expiresAt.toMillis === 'function'
        ? activeInvite.expiresAt.toMillis()
        : activeInvite.expiresAtIso
        ? Date.parse(activeInvite.expiresAtIso)
        : 0;
    if (!ms) return '';
    return new Date(ms).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [activeInvite]);

  const handleCreateInvite = async () => {
    if (!firestore || !user?.uid) return;
    const emailTrimmed = invitedEmailInput.trim().toLowerCase();
    if (emailTrimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      toast({
        variant: "destructive",
        title: "E-mail inválido",
        description: "Informe um e-mail válido ou deixe o campo em branco.",
      });
      return;
    }

    setCreatingInvite(true);
    try {
      // Se já havia um convite pendente ativo, revoga antes de gerar um novo
      if (settings?.activeInviteToken) {
        await revokeHelperInvite(firestore, user.uid, settings.activeInviteToken);
      }
      const created = await createHelperInvite(
        firestore,
        user,
        congregationName.trim() || settings?.congregationName,
        emailTrimmed || undefined
      );
      if (created) {
        setActiveInvite(created);
        setInvitedEmailInput("");
        toast({
          title: "Link de convite gerado!",
          description: "Este link é único, válido por 7 dias e deixa de valer após o aceite.",
        });
      } else {
        toast({
          variant: "destructive",
          title: "Erro ao gerar convite",
          description: "Não foi possível criar o link de convite agora.",
        });
      }
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async () => {
    if (!firestore || !user?.uid || !activeInvite?.id) return;
    setRevokingInvite(true);
    try {
      const ok = await revokeHelperInvite(firestore, user.uid, activeInvite.id);
      if (ok) {
        setActiveInvite(null);
        toast({
          title: "Convite revogado",
          description: "O link anterior foi cancelado e não pode mais ser utilizado.",
        });
      } else {
        toast({
          variant: "destructive",
          title: "Erro ao revogar convite",
          description: "Tente novamente em alguns instantes.",
        });
      }
    } finally {
      setRevokingInvite(false);
    }
  };

  const getInviteMessage = () => {
    const rawCong = congregationName.trim() || settings?.congregationName?.trim() || '';
    const formattedCong = rawCong 
      ? (rawCong.toLowerCase().startsWith('congregação') ? rawCong : `congregação ${rawCong}`)
      : 'congregação';
    return `Você foi convidado para ser o Servo de Contas (Ajudante) da ${formattedCong} no aplicativo Controle de Donativos. Acesse o link único para se cadastrar: ${inviteUrl}`;
  };

  const handleCopyInvite = () => {
    if (!inviteUrl) return;
    const msg = getInviteMessage();
    navigator.clipboard.writeText(msg);
    setCopiedInvite(true);
    toast({
      title: "Mensagem de convite copiada!",
      description: "A mensagem com o link foi copiada para a área de transferência.",
    });
    setTimeout(() => setCopiedInvite(false), 3000);
  };

  const handleShareInvite = async () => {
    if (!inviteUrl) return;
    const msg = getInviteMessage();
    if (typeof navigator !== 'undefined' && (navigator as any).share) {
      try {
        await (navigator as any).share({
          title: 'Convite - Controle de Donativos',
          text: msg,
        });
      } catch (e) {
        // Ignora cancelamento
      }
    } else {
      handleCopyInvite();
    }
  };

  const handleUnlinkHelper = async () => {
    if (!firestore || !user?.uid) return;
    setUnlinking(true);
    try {
      await unlinkHelperAccount(firestore, user.uid, settings?.helperId);
      setActiveInvite(null);
      setShowUnlinkConfirm(false);
      toast({
        title: "Ajudante desvinculado",
        description: "O ajudante anterior foi desvinculado e perdeu o acesso imediatamente. Você pode gerar um novo convite quando desejar.",
      });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erro ao desvincular",
        description: "Não foi possível desvincular o ajudante no momento.",
      });
    } finally {
      setUnlinking(false);
    }
  };

  const transferUrl = typeof window !== 'undefined' && settings?.activeTransferId
    ? `${window.location.origin}/transfer?id=${settings.activeTransferId}`
    : '';

  const handleGenerateTransferLink = async () => {
    if (!firestore || !user?.uid) return;
    setTransferLoading(true);
    try {
      const transferId = await createTransferInvite(
        firestore,
        user,
        secretaryName || settings.secretaryName,
        accountsServantName || settings.accountsServantName
      );
      if (transferId) {
        updateSettings({ 
          activeTransferId: transferId,
          activeTransferCreatedAt: new Date().toISOString()
        });
        toast({
          title: "Link de transferência gerado!",
          description: "Envie o link para o irmão que assumirá a responsabilidade de Secretário.",
        });
      } else {
        toast({
          variant: "destructive",
          title: "Erro ao gerar link",
          description: "Não foi possível criar o convite de transferência.",
        });
      }
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Erro",
        description: e.message || "Falha ao gerar link de transferência.",
      });
    } finally {
      setTransferLoading(false);
    }
  };

  const handleCancelTransferLink = async () => {
    if (!firestore || !user?.uid || !settings?.activeTransferId) return;
    setTransferLoading(true);
    try {
      const ok = await cancelTransferInvite(firestore, user.uid, settings.activeTransferId);
      if (ok) {
        updateSettings({ 
          activeTransferId: "",
          activeTransferCreatedAt: ""
        });
        setShowCancelTransferConfirm(false);
        toast({
          title: "Transferência cancelada",
          description: "O link de transferência anterior foi desativado.",
        });
      }
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erro ao cancelar",
        description: "Não foi possível cancelar o link de transferência.",
      });
    } finally {
      setTransferLoading(false);
    }
  };

  const handleCopyTransferLink = () => {
    if (!transferUrl) return;
    navigator.clipboard.writeText(transferUrl);
    setCopiedTransfer(true);
    toast({
      title: "Link de transferência copiado!",
      description: "Envie para o irmão que assumirá a responsabilidade de Secretário.",
    });
    setTimeout(() => setCopiedTransfer(false), 3000);
  };

  const handleShareTransferLink = async () => {
    if (typeof navigator !== 'undefined' && (navigator as any).share) {
      try {
        await (navigator as any).share({
          title: 'Transferência de Responsabilidade - Controle de Donativos',
          text: `Convite para assumir a função de Secretário da Congregação no app Controle de Donativos:`,
          url: transferUrl,
        });
      } catch (e) {
        // Ignora cancelamento
      }
    } else {
      handleCopyTransferLink();
    }
  };

  const handleTransferToCurrentHelper = async () => {
    if (!firestore || !user?.uid || !settings.helperId) return;
    setTransferLoading(true);
    setTransferProgressMsg("Gerando link exclusivo para o ajudante...");
    setTransferProgressPct(50);
    try {
      const helperName = settings.helperName || accountsServantName || "Novo Secretário";
      const transferId = await createTransferInvite(
        firestore,
        user,
        secretaryName || settings.secretaryName,
        helperName,
        settings.helperId
      );

      if (transferId) {
        updateSettings({
          activeTransferId: transferId,
          activeTransferCreatedAt: new Date().toISOString(),
        });
        setTransferProgressPct(100);
        const url =
          typeof window !== 'undefined'
            ? `${window.location.origin}/transfer?id=${transferId}`
            : '';
        if (url && typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(url).catch(() => {});
        }
        setShowTransferHelperConfirm(false);
        toast({
          title: "Link exclusivo gerado e copiado!",
          description: `Envie o link ao ajudante (${helperName}) para que ele confirme e conclua a transferência com segurança.`,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Erro ao gerar transferência",
          description: "Não foi possível criar o link de transferência.",
        });
      }
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Erro inesperado",
        description: e.message || "Erro ao preparar a transferência.",
      });
    } finally {
      setTransferLoading(false);
      setTransferProgressMsg("");
      setTransferProgressPct(0);
    }
  };

  const handleToggleAttempt = (e: React.MouseEvent) => {
    // Se o menu estiver aberto, fechar ele não é sair da página, então permitimos
    if (isSidebarOpen) {
      return;
    }

    if (hasChanges) {
      e.preventDefault();
      e.stopPropagation();
      setShowExitConfirm(true);
    }
  };

  if (isDefiniteHelper) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 text-center">
        <div className="max-w-md w-full bg-white rounded-2xl p-8 border border-slate-200/80 shadow-sm space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <Users className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-headline font-bold text-slate-800">Acesso Restrito ao Secretário</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Como Servo de Contas (Ajudante), você tem acesso aos lançamentos e relatórios de donativos. As configurações da congregação são gerenciadas exclusivamente pelo Secretário titular.
          </p>
          <Button onClick={() => router.push("/")} className="w-full font-bold">
            Voltar ao Painel Geral
          </Button>
        </div>
      </div>
    );
  }

  if (userLoading || settingsLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary font-headline text-xl">carregando configurações...</div>
      </div>
    );
  }

  return (
    <div className="flex-1 pb-12 bg-background">
      <header className="fixed top-0 left-0 right-0 bg-white border-b z-[60] shadow-sm">
        <div className="px-4 h-16 flex items-center justify-start gap-4">
          <SidebarTrigger 
            onClick={handleToggleAttempt}
            className="text-primary hover:bg-primary/5"
          >
            <Menu className="h-6 w-6" />
          </SidebarTrigger>
          <div className="flex items-center gap-2">
            <div className="relative h-8 w-8 overflow-hidden rounded-lg">
              <Image 
                src="/Icon.png" 
                alt="Logo" 
                fill 
                sizes="32px"
                className="object-cover"
              />
            </div>
            <h1 className="text-xl sm:text-2xl font-headline font-bold text-primary tracking-tight">
              Configurações
            </h1>
          </div>
          <Button 
            onClick={handleSave} 
            className={`gap-2 font-bold transition-all ml-4 ${hasChanges ? 'bg-primary shadow-lg scale-105' : 'bg-muted text-muted-foreground'}`}
            disabled={!hasChanges}
          >
            <Save className="h-4 w-4" />
            Salvar Alterações
          </Button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-16">
        <div className="mt-8">
          {hasChanges && (
            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-3 text-amber-800 animate-in fade-in slide-in-from-top-2">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <p className="text-sm font-medium">Você tem alterações não salvas. Clique em "Salvar Alterações" antes de sair.</p>
            </div>
          )}

          <Card className={`mb-6 ${hasChanges ? "border-amber-200 shadow-md" : ""}`}>
            <CardHeader>
              <CardTitle className="font-headline text-2xl text-primary flex items-center gap-2">
                <User className="h-6 w-6" /> Responsáveis (Opcional)
              </CardTitle>
              <CardDescription>
                Informe os nomes dos responsáveis que aparecerão nos relatórios. Você pode deixar em branco se preferir.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="secretaryName">Nome do secretário (Opcional)</Label>
                <Input 
                  id="secretaryName" 
                  value={secretaryName} 
                  onChange={(e) => setSecretaryName(e.target.value)} 
                  placeholder="Nome completo (opcional)"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="accountsServantName">Nome do servo de contas (Opcional)</Label>
                <Input 
                  id="accountsServantName" 
                  value={accountsServantName} 
                  onChange={(e) => setAccountsServantName(e.target.value)} 
                  placeholder="Nome completo (opcional)"
                />
              </div>
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="font-headline text-2xl text-primary flex items-center gap-2">
                <Bell className="h-6 w-6" /> Lembretes em Dias de Reunião
              </CardTitle>
              <CardDescription>
                Configure alertas automáticos via notificação push para lembrá-lo no dia seguinte à reunião caso nenhum recibo/donativo tenha sido registrado.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div 
                className={`flex items-center space-x-3 p-4 rounded-xl border transition-all cursor-pointer ${receiptRemindersEnabled ? 'bg-primary/5 border-primary/30 ring-1 ring-primary/20' : 'hover:bg-muted/30'}`}
                onClick={() => setReceiptRemindersEnabled(!receiptRemindersEnabled)}
              >
                <Checkbox 
                  id="receiptRemindersEnabled" 
                  checked={receiptRemindersEnabled} 
                  onCheckedChange={(checked) => setReceiptRemindersEnabled(!!checked)}
                  className="h-5 w-5 pointer-events-none"
                />
                <div className="flex-1">
                  <Label htmlFor="receiptRemindersEnabled" className="cursor-pointer font-bold text-base block">
                    Ativar Lembretes de Dias de Reunião
                  </Label>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Notificar no dia seguinte à reunião caso nenhum recibo de donativo tenha sido marcado.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="reminderTime" className="text-sm font-semibold flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-primary" /> Horário da Notificação (No dia seguinte)
                  </Label>
                  <Input 
                    id="reminderTime" 
                    type="time" 
                    value={reminderTime} 
                    onChange={(e) => setReminderTime(e.target.value)} 
                    disabled={!receiptRemindersEnabled}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Horário em que o alerta será emitido no dia seguinte à reunião se nenhum recibo for lançado.
                  </p>
                </div>

                <div className="space-y-2 flex flex-col justify-end">
                  <Label className="text-sm font-semibold">Status de Permissão no Navegador</Label>
                  <div className="flex items-center gap-2 p-2.5 rounded-md bg-muted/40 border text-sm">
                    {permissionStatus === 'granted' ? (
                      <>
                        <CheckCircle className="h-4 w-4 text-emerald-600" />
                        <span className="font-medium text-emerald-800">Permissão Concedida</span>
                      </>
                    ) : permissionStatus === 'denied' ? (
                      <>
                        <XCircle className="h-4 w-4 text-destructive" />
                        <span className="font-medium text-destructive">Bloqueado no Navegador</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        <span className="font-medium text-amber-800">Pendente de Autorização</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap gap-3">
                <Button 
                  type="button" 
                  variant={receiptRemindersEnabled ? "outline" : "default"} 
                  onClick={handleToggleNotifications}
                  className={receiptRemindersEnabled ? "border-amber-500/50 hover:bg-amber-500/10 text-amber-800 font-medium" : "bg-primary text-primary-foreground hover:bg-primary/90 font-medium"}
                >
                  <Bell className="h-4 w-4 mr-2" />
                  {receiptRemindersEnabled ? "Desativar Notificações" : "Ativar Notificações"}
                </Button>

                <Button 
                  type="button" 
                  variant="secondary" 
                  onClick={handleTestNotification}
                  className="bg-primary/10 hover:bg-primary/20 text-primary font-semibold"
                >
                  <Send className="h-4 w-4 mr-2" /> Testar Notificação Push
                </Button>
              </div>

              {exactAlarmStatus !== 'unsupported' && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-md bg-muted/40 border text-xs">
                  <div className="flex items-center gap-2">
                    {exactAlarmStatus === 'granted' ? (
                      <>
                        <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span className="font-medium text-emerald-800">
                          Alarmes e lembretes ativados
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                        <span className="font-medium text-amber-800">
                          Alarmes e lembretes ainda não ativados — os lembretes podem atrasar
                        </span>
                      </>
                    )}
                  </div>
                  {exactAlarmStatus !== 'granted' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => checkAndPromptIfNeeded({ forcePrompt: true })}
                      className="h-7 text-xs font-semibold"
                    >
                      Ativar Alarmes e lembretes
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className={`mb-6 ${hasChanges ? "border-amber-200 shadow-md" : ""}`}>
            <CardHeader>
              <CardTitle className="font-headline text-2xl text-primary flex items-center gap-2">
                <Calendar className="h-6 w-6" /> Dias de Reunião (Mínimo de 2 dias)
              </CardTitle>
              <CardDescription>
                Selecione pelo menos 2 dias da semana em que sua congregação realiza reuniões. O sistema usará isso para auditar se há lançamentos nestes dias de forma precisa.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {DAYS_OF_WEEK.map((day) => (
                  <div 
                    key={day.id} 
                    className={`flex items-center space-x-3 p-4 rounded-xl border transition-all cursor-pointer ${selectedDays.includes(day.id) ? 'bg-primary/5 border-primary/30 ring-1 ring-primary/20' : 'hover:bg-muted/30'}`} 
                    onClick={() => toggleDay(day.id)}
                  >
                    <Checkbox 
                      id={`day-${day.id}`} 
                      checked={selectedDays.includes(day.id)} 
                      onCheckedChange={() => toggleDay(day.id)}
                      className="h-5 w-5 pointer-events-none"
                    />
                    <Label 
                      htmlFor={`day-${day.id}`} 
                      className="flex-1 cursor-pointer font-bold text-base"
                    >
                      {day.label}
                    </Label>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="font-headline text-2xl text-primary flex items-center gap-2">
                <Users className="h-6 w-6" /> Modo de Trabalho da Congregação
              </CardTitle>
              <CardDescription>
                Escolha como os recibos e relatórios são gerenciados. No modo solo, apenas você confere tudo diretamente. No modo equipe, seu ajudante lança as contagens e você confirma.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Seletor de Modo: Solo vs Equipe */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setWorkMode('solo')}
                  className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3.5 cursor-pointer ${
                    workMode === 'solo'
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/20 shadow-sm'
                      : 'border-border hover:bg-muted/40 opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className={`p-2.5 rounded-xl shrink-0 ${workMode === 'solo' ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}>
                    <User className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-base text-foreground">Modo Solo</span>
                      {workMode === 'solo' && (
                        <span className="inline-flex items-center text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                          Ativo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      Apenas o secretário adiciona e confere os recibos diretamente. Sem fluxo de aprovação de terceiros.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkMode('team')}
                  className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3.5 cursor-pointer ${
                    workMode === 'team'
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/20 shadow-sm'
                      : 'border-border hover:bg-muted/40 opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className={`p-2.5 rounded-xl shrink-0 ${workMode === 'team' ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}>
                    <Users className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-base text-foreground">Modo Equipe</span>
                      {workMode === 'team' && (
                        <span className="inline-flex items-center text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                          Ativo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      Secretário + Ajudante: o servo de contas lança as contagens das reuniões e você confere e confirma. O ajudante pode imprimir relatórios.
                    </p>
                  </div>
                </button>
              </div>

              {/* Seção de Nome da Congregação e Convite/Status do Ajudante quando Modo Equipe estiver selecionado */}
              {workMode === 'team' && (
                <div className="pt-2 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                  {/* Campo de Nome da Congregação */}
                  <div className="p-4 sm:p-5 rounded-2xl border border-primary/20 bg-primary/5 space-y-3 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
                        <Building className="h-5 w-5" />
                      </div>
                      <div>
                        <Label htmlFor="congregationName" className="font-bold text-base text-foreground cursor-pointer block">
                          Nome da Congregação
                        </Label>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Aparecerá com destaque no topo da tela inicial do aplicativo para você e seu ajudante.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <div className="relative flex items-center">
                        <span className="absolute left-3.5 text-xs font-bold text-primary select-none pointer-events-none">
                          Congregação
                        </span>
                        <Input
                          id="congregationName"
                          value={congregationName}
                          onChange={(e) => setCongregationName(e.target.value)}
                          placeholder="Ex: Central, Vila Mariana, Jardim América..."
                          className="pl-28 font-semibold h-11 bg-white border-primary/20 focus-visible:ring-primary/30"
                        />
                      </div>
                      {congregationName.trim() && (
                        <p className="text-[11px] text-primary font-semibold pl-1">
                          Aparecerá no topo da tela inicial como: <span className="bg-primary/10 px-2 py-0.5 rounded-md font-bold">Congregação {congregationName.replace(/^congrega[çc][ãa]o\s+/i, '').trim()}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {settings?.helperId ? (
                    /* Ajudante Conectado com Sucesso */
                    <div className="p-4 sm:p-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 text-emerald-950 space-y-4 shadow-xs">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl mt-0.5 shrink-0">
                            <CheckCircle2 className="h-5 w-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="font-bold text-base text-emerald-900">
                                Ajudante conectado com sucesso!
                              </h4>
                              <span className="inline-flex items-center text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                                Conectado
                              </span>
                            </div>
                            <p className="text-xs text-emerald-800 mt-1">
                              O servo de contas completou o cadastro e já está sincronizado com esta congregação.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="bg-white/80 p-3.5 rounded-xl border border-emerald-200/60 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-muted-foreground font-medium block">Nome do ajudante:</span>
                          <span className="font-bold text-foreground text-sm">
                            {settings.helperName || accountsServantName || "Servo de Contas"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground font-medium block">E-mail:</span>
                          <span className="font-bold text-foreground truncate block">
                            {settings.helperEmail || "E-mail cadastrado"}
                          </span>
                        </div>
                        {settings.helperConnectedAt && (
                          <div className="sm:col-span-2 text-[11px] text-muted-foreground pt-1 border-t border-emerald-100">
                            Vinculado em: {new Date(settings.helperConnectedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowUnlinkConfirm(true)}
                          className="text-xs h-9 text-rose-700 hover:text-rose-800 hover:bg-rose-100/50 gap-1.5 rounded-xl font-medium"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Desvincular ajudante
                        </Button>
                      </div>
                    </div>
                  ) : (
                    /* Ajudante ainda não conectado: Geração e gestão de convite seguro */
                    <div className="p-4 sm:p-5 rounded-2xl border border-amber-200 bg-amber-50/70 text-amber-950 space-y-4 shadow-xs">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-amber-100 text-amber-700 rounded-xl mt-0.5 shrink-0">
                          <UserPlus className="h-5 w-5" />
                        </div>
                        <div>
                          <h4 className="font-bold text-base text-amber-900">
                            Convite para o Servo de Contas (Ajudante)
                          </h4>
                          <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                            Gere um link de uso único com validade de 7 dias. Quando o irmão entrar pelo link, a conexão será confirmada automaticamente e o link deixará de valer.
                          </p>
                        </div>
                      </div>

                      {loadingInvite ? (
                        <div className="flex items-center gap-2 text-xs text-amber-800 py-2">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Verificando convite ativo...
                        </div>
                      ) : activeInvite && inviteUrl ? (
                        <>
                          <div className="space-y-2">
                            <Label className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                              Link de convite único (ativo)
                            </Label>
                            <div className="flex gap-2">
                              <Input
                                readOnly
                                value={inviteUrl}
                                className="bg-white text-xs font-mono h-11 rounded-xl border-amber-200 select-all"
                              />
                              <Button
                                type="button"
                                onClick={handleCopyInvite}
                                className="h-11 px-4 gap-1.5 rounded-xl font-bold bg-amber-700 text-white hover:bg-amber-800 shrink-0"
                              >
                                {copiedInvite ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                {copiedInvite ? "Copiado!" : "Copiar Link"}
                              </Button>
                            </div>
                            <div className="text-[11px] text-amber-900/90 space-y-0.5">
                              {inviteExpiresLabel && (
                                <p>Válido até: <strong>{inviteExpiresLabel}</strong> (uso único).</p>
                              )}
                              {activeInvite.invitedEmail && (
                                <p>Restrito ao e-mail verificado: <strong>{activeInvite.invitedEmail}</strong>.</p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-1.5 text-xs text-amber-800">
                              <Clock className="h-3.5 w-3.5 text-amber-600 animate-spin" />
                              <span>Aguardando aceite do ajudante...</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleShareInvite}
                                className="text-xs h-9 gap-1.5 rounded-xl bg-white border-amber-200 text-amber-900 hover:bg-amber-100/50 font-semibold"
                              >
                                <Share2 className="h-3.5 w-3.5" />
                                Compartilhar
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={handleRevokeInvite}
                                disabled={revokingInvite}
                                className="text-xs h-9 gap-1.5 rounded-xl text-rose-700 hover:text-rose-800 hover:bg-rose-100/50 font-medium"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {revokingInvite ? "Revogando..." : "Revogar convite"}
                              </Button>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="space-y-3 pt-1">
                          <div className="space-y-1.5">
                            <Label htmlFor="invitedEmailInput" className="text-xs font-semibold text-amber-900">
                              Restringir a um e-mail específico (opcional, recomendado)
                            </Label>
                            <Input
                              id="invitedEmailInput"
                              type="email"
                              value={invitedEmailInput}
                              onChange={(e) => setInvitedEmailInput(e.target.value)}
                              placeholder="email.do.ajudante@exemplo.com"
                              className="bg-white h-10 rounded-xl border-amber-200 text-sm"
                            />
                            <p className="text-[11px] text-amber-800/90">
                              Se informado, somente a conta com esse e-mail verificado (ex.: Google ou e-mail confirmado) poderá aceitar o convite.
                            </p>
                          </div>

                          <Button
                            type="button"
                            onClick={handleCreateInvite}
                            disabled={creatingInvite}
                            className="h-11 px-5 gap-2 rounded-xl font-bold bg-amber-700 text-white hover:bg-amber-800"
                          >
                            {creatingInvite ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Gerando link seguro...
                              </>
                            ) : (
                              <>
                                <UserPlus className="h-4 w-4" />
                                Gerar Link de Convite
                              </>
                            )}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Card de Transferência de Responsabilidade (Último) */}
          <Card className="mb-6 border-indigo-200/70 shadow-xs overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-indigo-50/60 via-background to-transparent pb-4">
              <CardTitle className="font-headline text-2xl text-indigo-950 flex items-center gap-2">
                <ArrowRightLeft className="h-6 w-6 text-indigo-600" /> Transferência de Responsabilidade
              </CardTitle>
              <CardDescription>
                Quando houver rodízio ou designação de um novo Secretário na congregação, transfira todo o histórico de contagens, recibos e configurações com total segurança.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 pt-2">
              {isHelper ? (
                <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 text-blue-950 text-xs flex items-start gap-3">
                  <ShieldCheck className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-semibold text-blue-900 text-sm">Conta vinculada como Ajudante</strong>
                    Apenas o Secretário titular da congregação pode transferir a responsabilidade para outro irmão.
                  </div>
                </div>
              ) : settings?.responsibilityTransferred ? (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/80 text-emerald-950 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    Responsabilidade Transferida com Sucesso
                  </div>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    Você transferiu a titularidade da congregação para <strong>{settings.transferredToName || "o novo Secretário"}</strong>. Todos os dados foram migrados com segurança.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Opção 1: Se já tiver ajudante conectado, oferecer transferência direta */}
                  {settings?.helperId && (
                    <div className="p-4 sm:p-5 rounded-2xl border border-indigo-200 bg-indigo-50/50 space-y-3">
                      <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
                        <div className="space-y-1">
                          <span className="inline-flex items-center text-[10px] font-extrabold uppercase tracking-wider text-indigo-800 bg-indigo-100 px-2 py-0.5 rounded-full mb-1">
                            Ajudante Conectado
                          </span>
                          <h4 className="font-bold text-base text-indigo-950">
                            Transferir função para {settings.helperName || accountsServantName || "o Servo de Contas"}
                          </h4>
                          <p className="text-xs text-indigo-900/80 leading-relaxed max-w-xl">
                            Se o irmão que já é seu ajudante vai assumir como o novo Secretário, você pode transferir todo o comando diretamente para a conta dele em um clique.
                          </p>
                        </div>
                        <Button
                          type="button"
                          onClick={() => setShowTransferHelperConfirm(true)}
                          disabled={transferLoading}
                          className="bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl h-10 px-4 font-bold text-xs gap-1.5 shrink-0 shadow-xs"
                        >
                          <ArrowRightLeft className="h-4 w-4" />
                          Transferir para {settings.helperName?.split(' ')[0] || "Ajudante"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Opção 2: Gerar link de transferência para outro irmão */}
                  <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl mt-0.5 shrink-0">
                        <UserPlus className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-base text-slate-900">
                          Transferir para outro irmão (via Link Seguro)
                        </h4>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Gere um link exclusivo e envie para o novo irmão designado. Quando ele abrir o link e aceitar, todos os registros e relatórios da congregação serão transferidos para o perfil dele.
                        </p>
                      </div>
                    </div>

                    {settings?.activeTransferId ? (
                      /* Convite ativo existente */
                      <div className="space-y-3 pt-1">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-indigo-950 uppercase tracking-wider text-[11px]">
                              Link de transferência ativo
                            </span>
                            <span className="text-amber-800 font-semibold flex items-center gap-1 text-[11px]">
                              <Clock className="h-3 w-3 animate-spin" /> Aguardando aceitação pelo novo secretário
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <Input
                              readOnly
                              value={transferUrl}
                              className="bg-white text-xs font-mono h-11 rounded-xl border-indigo-200 select-all"
                            />
                            <Button
                              type="button"
                              onClick={handleCopyTransferLink}
                              className="h-11 px-4 gap-1.5 rounded-xl font-bold bg-indigo-700 text-white hover:bg-indigo-800 shrink-0"
                            >
                              {copiedTransfer ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                              {copiedTransfer ? "Copiado!" : "Copiar Link"}
                            </Button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleShareTransferLink}
                            className="text-xs h-9 gap-1.5 rounded-xl bg-white border-slate-200 text-slate-800 hover:bg-slate-100 font-semibold"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            Compartilhar convite
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowCancelTransferConfirm(true)}
                            className="text-xs h-9 text-rose-700 hover:text-rose-800 hover:bg-rose-100/50 gap-1.5 rounded-xl font-medium"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Cancelar este link
                          </Button>
                        </div>
                      </div>
                    ) : (
                      /* Gerar novo link */
                      <div className="pt-1">
                        <Button
                          type="button"
                          onClick={handleGenerateTransferLink}
                          disabled={transferLoading}
                          className="bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl h-11 px-5 font-bold text-sm gap-2 shadow-xs"
                        >
                          {transferLoading ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Gerando link...
                            </>
                          ) : (
                            <>
                              <ArrowRightLeft className="h-4 w-4" />
                              Gerar Link de Transferência
                            </>
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Configuração de Saldo Inicial Base do donate.jw.org (Visível apenas para o Secretário) */}
          <JwDonateSettingsCard targetUserId={targetUserId} />

          <AppVersionLabel className="text-[11px] text-muted-foreground/70 text-center pt-2 pb-4" />
        </div>
      </main>

      <AlertDialog open={showExitConfirm} onOpenChange={setShowExitConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Alterações não salvas
            </AlertDialogTitle>
            <AlertDialogDescription>
              Você fez alterações nos dias de reunião que ainda não foram salvas. Se sair agora, essas mudanças serão perdidas. Deseja realmente sair?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Permanecer e Salvar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                if (typeof window !== 'undefined') {
                  (window as any).__SETTINGS_DIRTY__ = false;
                }
                setShowExitConfirm(false);
                router.push("/");
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Sair sem salvar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showUnlinkConfirm} onOpenChange={setShowUnlinkConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Desvincular Servo de Contas?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Deseja realmente remover o vínculo com este ajudante? Ele perderá o acesso a esta congregação e você poderá gerar e enviar um novo link de convite quando quiser.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={unlinking}>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleUnlinkHelper}
              disabled={unlinking}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {unlinking ? "Desvinculando..." : "Sim, desvincular"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Diálogo de Confirmação de Transferência para o Ajudante */}
      <AlertDialog open={showTransferHelperConfirm} onOpenChange={(open) => !transferLoading && setShowTransferHelperConfirm(open)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-indigo-950 font-bold">
              <ArrowRightLeft className="h-5 w-5 text-indigo-600" />
              Transferir Função de Secretário?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-left space-y-3 pt-2 text-xs leading-relaxed text-slate-700">
              <span className="block font-medium">
                Você está prestes a transferir a titularidade da congregação para <strong>{settings?.helperName || accountsServantName || "o Servo de Contas"}</strong>.
              </span>
              <span className="block text-slate-600">
                Para manter a segurança, será gerado um link exclusivo válido apenas para a conta deste ajudante. Ao abrir o link e confirmar, ele poderá escolher se deseja mantê-lo como ajudante e todos os registros serão migrados automaticamente para a conta dele.
              </span>

              {transferLoading && (
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2 mt-2">
                  <div className="flex items-center justify-between text-xs font-bold text-indigo-900">
                    <span>{transferProgressMsg}</span>
                    <span>{transferProgressPct}%</span>
                  </div>
                  <Progress value={transferProgressPct} className="h-2" />
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="pt-2">
            <AlertDialogCancel disabled={transferLoading}>Cancelar</AlertDialogCancel>
            <Button
              type="button"
              onClick={handleTransferToCurrentHelper}
              disabled={transferLoading}
              className="bg-indigo-700 hover:bg-indigo-800 text-white font-bold gap-2"
            >
              {transferLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Gerando link...
                </>
              ) : (
                <>
                  <ArrowRightLeft className="h-4 w-4" />
                  Gerar Link Exclusivo
                </>
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Diálogo de Confirmação para Cancelar Link de Transferência */}
      <AlertDialog open={showCancelTransferConfirm} onOpenChange={setShowCancelTransferConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Cancelar Convite de Transferência?
            </AlertDialogTitle>
            <AlertDialogDescription>
              O link de transferência gerado será invalidado imediatamente. O irmão convidado não poderá mais assumir a função por esse link.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={transferLoading}>Manter Link</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleCancelTransferLink}
              disabled={transferLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {transferLoading ? "Cancelando..." : "Sim, cancelar link"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ExactAlarmPromptDialog
        open={exactAlarmDialogOpen}
        onOpenChange={setExactAlarmDialogOpen}
        onContinue={handleContinueExactAlarm}
        onDismiss={handleDismissExactAlarm}
      />
    </div>
  );
}

function JwDonateSettingsCard({ targetUserId }: { targetUserId: string | undefined }) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const now = new Date();
  const { baseBalance, startMonth, updateBaseConfig, loading } = useJwDonate(now, targetUserId);

  const [baseInput, setBaseInput] = React.useState('');
  const [monthInput, setMonthInput] = React.useState('');

  React.useEffect(() => {
    if (!loading) {
      setBaseInput(baseBalance ? baseBalance.toString() : '');
      const currentMonthStr = format(now, 'yyyy-MM');
      setMonthInput(startMonth || currentMonthStr);
    }
  }, [baseBalance, startMonth, loading]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(baseInput) || 0;
    if (!monthInput) {
      toast({
        variant: "destructive",
        title: "Mês Obrigatório",
        description: "Selecione o mês inicial.",
      });
      return;
    }
    updateBaseConfig(parsed, monthInput);
    toast({
      title: "Saldo Inicial Base Atualizado",
      description: `O Saldo Inicial de R$ ${parsed.toFixed(2)} foi configurado a partir de ${monthInput}.`,
    });
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
  };

  return (
    <Card className="mb-6 border-primary/20 bg-linear-to-br from-primary/5 via-background to-primary/5 shadow-xs">
      <CardHeader>
        <CardTitle className="font-headline text-2xl text-primary flex items-center gap-2">
          <Globe className="h-6 w-6" /> Configuração do Saldo Inicial Base (donate.jw.org)
        </CardTitle>
        <CardDescription>
          Gerencie o saldo inicial e o mês de início para o cálculo automático do donate.jw.org.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="settings-base-balance" className="text-sm font-semibold">
                Saldo Inicial Base (R$)
              </Label>
              <Input
                id="settings-base-balance"
                type="number"
                step="0.01"
                placeholder="0,00"
                value={baseInput}
                onChange={(e) => setBaseInput(e.target.value)}
                className="h-11 font-semibold"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-start-month" className="text-sm font-semibold">
                A partir de qual mês é aplicado?
              </Label>
              <Input
                id="settings-start-month"
                type="month"
                value={monthInput}
                onChange={(e) => setMonthInput(e.target.value)}
                className="h-11 font-semibold"
                required
              />
            </div>
          </div>

          <div className="p-3 bg-blue-50 border border-blue-200/80 rounded-xl text-xs text-blue-900 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-blue-600 shrink-0" />
              Regra de Cálculo:
            </p>
            <p className="pl-5 text-[11px] leading-relaxed">
              O saldo anterior nos meses anteriores ao mês selecionado será zero. A partir do mês escolhido, o valor base inicia a contagem e acumula com as entradas e retiradas mensais.
            </p>
          </div>

          <div className="pt-2 flex justify-end">
            <Button type="submit" className="bg-primary hover:bg-primary/90 font-bold gap-2">
              <PlayCircle className="h-4 w-4" /> Salvar Saldo Inicial Base
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function format(date: Date, fmt: string) {
  const y = date.getFullYear();
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  if (fmt === 'yyyy-MM') return `${y}-${m}`;
  return date.toISOString();
}