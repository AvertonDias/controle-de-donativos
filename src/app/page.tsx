
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore } from "@/firebase";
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
import { generateAndOpenMonthlyReport, generateAndShareMonthlyReport, generateAndDownloadMonthlyReport } from "@/lib/report-generator";
import { TermsModal } from "@/components/terms-modal";
import { checkAndTriggerReceiptReminders, requestNotificationPermission, getNotificationPermissionStatus } from "@/lib/notification-service";
import { DashboardTour, QuickTourButton } from "@/components/dashboard-tour";
import { useTeamMembership, linkHelperAccount, getPendingInvite, getStoredLinkedSecretary, clearPendingInvite } from "@/lib/team-store";
import { getStoredRole } from "@/lib/role-store";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, Clock } from "lucide-react";

export default function Home() {
  const router = useRouter();
  const { toast } = useToast();
  const { user, loading: userLoading } = useUser();
  const firestore = useFirestore();
  const { isHelper, effectiveUserId, loading: teamLoading } = useTeamMembership(user?.uid);
  const storedSecImmediate = user?.uid ? getStoredLinkedSecretary(user.uid) : null;
  const pendingInvImmediate = getPendingInvite();
  const targetUserId = (effectiveUserId && effectiveUserId !== user?.uid) 
    ? effectiveUserId 
    : (storedSecImmediate && storedSecImmediate !== user?.uid 
        ? storedSecImmediate 
        : (pendingInvImmediate && pendingInvImmediate !== user?.uid ? pendingInvImmediate : user?.uid));

  const { settings, loading: settingsLoading } = useUserSettings(targetUserId);

  // Detecta se o usuário entrou pelo link de convite ou tem convite pendente
  React.useEffect(() => {
    if (!user || !firestore) return;

    let inviteToConnect: string | null = null;
    let fromUrl = false;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlInvite = params.get('invite');
      if (urlInvite) {
        inviteToConnect = urlInvite;
        fromUrl = true;
      }
    }
    if (!inviteToConnect) {
      inviteToConnect = getPendingInvite();
    }

    if (inviteToConnect && inviteToConnect !== user.uid) {
      linkHelperAccount(firestore, inviteToConnect, {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
      }).then((success) => {
        if (success) {
          toast({
            title: "Vinculado à congregação!",
            description: "Você foi conectado com sucesso como Servo de Contas (Ajudante).",
          });
        }
      });
      clearPendingInvite();
      if (fromUrl && typeof window !== 'undefined' && window.history.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, [user, firestore, toast]);

  const storedRole = user?.uid ? getStoredRole(user.uid) : 'secretary';
  const isAnyHelper = isHelper || 
    storedRole === 'accounts_servant' || 
    Boolean(storedSecImmediate && storedSecImmediate !== user?.uid) || 
    Boolean(pendingInvImmediate && pendingInvImmediate !== user?.uid);

  const isTeamMode = settings.workMode === 'team' || isAnyHelper;
  const role = isAnyHelper ? 'accounts_servant' : 'secretary';
  const isSecretary = role === 'secretary';

  const [selectedMonth, setSelectedMonth] = React.useState<Date>(() => new Date());
  const [mounted, setMounted] = React.useState(false);
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [isSharing, setIsSharing] = React.useState(false);
  const [isTourOpen, setIsTourOpen] = React.useState(false);
  
  React.useEffect(() => {
    setMounted(true);
    // Solicita permissão de notificações imediatamente ao carregar o app
    requestNotificationPermission();
  }, []);

  const { entries, addEntry, updateEntry, deleteEntry, confirmEntry, isLoaded } = useLedger(selectedMonth, targetUserId);

  const handleAddEntry = (entry: any) => {
    addEntry(entry);
    if (isAnyHelper) {
      toast({
        title: "Lançamento Enviado!",
        description: "A contagem da reunião foi salva e enviada para conferência do Secretário.",
      });
    } else {
      toast({
        title: "Lançamento Registrado!",
        description: "O donativo foi registrado com sucesso no livro-caixa.",
      });
    }
  };

  const pendingEntries = React.useMemo(() => {
    return entries.filter(e => e.status === 'pending');
  }, [entries]);

  const handleConfirmEntry = (id: string, date: string) => {
    confirmEntry(id, date, settings?.secretaryName || 'Secretário');
    toast({
      title: "Recibo Confirmado!",
      description: "A contagem foi conferida e aprovada oficialmente no livro caixa.",
    });
  };

  React.useEffect(() => {
    if (!userLoading && !user) {
      router.push("/login");
    } else if (!userLoading && user && !settingsLoading && !teamLoading && settings) {
      const storedSec = getStoredLinkedSecretary(user.uid);
      const pendingInv = getPendingInvite();
      const isAnyHelper = isHelper || Boolean(storedSec && storedSec !== user.uid) || Boolean(pendingInv && pendingInv !== user.uid);

      // Se não for ajudante de outra congregação, exige os 2 dias de reunião configurados
      if (!isAnyHelper && (!settings.meetingDays || settings.meetingDays.length < 2)) {
        router.push("/register/complete");
      }
    }
  }, [user, userLoading, settings, settingsLoading, teamLoading, isHelper, router]);

  React.useEffect(() => {
    if (isLoaded && settings) {
      checkAndTriggerReceiptReminders(
        entries,
        settings.receiptRemindersEnabled ?? true,
        settings.reminderTime || "11:00",
        settings.meetingDays || [4, 6]
      );
    }
  }, [entries, isLoaded, settings]);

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

  const handleDownloadReport = () => {
    if (!user || entries.length === 0 || !settings) return;
    setIsGenerating(true);
    try {
      generateAndDownloadMonthlyReport(
        entries, 
        selectedMonth, 
        settings
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleOpenReport = () => {
    if (!user || entries.length === 0 || !settings) return;
    setIsSharing(true);
    try {
      generateAndOpenMonthlyReport(
        entries, 
        selectedMonth, 
        settings
      );
    } finally {
      setIsSharing(false);
    }
  };

  if (!mounted || userLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary font-headline text-xl">carregando</div>
      </div>
    );
  }

  if (!isLoaded) return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="animate-pulse text-primary font-headline text-xl">conectando ao seu banco de dados</div>
    </div>
  );

  return (
    <div className="min-h-screen pb-24 bg-background">
      <header className="fixed top-0 left-0 right-0 bg-white border-b z-[60] shadow-sm">
        <div className="px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <SidebarTrigger className="text-primary hover:bg-primary/5">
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
                Controle de Donativos
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <QuickTourButton onClick={() => setIsTourOpen(true)} />
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-16 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
          {isTeamMode && isSecretary && pendingEntries.length > 0 && (
            <div className="mb-6 p-4 bg-amber-50/90 border border-amber-200/90 rounded-2xl flex items-center justify-between gap-3 text-amber-900 shadow-xs animate-in fade-in">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-100 rounded-xl text-amber-700">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-semibold">
                    {pendingEntries.length === 1 
                      ? "Há 1 lançamento da reunião enviado pelo Servo de Contas aguardando sua conferência."
                      : `Há ${pendingEntries.length} lançamentos da reunião enviados pelo Servo de Contas aguardando sua conferência.`}
                  </p>
                  <p className="text-[11px] text-amber-700">
                    Confira os valores na tabela abaixo e clique em "Confirmar" para oficializar no livro caixa.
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
                meetingDays={settings.meetingDays}
                onAddJustification={addEntry} 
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
      />
      
      <TermsModal userId={user.uid} />

      <DashboardTour open={isTourOpen} onOpenChange={setIsTourOpen} />
      
      <footer className="mt-12 py-8 border-t text-center text-muted-foreground text-xs px-4">
        <p suppressHydrationWarning>© {new Date().getFullYear()} Controle de Donativos • Transparência e propósito na gestão financeira.</p>
      </footer>
    </div>
  );
}
