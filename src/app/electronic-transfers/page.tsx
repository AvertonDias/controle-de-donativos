"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@/firebase";
import { useTeamMembership, getStoredLinkedSecretary, getPendingInvite } from "@/lib/team-store";
import { useUserSettings } from "@/lib/settings-store";
import { useElectronicTransfers } from "@/lib/electronic-transfers-store";
import { MonthSelector } from "@/components/ledger/month-selector";
import {
  generateAndOpenElectronicTransfersReport,
  generateAndDownloadElectronicTransfersReport,
} from "@/lib/report-generator";
import { parseCurrencyToNumber, handleBankInputFormat } from "@/lib/currency";
import {
  Menu,
  Landmark,
  Building,
  Calendar,
  FileDown,
  Eye,
  Pencil,
  CheckCircle2,
  ArrowLeftRight,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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
  TableFooter,
} from "@/components/ui/table";
import { format, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";

function getLastClosedMonth(): Date {
  const now = new Date();
  return subMonths(new Date(now.getFullYear(), now.getMonth(), 1), 1);
}

interface AnnualTransferRow {
  docId: string;
  monthStr: string;
  dateObj: Date;
  monthlyAmount: number;
  notes: string;
  hasRecord: boolean;
}

export default function ElectronicTransfersPage() {
  const router = useRouter();
  const { user, loading: userLoading } = useUser();
  const { isHelper, effectiveUserId, loading: teamLoading } = useTeamMembership(user?.uid);
  const { toast } = useToast();

  const storedSecImmediate = user?.uid ? getStoredLinkedSecretary(user.uid) : null;
  const pendingInvImmediate = getPendingInvite();
  const targetUserId =
    effectiveUserId && effectiveUserId !== user?.uid
      ? effectiveUserId
      : storedSecImmediate && storedSecImmediate !== user?.uid
      ? storedSecImmediate
      : pendingInvImmediate && pendingInvImmediate !== user?.uid
      ? pendingInvImmediate
      : user?.uid;

  const { settings, loading: settingsLoading } = useUserSettings(targetUserId);

  const lastClosedMonth = React.useMemo(() => getLastClosedMonth(), []);
  const [selectedMonth, setSelectedMonth] = React.useState<Date>(() => getLastClosedMonth());
  const [mounted, setMounted] = React.useState(false);

  const {
    transferData,
    allDocs,
    hasRecord,
    updateMonthTransfer,
    loading: transfersLoading,
  } = useElectronicTransfers(selectedMonth, targetUserId);

  // Modal de Lançamento / Edição Mensal
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [modalTargetDate, setModalTargetDate] = React.useState<Date>(() => getLastClosedMonth());
  const [amountInput, setAmountInput] = React.useState("");
  const [notesInput, setNotesInput] = React.useState("");

  const storedRole = user?.uid
    ? typeof window !== "undefined"
      ? localStorage.getItem(`app_role_${user.uid}`)
      : null
    : null;
  const isAnyHelper =
    isHelper ||
    Boolean(storedSecImmediate && storedSecImmediate !== user?.uid) ||
    Boolean(pendingInvImmediate && pendingInvImmediate !== user?.uid);
  const isAssistant = isAnyHelper || storedRole === "accounts_servant";
  const isTeamMode = settings.workMode === "team" || isAnyHelper;

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (!userLoading && !user) {
      router.push("/login");
    }
  }, [user, userLoading, router]);

  const currentYear = selectedMonth.getFullYear();

  // Monta as 12 linhas do ano selecionado diretamente a partir da coleção em tempo real
  const annualRows: AnnualTransferRow[] = React.useMemo(() => {
    const docsMap = new Map<string, { monthlyAmount: number; notes: string }>();
    for (const d of allDocs) {
      docsMap.set(d.id, {
        monthlyAmount: typeof d.monthlyAmount === "number" ? d.monthlyAmount : 0,
        notes: d.notes || "",
      });
    }

    const rows: AnnualTransferRow[] = [];
    for (let m = 1; m <= 12; m++) {
      const monthStr = m.toString().padStart(2, "0");
      const docId = `${currentYear}-${monthStr}`;
      const dateObj = new Date(currentYear, m - 1, 1);
      if (dateObj.getTime() > lastClosedMonth.getTime()) continue;
      const found = docsMap.get(docId);

      rows.push({
        docId,
        monthStr,
        dateObj,
        monthlyAmount: found ? found.monthlyAmount : 0,
        notes: found ? found.notes : "",
        hasRecord: Boolean(found),
      });
    }
    return rows;
  }, [allDocs, currentYear, lastClosedMonth]);

  const annualAccumulated = React.useMemo(() => {
    return annualRows.reduce((acc, r) => acc + r.monthlyAmount, 0);
  }, [annualRows]);

  const registeredMonthsCount = React.useMemo(() => {
    return annualRows.filter((r) => r.hasRecord && r.monthlyAmount > 0).length;
  }, [annualRows]);

  const rawCongregation = settings?.congregationName?.trim();
  const congregationNameDisplay = rawCongregation
    ? rawCongregation.toLowerCase().startsWith("congregação")
      ? rawCongregation
      : `Congregação ${rawCongregation}`
    : isTeamMode
    ? "Congregação"
    : "";

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val || 0);
  };

  const handleOpenEditModal = (
    targetDate: Date,
    currentAmount: number,
    currentNotes: string
  ) => {
    setModalTargetDate(targetDate);
    setAmountInput(currentAmount ? handleBankInputFormat(currentAmount) : "");
    setNotesInput(currentNotes || "");
    setIsModalOpen(true);
  };

  const handleSaveMonthAmount = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseCurrencyToNumber(amountInput);

    const targetYear = modalTargetDate.getFullYear().toString();
    const targetMonth = (modalTargetDate.getMonth() + 1).toString().padStart(2, "0");
    const targetDocId = `${targetYear}-${targetMonth}`;
    const targetLabel = format(modalTargetDate, "MMMM 'de' yyyy", { locale: ptBR });

    updateMonthTransfer(
      {
        monthlyAmount: parsedAmount,
        notes: notesInput.trim(),
        updatedByRole: isAssistant ? "accounts_servant" : "secretary",
        updatedByName:
          user?.displayName ||
          (isAssistant
            ? settings.accountsServantName || "Servo de Contas"
            : settings.secretaryName || "Secretário"),
      },
      targetDocId
    );

    setIsModalOpen(false);
    toast({
      title: "Transferências do Mês Salvas",
      description: `Soma de ${formatCurrency(parsedAmount)} registrada para ${targetLabel}.`,
    });
  };

  const buildAnnualPdfRows = () =>
    annualRows.map((r) => ({
      monthLabel: format(r.dateObj, "MMMM", { locale: ptBR }),
      monthlyAmount: r.monthlyAmount,
      notes: r.notes,
      hasRecord: r.hasRecord,
    }));

  const handleOpenReport = () => {
    if (!settings) return;
    generateAndOpenElectronicTransfersReport(buildAnnualPdfRows(), currentYear, settings);
  };

  const handleDownloadReport = () => {
    if (!settings) return;
    generateAndDownloadElectronicTransfersReport(buildAnnualPdfRows(), currentYear, settings);
  };

  if (!mounted || userLoading || !user || settingsLoading || teamLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary font-headline text-xl">
          carregando transferências eletrônicas
        </div>
      </div>
    );
  }

  const monthName = format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR });
  const modalMonthName = format(modalTargetDate, "MMMM 'de' yyyy", { locale: ptBR });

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
              <div className="relative h-9 w-9 overflow-hidden rounded-xl shrink-0 bg-teal-500/10 flex items-center justify-center text-teal-700">
                <Landmark className="h-5 w-5" />
              </div>
              <div className="flex flex-col justify-center min-w-0">
                <h1 className="text-base sm:text-xl font-headline font-bold text-primary tracking-tight leading-none truncate">
                  Transferências Eletrônicas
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

          <div className="flex items-center gap-2 shrink-0" />
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 pt-20 animate-in fade-in slide-in-from-bottom-4 duration-700 space-y-6">
        {/* Título + Seletor de Mês */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <div>
            <h2 className="text-2xl font-headline font-bold text-primary flex items-center gap-2">
              <Landmark className="h-6 w-6 text-teal-700" />
              <span>Transferências Eletrônicas</span>
            </h2>
            <p className="text-muted-foreground text-sm">
              Registro mensal consolidado com a soma dos donativos recebidos na conta da congregação via transferência ou PIX
            </p>
          </div>

          <MonthSelector currentDate={selectedMonth} onChange={setSelectedMonth} maxDate={lastClosedMonth} />
        </div>

        {/* Card Principal Consolidado do Mês */}
        <Card className="border-teal-200/80 bg-linear-to-br from-teal-50/50 via-background to-teal-50/30 shadow-xs overflow-hidden">
          <CardHeader className="pb-3 border-b border-teal-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-teal-500/10 text-teal-700 rounded-xl shrink-0">
                  <ArrowLeftRight className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg font-headline font-bold text-teal-900 flex items-center gap-2">
                    <span>Conta Bancária • Soma do Mês</span>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                      PIX / TED
                    </span>
                  </CardTitle>
                  <CardDescription className="text-xs capitalize">
                    Fechamento mensal de {monthName}
                  </CardDescription>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadReport}
                  title={`Baixar relatório anual de ${currentYear} em PDF`}
                  className="h-9 px-3 text-xs font-semibold border-teal-200 text-teal-800 hover:bg-teal-50 gap-1.5 rounded-xl shadow-2xs"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Baixar PDF Anual</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleOpenReport}
                  title={`Abrir relatório anual de ${currentYear} em PDF`}
                  className="h-9 px-3 text-xs font-semibold border-teal-200 text-teal-800 hover:bg-teal-50 gap-1.5 rounded-xl shadow-2xs"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Relatório Anual</span>
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    handleOpenEditModal(
                      selectedMonth,
                      transferData.monthlyAmount,
                      transferData.notes || ""
                    )
                  }
                  className="col-span-2 sm:col-span-1 h-9 px-3.5 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white gap-1.5 rounded-xl shadow-2xs"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>
                    {hasRecord && transferData.monthlyAmount > 0
                      ? "Alterar Valor do Mês"
                      : "Lançar Soma do Mês"}
                  </span>
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Box 1: Soma Total do Mês Selecionado */}
              <div className="p-4 rounded-xl bg-white border border-teal-200/90 flex flex-col justify-between shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-900 flex items-center gap-1.5">
                    <Wallet className="h-4 w-4 text-teal-700" />
                    <span>Total Recebido em {format(selectedMonth, "MMM/yyyy", { locale: ptBR })}</span>
                  </span>
                  {hasRecord && transferData.monthlyAmount > 0 ? (
                    <Badge
                      variant="outline"
                      className="bg-emerald-50 text-emerald-700 border-emerald-200 font-bold text-[10px] gap-1"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Registrado
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="bg-amber-50 text-amber-700 border-amber-200 font-semibold text-[10px]"
                    >
                      Pendente
                    </Badge>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-3 mt-2">
                  <div className="text-3xl font-bold font-headline text-teal-800">
                    {formatCurrency(transferData.monthlyAmount)}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      handleOpenEditModal(
                        selectedMonth,
                        transferData.monthlyAmount,
                        transferData.notes || ""
                      )
                    }
                    className="h-8 px-2.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 shrink-0"
                  >
                    <Pencil className="h-3 w-3 mr-1" />
                    {transferData.monthlyAmount > 0 ? "Alterar" : "Lançar"}
                  </Button>
                </div>

                <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                  {transferData.notes
                    ? `Observação: "${transferData.notes}"`
                    : "Soma mensal de todas as transferências bancárias e PIX recebidos no extrato da congregação."}
                </p>
              </div>

              {/* Box 2: Total Acumulado no Ano */}
              <div className="p-4 rounded-xl bg-white border border-border/70 flex flex-col justify-between shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-primary" />
                    <span>Acumulado em {currentYear}</span>
                  </span>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {registeredMonthsCount} de {annualRows.length} meses com valor
                  </span>
                </div>

                <div className="text-3xl font-bold font-headline text-foreground mt-2">
                  {formatCurrency(annualAccumulated)}
                </div>

                <p className="text-xs text-muted-foreground mt-2">
                  Valor integrado automaticamente ao <strong>Resumo Anual</strong> e ao botão{" "}
                  <strong>Puxar Donativos</strong> do <strong>Saldo Limite</strong>.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabela do Histórico Anual */}
        <Card className="border-primary/15 shadow-xs overflow-hidden">
          <CardHeader className="bg-muted/30 border-b border-border/60">
            <CardTitle className="text-lg font-headline font-bold text-foreground flex items-center gap-2">
              <Calendar className="h-5 w-5 text-teal-700" />
              <span>Histórico do Ano {currentYear} • Transferências Eletrônicas</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Cada linha armazena o valor total somado das transferências e PIX do respectivo mês
            </CardDescription>
          </CardHeader>

          <CardContent className="p-0">
            {transfersLoading ? (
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
                        key={row.docId}
                        className={`p-3 rounded-xl border space-y-2 ${
                          isSelected ? "bg-teal-50/70 border-teal-300" : "bg-white border-border/70"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-sm capitalize text-foreground">
                              {monthLabel}
                            </span>
                            {row.hasRecord && row.monthlyAmount > 0 && (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            )}
                          </div>
                          <span className="text-sm font-bold text-teal-800">
                            {formatCurrency(row.monthlyAmount)}
                          </span>
                        </div>

                        {row.notes && (
                          <p className="text-[11px] text-muted-foreground line-clamp-2">
                            {row.notes}
                          </p>
                        )}

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <Button
                            variant={isSelected ? "default" : "outline"}
                            size="sm"
                            onClick={() => setSelectedMonth(row.dateObj)}
                            className="h-8 text-xs font-semibold rounded-lg"
                          >
                            {isSelected ? "Selecionado" : "Selecionar"}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedMonth(row.dateObj);
                              handleOpenEditModal(
                                row.dateObj,
                                row.monthlyAmount,
                                row.notes
                              );
                            }}
                            className="h-8 text-xs font-semibold rounded-lg border-teal-200 text-teal-800 hover:bg-teal-50 gap-1"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>{row.monthlyAmount > 0 ? "Editar" : "Lançar"}</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}

                  <div className="p-3.5 rounded-xl bg-teal-50/80 border border-teal-200 flex items-center justify-between font-bold">
                    <span className="text-sm text-teal-900">Total Anual ({currentYear})</span>
                    <span className="text-base text-teal-900">{formatCurrency(annualAccumulated)}</span>
                  </div>
                </div>

                {/* Visualização em Tabela (Desktop) */}
                <div className="hidden md:block overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead className="font-bold text-xs uppercase tracking-wider">Mês</TableHead>
                        <TableHead className="font-bold text-xs uppercase tracking-wider">Status</TableHead>
                        <TableHead className="font-bold text-xs uppercase tracking-wider">Observações</TableHead>
                        <TableHead className="font-bold text-xs uppercase tracking-wider text-right">
                          Soma do Mês
                        </TableHead>
                        <TableHead className="font-bold text-xs uppercase tracking-wider text-center">
                          Ações
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {annualRows.map((row) => {
                        const isSelected =
                          row.dateObj.getMonth() === selectedMonth.getMonth() &&
                          row.dateObj.getFullYear() === selectedMonth.getFullYear();
                        const monthLabel = format(row.dateObj, "MMMM", { locale: ptBR });

                        return (
                          <TableRow
                            key={row.docId}
                            className={`hover:bg-teal-50/40 transition-colors ${
                              isSelected ? "bg-teal-50/70 font-medium" : ""
                            }`}
                          >
                            <TableCell className="font-bold text-sm capitalize">
                              <div className="flex items-center gap-2">
                                <span>{monthLabel}</span>
                                {row.hasRecord && row.monthlyAmount > 0 && (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              {row.hasRecord && row.monthlyAmount > 0 ? (
                                <Badge
                                  variant="outline"
                                  className="bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold text-[11px]"
                                >
                                  Registrado
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">Sem lançamento</span>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground max-w-[260px] truncate">
                              {row.notes || "—"}
                            </TableCell>
                            <TableCell className="text-sm font-bold text-right text-teal-800 whitespace-nowrap">
                              {formatCurrency(row.monthlyAmount)}
                            </TableCell>
                            <TableCell className="text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  variant={isSelected ? "default" : "outline"}
                                  size="sm"
                                  onClick={() => setSelectedMonth(row.dateObj)}
                                  className="h-8 px-3 text-xs font-semibold rounded-lg"
                                >
                                  {isSelected ? "Selecionado" : "Selecionar"}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedMonth(row.dateObj);
                                    handleOpenEditModal(
                                      row.dateObj,
                                      row.monthlyAmount,
                                      row.notes
                                    );
                                  }}
                                  className="h-8 px-2.5 text-xs font-semibold rounded-lg border-teal-200 text-teal-800 hover:bg-teal-50 gap-1"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>{row.monthlyAmount > 0 ? "Editar" : "Lançar"}</span>
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                    <TableFooter>
                      <TableRow className="bg-teal-50/60 font-bold">
                        <TableCell colSpan={3} className="text-sm text-teal-900">
                          Total Anual ({currentYear})
                        </TableCell>
                        <TableCell className="text-right text-base text-teal-900 whitespace-nowrap">
                          {formatCurrency(annualAccumulated)}
                        </TableCell>
                        <TableCell />
                      </TableRow>
                    </TableFooter>
                  </Table>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Modal Lançar / Editar Soma Mensal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[430px]" hideCloseButton>
          <form onSubmit={handleSaveMonthAmount}>
            <DialogHeader>
              <DialogTitle className="font-headline text-xl text-primary flex items-center gap-2">
                <Landmark className="h-5 w-5 text-teal-700" />
                <span>Transferências Eletrônicas • Soma do Mês</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Informe o valor total somado de todas as transferências bancárias e PIX recebidos em{" "}
                <strong className="capitalize text-foreground">{modalMonthName}</strong>.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="monthly-transfer-amount"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Soma Total do Mês (R$)
                </Label>
                <Input
                  id="monthly-transfer-amount"
                  type="text"
                  inputMode="numeric"
                  placeholder="0,00"
                  value={
                    amountInput
                      ? amountInput.includes(",")
                        ? amountInput
                        : handleBankInputFormat(amountInput)
                      : ""
                  }
                  onChange={(e) => setAmountInput(handleBankInputFormat(e.target.value))}
                  className="h-11 text-lg font-bold text-teal-900"
                  autoFocus
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="monthly-transfer-notes"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Observações (Opcional)
                </Label>
                <Textarea
                  id="monthly-transfer-notes"
                  placeholder="Ex: Soma dos PIX e TEDs recebidos no extrato bancário do mês"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  className="resize-none text-xs min-h-[70px]"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 flex flex-col-reverse sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                className="bg-teal-700 hover:bg-teal-800 text-white font-semibold"
              >
                Salvar Valor do Mês
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
