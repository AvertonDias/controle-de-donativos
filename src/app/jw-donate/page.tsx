"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore } from "@/firebase";
import { useTeamMembership, getStoredLinkedSecretary, getPendingInvite } from "@/lib/team-store";
import { useUserSettings } from "@/lib/settings-store";
import { useJwDonate, JwDonateData, calculatePreviousBalanceForMonth, JwDocEntry, JwDonateConfig } from "@/lib/jw-donate-store";
import { parseCurrencyToNumber, handleBankInputFormat } from "@/lib/currency";
import { JwDonateCard } from "@/components/ledger/jw-donate-card";
import { MonthSelector } from "@/components/ledger/month-selector";
import { generateAndOpenJwDonateReport, generateAndDownloadJwDonateReport } from "@/lib/report-generator";
import { doc, getDoc, getDocs, collection } from "firebase/firestore";
import { Menu, Globe, Building, ArrowLeft, Calendar, FileText, CheckCircle2, PlayCircle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { format, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";

function getLastClosedMonth(): Date {
  const now = new Date();
  return subMonths(new Date(now.getFullYear(), now.getMonth(), 1), 1);
}

interface JwMonthRow {
  monthStr: string;
  dateObj: Date;
  previousBalance: number;
  monthlyAmount: number;
  withdrawalAmount: number;
  totalBalance: number;
  notes?: string;
  withdrawalNotes?: string;
  hasRecord: boolean;
}

export default function JwDonatePage() {
  const router = useRouter();
  const { user, loading: userLoading } = useUser();
  const { isHelper, effectiveUserId, loading: teamLoading } = useTeamMembership(user?.uid);
  const firestore = useFirestore();

  const storedSecImmediate = user?.uid ? getStoredLinkedSecretary(user.uid) : null;
  const pendingInvImmediate = getPendingInvite();
  const targetUserId = (effectiveUserId && effectiveUserId !== user?.uid)
    ? effectiveUserId
    : (storedSecImmediate && storedSecImmediate !== user?.uid
        ? storedSecImmediate
        : (pendingInvImmediate && pendingInvImmediate !== user?.uid ? pendingInvImmediate : user?.uid));

  const { settings, loading: settingsLoading } = useUserSettings(targetUserId);

  const { toast } = useToast();
  const lastClosedMonth = React.useMemo(() => getLastClosedMonth(), []);
  const [selectedMonth, setSelectedMonth] = React.useState<Date>(() => getLastClosedMonth());
  const [mounted, setMounted] = React.useState(false);
  const [annualRows, setAnnualRows] = React.useState<JwMonthRow[]>([]);
  const [loadingAnnual, setLoadingAnnual] = React.useState(true);

  const [isBaseBalanceModalOpen, setIsBaseBalanceModalOpen] = React.useState(false);
  const [baseBalanceInput, setBaseBalanceInput] = React.useState('');
  const [startMonthInput, setStartMonthInput] = React.useState('');

  const storedRole = user?.uid ? (typeof window !== 'undefined' ? localStorage.getItem(`app_role_${user.uid}`) : null) : null;
  const isAnyHelper = isHelper || Boolean(storedSecImmediate && storedSecImmediate !== user?.uid) || Boolean(pendingInvImmediate && pendingInvImmediate !== user?.uid);
  const isAssistant = isAnyHelper || storedRole === 'accounts_servant';
  const isSecretary = !isAssistant;
  const isTeamMode = settings.workMode === 'team' || isAnyHelper;

  const { jwData, updateJwDonate, baseBalance, startMonth, updateBaseConfig } = useJwDonate(selectedMonth, targetUserId);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (!userLoading && !user) {
      router.push("/login");
    }
  }, [user, userLoading, router]);

  // Carrega histórico anual do JW Donate para o ano selecionado
  const currentYear = selectedMonth.getFullYear();

  React.useEffect(() => {
    if (!targetUserId || !firestore) return;

    const fetchAnnualJwData = async () => {
      setLoadingAnnual(true);
      const rows: JwMonthRow[] = [];

      try {
        // Busca Config de Saldo Base e Mês de Início
        const configRef = doc(firestore, 'users', targetUserId, 'jwDonateConfig', 'general');
        const configSnap = await getDoc(configRef);
        const configData = configSnap.exists() ? (configSnap.data() as JwDonateConfig) : null;

        // Busca todos os lançamentos mensais
        const colRef = collection(firestore, 'users', targetUserId, 'jwDonate');
        const colSnap = await getDocs(colRef);
        const allDocsList: JwDocEntry[] = colSnap.docs.map(d => ({
          id: d.id,
          ...(d.data() as Omit<JwDocEntry, 'id'>)
        }));
        
        const allDocsMap: Record<string, { monthlyAmount?: number; withdrawalAmount?: number; notes?: string; withdrawalNotes?: string }> = {};
        colSnap.forEach(d => {
          allDocsMap[d.id] = d.data();
        });

        for (let m = 1; m <= 12; m++) {
          const monthStr = m.toString().padStart(2, '0');
          const monthDocId = `${currentYear}-${monthStr}`;
          const dateObj = new Date(currentYear, m - 1, 1);
          if (dateObj.getTime() > lastClosedMonth.getTime()) continue;

          const prev = calculatePreviousBalanceForMonth(monthDocId, allDocsList, configData);
          const monthData = allDocsMap[monthDocId];
          const monthly = typeof monthData?.monthlyAmount === 'number' ? monthData.monthlyAmount : 0;
          const withdrawal = typeof monthData?.withdrawalAmount === 'number' ? monthData.withdrawalAmount : 0;
          const notes = monthData?.notes || '';
          const withdrawalNotes = monthData?.withdrawalNotes || '';
          const hasRecord = Boolean(monthData);

          rows.push({
            monthStr,
            dateObj,
            previousBalance: prev,
            monthlyAmount: monthly,
            withdrawalAmount: withdrawal,
            totalBalance: prev + monthly - withdrawal,
            notes,
            withdrawalNotes,
            hasRecord,
          });
        }
      } catch (err) {
        console.error("Erro ao buscar histórico anual do JW Donate:", err);
      } finally {
        setAnnualRows(rows);
        setLoadingAnnual(false);
      }
    };

    fetchAnnualJwData();
  }, [targetUserId, firestore, currentYear, jwData, lastClosedMonth]);

  const rawCongregation = settings?.congregationName?.trim();
  const congregationNameDisplay = rawCongregation
    ? (rawCongregation.toLowerCase().startsWith('congregação')
        ? rawCongregation
        : `Congregação ${rawCongregation}`)
    : (isTeamMode ? 'Congregação' : '');

  const handleOpenReport = () => {
    if (!settings) return;
    generateAndOpenJwDonateReport(jwData, selectedMonth, settings, false);
  };

  const handleDownloadReport = () => {
    if (!settings) return;
    generateAndDownloadJwDonateReport(jwData, selectedMonth, settings, false);
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
  };

  if (!mounted || userLoading || !user || settingsLoading || teamLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary font-headline text-xl">carregando página do donate.jw.org</div>
      </div>
    );
  }

  return (
    <div className="flex-1 pb-12 bg-background">
      {/* Top Header */}
      <header className="fixed top-0 left-0 right-0 bg-white border-b z-50 shadow-xs">
        <div className="px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <SidebarTrigger className="text-primary hover:bg-primary/5 shrink-0">
              <Menu className="h-6 w-6" />
            </SidebarTrigger>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative h-9 w-9 overflow-hidden rounded-xl shrink-0 bg-primary/10 flex items-center justify-center text-primary">
                <Globe className="h-5 w-5" />
              </div>
              <div className="flex flex-col justify-center min-w-0">
                <h1 className="text-base sm:text-xl font-headline font-bold text-primary tracking-tight leading-none truncate flex items-center gap-2">
                  <span>donate.jw.org</span>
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
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 pt-20 animate-in fade-in slide-in-from-bottom-4 duration-700 space-y-8">
        {/* Seletor de Mês e Título */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <div>
            <h2 className="text-2xl font-headline font-bold text-primary flex items-center gap-2">
              <Globe className="h-6 w-6 text-primary" />
              <span>Gestão do donate.jw.org</span>
            </h2>
            <p className="text-muted-foreground text-sm">
              Controle exclusivo dos donativos recebidos online via donate.jw.org
            </p>
          </div>

          <MonthSelector currentDate={selectedMonth} onChange={setSelectedMonth} maxDate={lastClosedMonth} />
        </div>

        {/* Seção de Configuração de Saldo Inicial (Visível apenas para o Secretário no topo, antes de configurar) */}
        {isSecretary && !startMonth && (
          <Card className="border-dashed border-primary/30 bg-white shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-headline font-bold text-primary flex items-center gap-2">
                <PlayCircle className="h-5 w-5 text-primary" />
                <span>Configuração do Saldo Inicial Base</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Gerencie o ponto de partida financeiro do donate.jw.org para a sua congregação.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-0">
              <div className="space-y-1 text-xs text-muted-foreground">
                <p>
                  <strong className="text-foreground">Status atual:</strong> Ainda não configurado
                </p>
                <p>
                  Clique ao lado para definir o saldo inicial base e o mês de início do donate.jw.org.
                </p>
              </div>
              <Button
                variant="default"
                onClick={() => {
                  setBaseBalanceInput(baseBalance ? handleBankInputFormat(baseBalance) : '');
                  const currentMonthStr = format(selectedMonth, 'yyyy-MM');
                  setStartMonthInput(startMonth || currentMonthStr);
                  setIsBaseBalanceModalOpen(true);
                }}
                className="bg-primary hover:bg-primary/90 text-white font-semibold gap-2 rounded-xl shrink-0"
              >
                <PlayCircle className="h-4 w-4" />
                <span>Iniciar Saldo</span>
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Card Principal do JW Donate */}
        <JwDonateCard
          jwData={jwData}
          selectedMonth={selectedMonth}
          onUpdate={updateJwDonate}
          role={isAssistant ? 'accounts_servant' : 'secretary'}
          isTeamMode={isTeamMode}
          onOpenReport={handleOpenReport}
          onDownloadReport={handleDownloadReport}
        />

        {/* Tabela do Histórico Anual do JW Donate */}
        <Card className="border-primary/15 shadow-xs overflow-hidden">
          <CardHeader className="bg-muted/30 border-b border-border/60">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg font-headline font-bold text-foreground flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-primary" />
                  <span>Histórico do Ano {currentYear} • donate.jw.org</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Resumo dos meses fechados de {currentYear} para conferência rápida
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {loadingAnnual ? (
              <div className="p-8 text-center text-sm text-muted-foreground animate-pulse">
                Carregando histórico do ano {currentYear}...
              </div>
            ) : (
              <>
                {/* Visualização em Cards (Mobile) */}
                <div className="p-3 space-y-2.5 md:hidden">
                  {annualRows.map((row) => {
                    const isSelected =
                      row.dateObj.getMonth() === selectedMonth.getMonth() &&
                      row.dateObj.getFullYear() === selectedMonth.getFullYear();
                    const monthLabel = format(row.dateObj, "MMMM", { locale: ptBR });

                    return (
                      <div
                        key={row.monthStr}
                        className={`p-3 rounded-xl border space-y-2 ${
                          isSelected ? "bg-primary/5 border-primary/30" : "bg-white border-border/70"
                        }`}
                      >
                        <div className="flex items-center justify-between border-b pb-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-sm capitalize text-foreground">
                              {monthLabel}
                            </span>
                            {row.hasRecord && row.monthlyAmount > 0 && (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            )}
                          </div>
                          <span className="text-sm font-bold text-primary">
                            {formatCurrency(row.totalBalance)}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-[11px]">
                          <div>
                            <span className="text-muted-foreground block">Anterior</span>
                            <span className="font-medium text-foreground">
                              {formatCurrency(row.previousBalance)}
                            </span>
                          </div>
                          <div>
                            <span className="text-emerald-700 block">Entrada (+)</span>
                            <span className="font-semibold text-emerald-700">
                              + {formatCurrency(row.monthlyAmount)}
                            </span>
                          </div>
                          <div>
                            <span className="text-rose-700 block">Saída (-)</span>
                            <span className="font-semibold text-rose-700">
                              {row.withdrawalAmount > 0
                                ? `- ${formatCurrency(row.withdrawalAmount)}`
                                : "R$ 0,00"}
                            </span>
                          </div>
                        </div>

                        <Button
                          variant={isSelected ? "default" : "outline"}
                          size="sm"
                          onClick={() => setSelectedMonth(row.dateObj)}
                          className="w-full h-8 text-xs font-semibold rounded-lg"
                        >
                          {isSelected ? "Selecionado" : "Gerenciar Mês"}
                        </Button>
                      </div>
                    );
                  })}
                </div>

                {/* Visualização em Tabela (Desktop) */}
                <div className="hidden md:block overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead className="font-bold text-xs uppercase tracking-wider">Mês</TableHead>
                        <TableHead className="font-bold text-xs uppercase tracking-wider">Saldo Anterior</TableHead>
                        <TableHead className="font-bold text-xs uppercase tracking-wider">Entrada (+)</TableHead>
                        <TableHead className="font-bold text-xs uppercase tracking-wider">Saída / Retirada (-)</TableHead>
                        <TableHead className="font-bold text-xs uppercase tracking-wider text-right">Saldo Total JW</TableHead>
                        <TableHead className="font-bold text-xs uppercase tracking-wider text-center">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {annualRows.map((row) => {
                        const isSelected = row.dateObj.getMonth() === selectedMonth.getMonth() && row.dateObj.getFullYear() === selectedMonth.getFullYear();
                        const monthLabel = format(row.dateObj, "MMMM", { locale: ptBR });

                        return (
                          <TableRow 
                            key={row.monthStr}
                            className={`hover:bg-primary/5 transition-colors ${isSelected ? 'bg-primary/10 font-medium' : ''}`}
                          >
                            <TableCell className="font-bold text-sm capitalize flex items-center gap-2">
                              <span>{monthLabel}</span>
                              {row.hasRecord && row.monthlyAmount > 0 && (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                              )}
                            </TableCell>
                            <TableCell className="text-sm">
                              {formatCurrency(row.previousBalance)}
                            </TableCell>
                            <TableCell className="text-sm font-semibold text-emerald-700">
                              + {formatCurrency(row.monthlyAmount)}
                            </TableCell>
                            <TableCell className="text-sm font-semibold text-rose-700">
                              {row.withdrawalAmount > 0 ? `- ${formatCurrency(row.withdrawalAmount)}` : 'R$ 0,00'}
                            </TableCell>
                            <TableCell className="text-sm font-bold text-right text-primary">
                              {formatCurrency(row.totalBalance)}
                            </TableCell>
                            <TableCell className="text-center">
                              <Button
                                variant={isSelected ? "default" : "outline"}
                                size="sm"
                                onClick={() => setSelectedMonth(row.dateObj)}
                                className="h-8 px-3 text-xs font-semibold rounded-lg"
                              >
                                {isSelected ? "Selecionado" : "Gerenciar Mês"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </CardContent>
        </Card>


      </main>

      {/* Modal para Iniciar Saldo (Exclusivo Secretário) */}
      <Dialog open={isBaseBalanceModalOpen} onOpenChange={setIsBaseBalanceModalOpen}>
        <DialogContent className="sm:max-w-[420px]" hideCloseButton>
          <form onSubmit={(e) => {
            e.preventDefault();
            const parsed = parseCurrencyToNumber(baseBalanceInput);
            if (!startMonthInput) {
              toast({
                variant: "destructive",
                title: "Mês Obrigatório",
                description: "Por favor, selecione o mês a partir do qual este saldo deve ser aplicado.",
              });
              return;
            }
            updateBaseConfig(parsed, startMonthInput);
            setIsBaseBalanceModalOpen(false);
            toast({
              title: "Saldo Inicial Configurado",
              description: `O Saldo Inicial de ${formatCurrency(parsed)} foi aplicado a partir do mês ${startMonthInput}.`,
            });
          }}>
            <DialogHeader>
              <DialogTitle className="font-headline text-xl text-primary flex items-center gap-2">
                <PlayCircle className="h-5 w-5 text-primary" />
                <span>Configurar Saldo Inicial Base (donate.jw.org)</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground pt-1 space-y-1">
                <div>Exclusivo para o Secretário.</div>
                <div>
                  Informe o valor acumulado em caixa do donate.jw.org até o momento e selecione o <strong>mês de início</strong>.
                  O sistema usará esta base para calcular automaticamente o saldo de todos os meses seguintes (somando entradas e deduzindo retiradas).
                </div>
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="base-balance-input" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Saldo Inicial Base (R$)
                </Label>
                <Input
                  id="base-balance-input"
                  type="text"
                  inputMode="numeric"
                  placeholder="0,00"
                  value={baseBalanceInput ? (baseBalanceInput.includes(",") ? baseBalanceInput : handleBankInputFormat(baseBalanceInput)) : ""}
                  onChange={(e) => setBaseBalanceInput(handleBankInputFormat(e.target.value))}
                  className="h-10 text-base font-semibold"
                  autoFocus
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="start-month-input" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  A partir de qual mês este saldo é aplicado?
                </Label>
                <Input
                  id="start-month-input"
                  type="month"
                  value={startMonthInput}
                  onChange={(e) => setStartMonthInput(e.target.value)}
                  className="h-10 text-sm font-semibold"
                  required
                />
              </div>

              <div className="p-3 bg-blue-50 border border-blue-200/80 rounded-xl text-xs text-blue-900 space-y-1.5">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <span className="font-semibold">Como funciona o cálculo:</span>
                </div>
                <p className="pl-6 text-[11px] leading-relaxed">
                  1. Meses anteriores ao mês escolhido ficarão com saldo zero.<br/>
                  2. A partir do mês escolhido, o saldo inicial base é somado às entradas e subtraído das retiradas.<br/>
                  3. O saldo final de cada mês transita automaticamente como saldo anterior do mês seguinte.
                </p>
              </div>
            </div>

            <DialogFooter className="gap-2 flex flex-col-reverse sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setIsBaseBalanceModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="bg-primary hover:bg-primary/90 font-semibold">
                Iniciar e Salvar Saldo
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
