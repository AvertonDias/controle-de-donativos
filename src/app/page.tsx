
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore, useFirebaseApp } from "@/firebase";
import { useLedger } from "@/lib/ledger-store";
import { useUserSettings } from "@/lib/settings-store";
import { SummaryCards } from "@/components/ledger/summary-cards";
import { LedgerTable } from "@/components/ledger/ledger-table";
import { AddEntryModal } from "@/components/ledger/add-entry-modal";
import { MonthSelector } from "@/components/ledger/month-selector";
import { MonthlyAudit } from "@/components/ledger/monthly-audit";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Menu, FileDown, Eye } from "lucide-react";
import Image from "next/image";
import { 
  generateAndOpenMonthlyReport, 
  generateAndShareMonthlyReport, 
  generateAndDownloadMonthlyReport,
  generateAndOpenJwDonateReport,
  generateAndDownloadJwDonateReport
} from "@/lib/report-generator";
import { useJwDonate } from "@/lib/jw-donate-store";
import { JwDonateCard } from "@/components/ledger/jw-donate-card";
import { TermsModal } from "@/components/terms-modal";
import { checkAndTriggerRecentReceiptReminders, getNotificationPermissionStatusAsync } from "@/lib/notification-service";
import { registerDevicePushToken } from "@/lib/fcm-client";
import { NotificationPermissionBanner } from "@/components/notification-permission-banner";
import { DashboardTour, QuickTourButton } from "@/components/dashboard-tour";
import { useTeamMembership, acceptHelperInvite, getPendingInviteToken, getStoredLinkedSecretary, clearPendingInviteToken, isValidInviteToken } from "@/lib/team-store";
import { getStoredRole } from "@/lib/role-store";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, Clock, Building, AlertTriangle } from "lucide-react";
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
import { 
  sendTeamEntryCreatedNotification, 
  sendTeamEntryConfirmedNotification, 
  useTeamNotificationListener 
} from "@/lib/team-notification-service";

export default function Home() {
  const router = useRouter();
  const { toast } = useToast();
  const { user, loading: userLoading } = useUser();
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const { isHelper, effectiveUserId, effectiveRole, congregationName: membershipCongregation, loading: teamLoading } = useTeamMembership(user?.uid);
  const storedSecImmediate = user?.uid ? getStoredLinkedSecretary(user.uid) : null;
  const targetUserId = (effectiveUserId && effectiveUserId !== user?.uid)
    ? effectiveUserId
    : (storedSecImmediate && storedSecImmediate !== user?.uid
        ? storedSecImmediate
        : user?.uid);

  const { settings, loading: settingsLoading } = useUserSettings(targetUserId);
  const attemptedInviteRef = React.useRef<string | null>(null);

  // Detecta se o usuário entrou pelo link de convite ou tem token de convite pendente
  React.useEffect(() => {
    if (!user || !firestore) return;

    let inviteToConnect: string | null = null;
    let fromUrl = false;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlInvite = params.get('invite');
      if (urlInvite) {
        inviteToConnect = urlInvite.trim();
        fromUrl = true;
      }
    }
    if (!inviteToConnect) {
      inviteToConnect = getPendingInviteToken();
    }

    if (!inviteToConnect) return;

    if (fromUrl && typeof window !== 'undefined' && window.history.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    const attemptKey = `${user.uid}:${inviteToConnect}`;
    if (attemptedInviteRef.current === attemptKey) return;
    attemptedInviteRef.current = attemptKey;

    if (!isValidInviteToken(inviteToConnect)) {
      clearPendingInviteToken();
      toast({
        variant: "destructive",
        title: "Convite antigo ou inválido",
        description: "Solicite um novo link de convite seguro ao Secretário.",
      });
      return;
    }

    acceptHelperInvite(firestore, inviteToConnect, {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      emailVerified: user.emailVerified,
    }).then((res) => {
      if (res.ok) {
        toast({
          title: "Vinculado à congregação!",
          description: "Você foi conectado com sucesso como Servo de Contas (Ajudante).",
        });
      } else if (res.reason) {
        toast({
          variant: "destructive",
          title: "Não foi possível aceitar o convite",
          description: res.reason,
        });
      }
    });
  }, [user, firestore, toast]);

  const role = effectiveRole as ('secretary' | 'accounts_servant'); // 'accounts_servant' ou 'secretary'
  const isSecretary = role === 'secretary';
  const isAnyHelper = isHelper || role === 'accounts_servant' || Boolean(storedSecImmediate && storedSecImmediate !== user?.uid);

  const isTeamMode = settings.workMode === 'team' || isAnyHelper;

  const [selectedMonth, setSelectedMonth] = React.useState<Date>(() => new Date());
  const [mounted, setMounted] = React.useState(false);
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [isSharing, setIsSharing] = React.useState(false);
  const [isTourOpen, setIsTourOpen] = React.useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
  const [modalInitialDate, setModalInitialDate] = React.useState<string | undefined>(undefined);
  const [modalFixedDate, setModalFixedDate] = React.useState(false);
  const [reportPendingModalOpen, setReportPendingModalOpen] = React.useState(false);
  const [pendingReportAction, setPendingReportAction] = React.useState<'open' | 'download' | 'jw_open' | 'jw_download' | null>(null);
  
  const safeMeetingDays = React.useMemo(
    () => (Array.isArray(settings?.meetingDays) ? settings.meetingDays : []),
    [settings?.meetingDays]
  );

  // Cache do nome da congregação no navegador para exibir instantaneamente ao servo e secretário
  const [cachedCongregation, setCachedCongregation] = React.useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem('app_congregation_name') || '';
      } catch {
        return '';
      }
    }
    return '';
  });

  React.useEffect(() => {
    if (settings?.congregationName) {
      setCachedCongregation(settings.congregationName);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('app_congregation_name', settings.congregationName);
        } catch {
          // Ignora indisponibilidade de armazenamento local
        }
      }
    }
  }, [settings?.congregationName]);

  const rawCongregation = settings?.congregationName?.trim() || membershipCongregation?.trim() || cachedCongregation.trim();
  const congregationNameDisplay = rawCongregation
    ? (rawCongregation.toLowerCase().startsWith('congregação')
        ? rawCongregation
        : `Congregação ${rawCongregation}`)
    : (isTeamMode ? 'Congregação' : '');

  React.useEffect(() => {
    setMounted(true);
    // Não solicita permissão automaticamente sem gesto do usuário (exibido via banner/Configurações).
    // Apenas sincroniza o token FCM silenciosamente se a permissão já estiver concedida.
    if (!user?.uid || !firestore) return;
    getNotificationPermissionStatusAsync()
      .then((perm) => {
        if (perm === 'granted') {
          return registerDevicePushToken(firebaseApp, firestore, user.uid);
        }
      })
      .catch(() => {
        // Ignora falha de leitura/registro de push para não quebrar a tela inicial
      });
  }, [user?.uid, firebaseApp, firestore]);

  const { entries, addEntry, updateEntry, deleteEntry, confirmEntry, isLoaded, loadedForKey } = useLedger(selectedMonth, targetUserId);
  const { jwData, updateJwDonate } = useJwDonate(selectedMonth, targetUserId);

  // Escuta notificações enviadas pela outra parte da equipe em tempo real
  useTeamNotificationListener(
    firestore,
    targetUserId || user?.uid || '',
    role,
    isTeamMode,
    (title, message) => {
      toast({
        title,
        description: message,
      });
    }
  );

  const handleAddEntry = (entry: any) => {
    addEntry(entry);
    if (isTeamMode) {
      const senderName = isAnyHelper
        ? (settings?.helperName || settings?.accountsServantName || 'Servo de Contas')
        : (settings?.secretaryName || 'Secretário');

      // Notifica o outro membro da congregação
      sendTeamEntryCreatedNotification(
        firestore,
        targetUserId || user?.uid || '',
        role,
        senderName,
        entry
      );

      if (isAnyHelper) {
        toast({
          title: "Lançamento Enviado!",
          description: "A contagem da reunião foi salva e enviada para conferência do Secretário.",
        });
      } else {
        toast({
          title: "Lançamento Enviado!",
          description: "O recibo foi salvo e enviado para o Servo de Contas conferir e confirmar o valor.",
        });
      }
    } else {
      toast({
        title: "Lançamento Registrado!",
        description: "O donativo foi registrado com sucesso no livro-caixa.",
      });
    }
  };

  const pendingFromServant = React.useMemo(() => {
    return entries.filter(e => e.status === 'pending' && e.createdByRole === 'accounts_servant');
  }, [entries]);

  const pendingFromSecretary = React.useMemo(() => {
    return entries.filter(e => e.status === 'pending' && (!e.createdByRole || e.createdByRole === 'secretary'));
  }, [entries]);

  const handleConfirmEntry = (id: string, date: string) => {
    const confirmerName = isAnyHelper 
      ? (settings?.helperName || settings?.accountsServantName || 'Servo de Contas')
      : (settings?.secretaryName || 'Secretário');
    confirmEntry(id, date, confirmerName);

    if (isTeamMode) {
      sendTeamEntryConfirmedNotification(
        firestore,
        targetUserId || user?.uid || '',
        role,
        confirmerName,
        { id, date }
      );
    }

    toast({
      title: "Recibo Confirmado!",
      description: isAnyHelper 
        ? "Você conferiu e confirmou o valor do recibo lançado pelo Secretário."
        : "A contagem foi conferida e aprovada no livro caixa.",
    });
  };

  const needsOnboarding = React.useMemo(() => {
    if (!user || teamLoading || settingsLoading) return false;
    const storedSec = getStoredLinkedSecretary(user.uid);
    const isAnyHelperCheck = isHelper || Boolean(storedSec && storedSec !== user.uid);
    return !isAnyHelperCheck && safeMeetingDays.length < 2;
  }, [user, teamLoading, settingsLoading, isHelper, safeMeetingDays]);

  React.useEffect(() => {
    if (!userLoading && !user) {
      router.push("/login");
    } else if (!userLoading && needsOnboarding) {
      router.push("/register/complete");
    }
  }, [user, userLoading, needsOnboarding, router]);

  React.useEffect(() => {
    const expectedKey = targetUserId
      ? `${targetUserId}:${selectedMonth.getFullYear()}:${String(selectedMonth.getMonth() + 1).padStart(2, '0')}`
      : '';

    if (
      userLoading ||
      !user ||
      teamLoading ||
      settingsLoading ||
      !isLoaded ||
      !expectedKey ||
      loadedForKey !== expectedKey ||
      !settings ||
      !firestore ||
      !targetUserId
    ) {
      return;
    }

    if (safeMeetingDays.length === 0) return;

    let isCancelled = false;
    let cleanupFn: (() => void) | undefined;

    checkAndTriggerRecentReceiptReminders(
      firestore,
      targetUserId,
      entries,
      selectedMonth,
      settings.receiptRemindersEnabled ?? true,
      settings.reminderTime || "11:00",
      safeMeetingDays,
      {
        subscriberUid: user.uid,
        acceptedTermsAt: settings.acceptedTermsAt,
      }
    )
      .then((cleanup) => {
        if (isCancelled) {
          cleanup();
        } else {
          cleanupFn = cleanup;
        }
      })
      .catch((err) => {
        console.warn("Aviso ao verificar lembretes de recibos:", err);
      });

    return () => {
      isCancelled = true;
      if (cleanupFn) cleanupFn();
    };
  }, [
    entries,
    isLoaded,
    loadedForKey,
    userLoading,
    user,
    teamLoading,
    settingsLoading,
    settings,
    safeMeetingDays,
    firestore,
    targetUserId,
    selectedMonth,
  ]);

  const filteredTotals = React.useMemo(() => {
    return entries.reduce(
      (acc, entry) => ({
        worldwideWork: acc.worldwideWork + (entry.worldwideWork || 0),
        congregation: acc.congregation + (entry.congregation || 0),
        total: acc.total + (entry.dailySum || 0),
      }),
      { worldwideWork: 0, congregation: 0, total: 0 }
    );
  }, [entries]);

  const pendingReceiptsCount = React.useMemo(() => {
    return entries.filter(e => e.status === 'pending').length;
  }, [entries]);

  const executeDownloadReport = (isDraft: boolean = false) => {
    if (!user || entries.length === 0 || !settings) return;
    setIsGenerating(true);
    try {
      generateAndDownloadMonthlyReport(
        entries, 
        selectedMonth, 
        settings,
        isDraft
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const executeOpenReport = (isDraft: boolean = false) => {
    if (!user || entries.length === 0 || !settings) return;
    setIsSharing(true);
    try {
      generateAndOpenMonthlyReport(
        entries, 
        selectedMonth, 
        settings,
        isDraft
      );
    } finally {
      setIsSharing(false);
    }
  };

  const handleDownloadReport = () => {
    if (!user || entries.length === 0 || !settings) return;
    if (pendingReceiptsCount > 0) {
      setPendingReportAction('download');
      setReportPendingModalOpen(true);
      return;
    }
    executeDownloadReport(false);
  };

  const handleOpenReport = () => {
    if (!user || entries.length === 0 || !settings) return;
    if (pendingReceiptsCount > 0) {
      setPendingReportAction('open');
      setReportPendingModalOpen(true);
      return;
    }
    executeOpenReport(false);
  };

  const executeOpenJwDonateReport = (isDraft: boolean = false) => {
    if (!user || !settings) return;
    generateAndOpenJwDonateReport(jwData, selectedMonth, settings, isDraft);
  };

  const executeDownloadJwDonateReport = (isDraft: boolean = false) => {
    if (!user || !settings) return;
    generateAndDownloadJwDonateReport(jwData, selectedMonth, settings, isDraft);
  };

  const handleOpenJwDonateReport = () => {
    if (!user || !settings) return;
    if (pendingReceiptsCount > 0) {
      setPendingReportAction('jw_open');
      setReportPendingModalOpen(true);
      return;
    }
    executeOpenJwDonateReport(false);
  };

  const handleDownloadJwDonateReport = () => {
    if (!user || !settings) return;
    if (pendingReceiptsCount > 0) {
      setPendingReportAction('jw_download');
      setReportPendingModalOpen(true);
      return;
    }
    executeDownloadJwDonateReport(false);
  };

  if (!mounted || userLoading || !user || teamLoading || settingsLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary font-headline text-xl">carregando</div>
      </div>
    );
  }

  if (needsOnboarding) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary font-headline text-xl">preparando sua conta</div>
      </div>
    );
  }

  if (!isLoaded) return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="animate-pulse text-primary font-headline text-xl">conectando ao seu banco de dados</div>
    </div>
  );

  return (
    <div className="flex-1 pb-16 bg-background">
      <header className="fixed top-0 left-0 right-0 bg-white border-b z-[60] shadow-sm">
        <div className="px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <SidebarTrigger className="text-primary hover:bg-primary/5 shrink-0">
              <Menu className="h-6 w-6" />
            </SidebarTrigger>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative h-9 w-9 overflow-hidden rounded-xl shrink-0 shadow-xs">
                <Image 
                  src="/Icon.png" 
                  alt="Logo" 
                  fill 
                  sizes="36px"
                  className="object-cover"
                />
              </div>
              <div className="flex flex-col justify-center min-w-0">
                <h1 className="text-base sm:text-xl font-headline font-bold text-primary tracking-tight leading-none truncate">
                  Controle de Donativos
                </h1>
                {congregationNameDisplay && (
                  <span className="text-xs sm:text-sm font-bold text-primary/85 flex items-center gap-1.5 mt-0.5 truncate">
                    <Building className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">{congregationNameDisplay}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isTeamMode && (
              <span className="hidden sm:inline-flex items-center text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                {isAnyHelper ? 'Servo de Contas' : 'Secretário'}
              </span>
            )}
            <QuickTourButton onClick={() => setIsTourOpen(true)} />
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-16 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <MonthSelector currentDate={selectedMonth} onChange={setSelectedMonth} />
          
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <Button 
              variant="outline" 
              onClick={handleDownloadReport}
              disabled={entries.length === 0 || isGenerating || isSharing}
              className="rounded-xl border-primary/20 text-primary hover:bg-primary/5 transition-all gap-2 h-11 font-bold shadow-sm flex-1 sm:flex-none"
            >
              {isGenerating ? (
                <div className="h-4 w-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              Baixar relatório
            </Button>

            <Button 
              onClick={handleOpenReport}
              disabled={entries.length === 0 || isGenerating || isSharing}
              className="rounded-xl bg-primary text-white hover:bg-primary/90 transition-all gap-2 h-11 font-bold shadow-sm flex-1 sm:flex-none"
            >
              {isSharing ? (
                <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
              Abrir relatório
            </Button>
          </div>
        </div>

        <NotificationPermissionBanner />

        <section id="summary-cards-container" className="transition-all rounded-2xl">
          <SummaryCards totals={filteredTotals} />
        </section>

        <section className="mb-12">
          <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
            <div>
              <h2 className="text-2xl font-headline font-bold text-accent">Seus Lançamentos</h2>
              <p className="text-muted-foreground text-sm">Conferência dos recibos da sua congregação</p>
            </div>
          </div>
          
          {/* Banner de pendências do Servo de Contas para o Secretário (Apenas no Modo Equipe) */}
          {isTeamMode && isSecretary && pendingFromServant.length > 0 && (
            <div className="mb-6 p-4 bg-amber-50/90 border border-amber-200/90 rounded-2xl flex items-center justify-between gap-3 text-amber-900 shadow-xs animate-in fade-in">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-100 rounded-xl text-amber-700">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-semibold">
                    {pendingFromServant.length === 1 
                      ? "Há 1 lançamento da reunião enviado pelo Servo de Contas aguardando sua conferência."
                      : `Há ${pendingFromServant.length} lançamentos da reunião enviados pelo Servo de Contas aguardando sua conferência.`}
                  </p>
                  <p className="text-[11px] text-amber-700">
                    Confira os valores na tabela abaixo e clique em &quot;Confirmar&quot; para registrar no livro caixa.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Banner de recibos do Secretário para o Servo de Contas conferir (Apenas no Modo Equipe) */}
          {isTeamMode && isAnyHelper && pendingFromSecretary.length > 0 && (
            <div className="mb-6 p-4 bg-blue-50/90 border border-blue-200/90 rounded-2xl flex items-center justify-between gap-3 text-blue-900 shadow-xs animate-in fade-in">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-xl text-blue-700">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-semibold">
                    {pendingFromSecretary.length === 1 
                      ? "Há 1 recibo enviado pelo Secretário aguardando sua confirmação de valor."
                      : `Há ${pendingFromSecretary.length} recibos enviados pelo Secretário aguardando sua confirmação de valor.`}
                  </p>
                  <p className="text-[11px] text-blue-700">
                    Confira se o valor está certo e clique em "Confirmar Valor" na tabela.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-12">
            <LedgerTable 
              entries={entries} 
              onDelete={deleteEntry} 
              onUpdate={updateEntry}
              onConfirm={handleConfirmEntry}
              role={role}
              isTeamMode={isTeamMode}
            />

            <div className="pt-8 border-t border-dashed">
              <div className="mb-6">
                <h2 className="text-xl font-headline font-bold text-accent">Conferência de Período</h2>
                <p className="text-muted-foreground text-sm">Verificação automática de registros baseada nas suas configurações</p>
              </div>
              <MonthlyAudit 
                entries={entries} 
                selectedMonth={selectedMonth} 
                meetingDays={safeMeetingDays}
                onOpenAddEntry={(dateStr) => {
                  setModalInitialDate(dateStr);
                  setModalFixedDate(true);
                  setIsAddModalOpen(true);
                }} 
              />
            </div>
          </div>
        </section>
      </main>

      <AddEntryModal 
        onAdd={handleAddEntry} 
        role={role}
        isTeamMode={isTeamMode}
        creatorName={isSecretary ? (settings.secretaryName || "Secretário") : (settings.accountsServantName || "Servo de Contas")}
        {...(modalFixedDate ? {
          open: isAddModalOpen,
          onOpenChange: (open) => {
            setIsAddModalOpen(open);
            if (!open) {
              setModalInitialDate(undefined);
              setModalFixedDate(false);
            }
          }
        } : {})}
        initialDate={modalInitialDate}
        fixedDate={modalFixedDate}
      />
      
      <TermsModal userId={user.uid} />

      <DashboardTour open={isTourOpen} onOpenChange={setIsTourOpen} />

      {/* Confirmação quando há recibos pendentes ao gerar relatório */}
      <AlertDialog open={reportPendingModalOpen} onOpenChange={setReportPendingModalOpen}>
        <AlertDialogContent className="sm:max-w-[460px]">
          <AlertDialogHeader>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600 mb-2">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <AlertDialogTitle className="text-center font-headline text-xl text-foreground">
              Ainda existem recibos pendentes de confirmação
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="text-center text-sm text-muted-foreground space-y-3 pt-2">
                <p>
                  Ainda existem <strong className="text-amber-700 font-semibold">{pendingReceiptsCount} {pendingReceiptsCount === 1 ? 'recibo pendente' : 'recibos pendentes'}</strong> de confirmação neste período (aguardando conferência do Secretário ou do Servo de Contas).
                </p>
                <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl text-left text-xs text-amber-900 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    Aviso de Folha Provisória:
                  </p>
                  <p>
                    A folha do relatório aparecerá como <strong>Rascunho</strong> e conterá uma marca d'água de rascunho.
                  </p>
                </div>
                <p className="pt-1 font-medium text-foreground">
                  {pendingReportAction === 'download' || pendingReportAction === 'jw_download'
                    ? "Deseja baixar o relatório assim mesmo?" 
                    : "Deseja abrir o relatório assim mesmo?"}
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:flex-row gap-2 mt-4">
            <AlertDialogCancel className="w-full sm:w-auto font-medium">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const action = pendingReportAction;
                setReportPendingModalOpen(false);
                if (action === 'download') {
                  executeDownloadReport(true);
                } else if (action === 'open') {
                  executeOpenReport(true);
                } else if (action === 'jw_download') {
                  executeDownloadJwDonateReport(true);
                } else if (action === 'jw_open') {
                  executeOpenJwDonateReport(true);
                }
              }}
              className="w-full sm:w-auto bg-amber-600 hover:bg-amber-700 text-white font-semibold"
            >
              {pendingReportAction === 'download' || pendingReportAction === 'jw_download' ? 'Sim, baixar como Rascunho' : 'Sim, abrir como Rascunho'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
