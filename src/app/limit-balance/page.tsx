"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Calculator,
  TrendingUp,
  Menu,
  FileText,
  CheckCircle2,
  Calendar,
  DollarSign,
  Printer,
  ChevronRight,
  Info,
  Scale,
  DownloadCloud,
  Loader2,
  Sparkles,
  Plus,
  Trash2,
  FileDown,
  Lock,
  Building,
} from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { GuideModal } from "@/components/help/GuideModal";
import { useUser, useFirestore } from "@/firebase";
import { useTeamMembership, getStoredLinkedSecretary, getPendingInvite } from "@/lib/team-store";
import { collection, getDocs, doc, getDoc, setDoc } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { generateAndDownloadLimitBalancePdf } from "@/lib/report-generator";
import { useUserSettings } from "@/lib/settings-store";

export interface AdjustmentItem {
  id: string;
  description: string;
  amount: string;
  type: "+" | "-";
}

/**
 * Converte qualquer formato (string banco "1.255,57", string antiga "1255.57", ou número)
 * em um float numérico seguro para cálculos.
 */
const parseCurrencyToNumber = (val: string | number | undefined): number => {
  if (val === undefined || val === null || val === "") return 0;
  if (typeof val === "number") return isNaN(val) ? 0 : val;

  const str = String(val).trim();
  if (!str) return 0;

  if (str.includes(",")) {
    const digits = str.replace(/\D/g, "");
    if (!digits) return 0;
    return parseInt(digits, 10) / 100;
  }

  if (/^\d+(\.\d+)?$/.test(str)) {
    return parseFloat(str);
  }

  const digits = str.replace(/\D/g, "");
  if (!digits) return 0;
  return parseInt(digits, 10) / 100;
};

/**
 * Formata em tempo real no estilo aplicativo de banco ("1.255,57")
 */
const handleBankInputFormat = (inputStr: string | number | undefined): string => {
  if (inputStr === undefined || inputStr === null || inputStr === "") return "";
  
  if (typeof inputStr === "number") {
    if (isNaN(inputStr) || inputStr === 0) return "";
    return new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(inputStr);
  }

  const str = String(inputStr).trim();
  if (!str) return "";

  if (/^\d+\.\d+$/.test(str) && !str.includes(",")) {
    const num = parseFloat(str);
    return new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  }

  const digits = str.replace(/\D/g, "");
  if (!digits) return "";
  const numValue = parseInt(digits, 10) / 100;
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numValue);
};

export default function LimitBalancePage() {
  const [activeTab, setActiveTab] = React.useState("passo1");
  const { toast } = useToast();
  const { user } = useUser();
  const firestore = useFirestore();
  const { effectiveUserId } = useTeamMembership(user?.uid);
  const storedSec = user?.uid ? getStoredLinkedSecretary(user.uid) : null;
  const pendingInv = getPendingInvite();
  const targetUserId =
    effectiveUserId && effectiveUserId !== user?.uid
      ? effectiveUserId
      : storedSec && storedSec !== user?.uid
      ? storedSec
      : pendingInv && pendingInv !== user?.uid
      ? pendingInv
      : user?.uid;

  const [mounted, setMounted] = React.useState(false);
  const [expenses, setExpenses] = React.useState<Record<string, string>>({});
  const [donations, setDonations] = React.useState<Record<string, string>>({});
  const [donationDetails, setDonationDetails] = React.useState<
    Record<string, { box: number; donate: number; transfers?: number; total: number }>
  >({});
  const [deductions, setDeductions] = React.useState<{ d1: string; d2: string; d3: string }>({
    d1: "",
    d2: "",
    d3: "",
  });
  const [adjustmentList, setAdjustmentList] = React.useState<AdjustmentItem[]>([
    { id: "1", description: "Aumento tarifa de energia elétrica", amount: "", type: "+" },
  ]);
  const [startMonth, setStartMonth] = React.useState<string>("");
  const [approvedAmount, setApprovedAmount] = React.useState<string>("");
  const [approvalDate, setApprovalDate] = React.useState<string>("");
  const [referenceYear, setReferenceYear] = React.useState<string>("");
  const [serviceCommitteeNotes, setServiceCommitteeNotes] = React.useState<string>("");

  const [isPullingDonations, setIsPullingDonations] = React.useState(false);
  const [isLoadedFromCloud, setIsLoadedFromCloud] = React.useState(false);

  // Carregar dados iniciais do localStorage na montagem do cliente
  React.useEffect(() => {
    setMounted(true);
    try {
      const exp = localStorage.getItem("lb_expenses");
      if (exp) setExpenses(JSON.parse(exp));
      const don = localStorage.getItem("lb_donations");
      if (don) setDonations(JSON.parse(don));
      const det = localStorage.getItem("lb_donation_details");
      if (det) setDonationDetails(JSON.parse(det));
      const ded = localStorage.getItem("lb_deductions");
      if (ded) setDeductions(JSON.parse(ded));
      const adj = localStorage.getItem("lb_adjustment_list");
      if (adj) setAdjustmentList(JSON.parse(adj));

      const now = new Date();
      const prevMonth = subMonths(new Date(now.getFullYear(), now.getMonth(), 1), 1);
      setStartMonth(localStorage.getItem("lb_startMonth") || format(prevMonth, "yyyy-MM"));
      setApprovedAmount(localStorage.getItem("lb_approvedAmount") || "");
      setApprovalDate(localStorage.getItem("lb_approvalDate") || format(new Date(), "yyyy-MM-dd"));
      setReferenceYear(localStorage.getItem("lb_referenceYear") || prevMonth.getFullYear().toString());
      setServiceCommitteeNotes(localStorage.getItem("lb_serviceCommitteeNotes") || "");
    } catch (e) {
      console.error("Erro ao carregar localStorage", e);
    }
  }, []);

  // Carregar do Firestore ao iniciar
  React.useEffect(() => {
    if (!firestore || !targetUserId) return;
    const loadFromCloud = async () => {
      try {
        const docRef = doc(firestore, 'users', targetUserId, 'limitBalance', 'current');
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const cloudData = snap.data();
          if (cloudData.expenses) setExpenses(cloudData.expenses);
          if (cloudData.donations) setDonations(cloudData.donations);
          if (cloudData.donationDetails) setDonationDetails(cloudData.donationDetails);
          if (cloudData.deductions) setDeductions(cloudData.deductions);
          if (cloudData.adjustmentList) setAdjustmentList(cloudData.adjustmentList);
          if (cloudData.startMonth) setStartMonth(cloudData.startMonth);
          if (cloudData.approvedAmount) setApprovedAmount(cloudData.approvedAmount);
          if (cloudData.approvalDate) setApprovalDate(cloudData.approvalDate);
          if (cloudData.referenceYear) setReferenceYear(cloudData.referenceYear);
          if (cloudData.serviceCommitteeNotes) setServiceCommitteeNotes(cloudData.serviceCommitteeNotes);
        }
        setIsLoadedFromCloud(true);
      } catch (err) {
        console.warn("Erro ao carregar dados do Saldo Limite do Firestore:", err);
        setIsLoadedFromCloud(true);
      }
    };
    loadFromCloud();
  }, [firestore, targetUserId]);

  // Salvar no localStorage e no Firestore sempre que houver alteração
  React.useEffect(() => {
    if (!mounted) return;

    try {
      localStorage.setItem("lb_expenses", JSON.stringify(expenses));
      localStorage.setItem("lb_donations", JSON.stringify(donations));
      localStorage.setItem("lb_donation_details", JSON.stringify(donationDetails));
      localStorage.setItem("lb_deductions", JSON.stringify(deductions));
      localStorage.setItem("lb_adjustment_list", JSON.stringify(adjustmentList));
      localStorage.setItem("lb_startMonth", startMonth);
      localStorage.setItem("lb_approvedAmount", approvedAmount);
      localStorage.setItem("lb_approvalDate", approvalDate);
      localStorage.setItem("lb_referenceYear", referenceYear);
      localStorage.setItem("lb_serviceCommitteeNotes", serviceCommitteeNotes);
    } catch (e) {
      console.error("Erro ao salvar no localStorage", e);
    }

    if (!firestore || !targetUserId || !isLoadedFromCloud) return;

    const timer = setTimeout(async () => {
      try {
        const docRef = doc(firestore, 'users', targetUserId, 'limitBalance', 'current');
        await setDoc(docRef, {
          expenses,
          donations,
          donationDetails,
          deductions,
          adjustmentList,
          startMonth,
          approvedAmount,
          approvalDate,
          referenceYear,
          serviceCommitteeNotes,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch (err) {
        console.warn("Erro ao sincronizar Saldo Limite com o Firestore:", err);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [
    expenses,
    donations,
    donationDetails,
    deductions,
    adjustmentList,
    startMonth,
    approvedAmount,
    approvalDate,
    referenceYear,
    serviceCommitteeNotes,
    firestore,
    targetUserId,
    mounted,
    isLoadedFromCloud
  ]);


  // Sempre os últimos 12 meses fechados terminando no mês anterior (nunca o mês atual)
  const months = React.useMemo(() => {
    const now = new Date();
    const lastClosedMonth = subMonths(new Date(now.getFullYear(), now.getMonth(), 1), 1);
    return Array.from({ length: 12 }, (_, i) => {
      const d = subMonths(lastClosedMonth, 11 - i);
      return {
        key: format(d, "yyyy-MM"),
        label: format(d, "MMM/yy", { locale: ptBR }),
        yearStr: format(d, "yyyy"),
        monthStr: format(d, "MM"),
      };
    });
  }, []);

  // Função para puxar automaticamente donativos do Painel Geral + donate.jw.org
  const handlePullDonationsAutomatically = async () => {
    if (!firestore || !targetUserId) {
      toast({
        title: "Atenção",
        description: "Faça login no aplicativo para puxar os donativos automaticamente.",
        variant: "destructive",
      });
      return;
    }

    setIsPullingDonations(true);
    let countFound = 0;
    const newDonations: Record<string, string> = { ...donations };
    const newDetails: Record<string, { box: number; donate: number; transfers?: number; total: number }> = {
      ...donationDetails,
    };

    try {
      for (const m of months) {
        let boxCongAmount = 0;
        let jwDonateAmount = 0;
        let electronicTransfersAmount = 0;

        // 1. Donativos físicos para a congregação (Painel Geral / Caixa de Donativos)
        try {
          const entriesRef = collection(
            firestore,
            "users",
            targetUserId,
            "donations",
            m.yearStr,
            "months",
            m.monthStr,
            "entries"
          );
          const snap = await getDocs(entriesRef);
          snap.forEach((docSnap) => {
            const data = docSnap.data();
            const congAmount = typeof data.congregation === "number" ? data.congregation : 0;
            boxCongAmount += congAmount;
          });
        } catch (err) {
          console.warn(`Erro ao buscar donativos físicos de ${m.key}`, err);
        }

        // 2. Donativos online recebidos via donate.jw.org
        try {
          const jwDocRef = doc(firestore, "users", targetUserId, "jwDonate", m.key);
          const jwSnap = await getDoc(jwDocRef);
          if (jwSnap.exists()) {
            const jwData = jwSnap.data();
            const monthlyAmount = typeof jwData.monthlyAmount === "number" ? jwData.monthlyAmount : 0;
            jwDonateAmount += monthlyAmount;
          }
        } catch (err) {
          console.warn(`Erro ao buscar donate.jw.org de ${m.key}`, err);
        }

        // 3. Transferências eletrônicas (soma mensal de PIX / transferência direta na conta)
        try {
          const transferDocRef = doc(firestore, "users", targetUserId, "electronicTransfers", m.key);
          const tSnap = await getDoc(transferDocRef);
          if (tSnap.exists()) {
            const tData = tSnap.data();
            const val = typeof tData.monthlyAmount === "number" ? tData.monthlyAmount : 0;
            electronicTransfersAmount += val;
          }
        } catch (err) {
          console.warn(`Erro ao buscar transferências eletrônicas de ${m.key}`, err);
        }

        const totalMonthDonations = boxCongAmount + jwDonateAmount + electronicTransfersAmount;

        if (
          totalMonthDonations > 0 ||
          boxCongAmount > 0 ||
          jwDonateAmount > 0 ||
          electronicTransfersAmount > 0
        ) {
          newDonations[m.key] = handleBankInputFormat(totalMonthDonations);
          newDetails[m.key] = {
            box: boxCongAmount,
            donate: jwDonateAmount,
            transfers: electronicTransfersAmount,
            total: totalMonthDonations,
          };
          countFound++;
        }
      }

      setDonations(newDonations);
      setDonationDetails(newDetails);
      toast({
        title: "Donativos importados com sucesso!",
        description: `${countFound} mês(es) preenchidos (Caixa + donate.jw.org + Transferências Eletrônicas).`,
      });
    } catch (error) {
      console.error("Erro ao puxar donativos:", error);
      toast({
        title: "Erro ao importar",
        description: "Não foi possível carregar os donativos deste período.",
        variant: "destructive",
      });
    } finally {
      setIsPullingDonations(false);
    }
  };

  // Cálculos matemáticos
  const totalExpensesRaw = months.reduce(
    (acc, m) => acc + parseCurrencyToNumber(expenses[m.key]),
    0
  );
  const totalDonationsRaw = months.reduce(
    (acc, m) => acc + parseCurrencyToNumber(donations[m.key]),
    0
  );
  const avgDonations = totalDonationsRaw / 12;

  const d1 = parseCurrencyToNumber(deductions.d1);
  const d2 = parseCurrencyToNumber(deductions.d2);
  const d3 = parseCurrencyToNumber(deductions.d3);
  const totalDeductions = d1 + d2 + d3;

  // Valor A = Despesas dos 12 meses - deduções específicas
  const A = Math.max(0, totalExpensesRaw - totalDeductions);

  // Funções para manipular a lista de ajustes
  const handleAddAdjustment = () => {
    setAdjustmentList((prev) => [
      ...prev,
      { id: Date.now().toString(), description: "", amount: "", type: "+" },
    ]);
  };

  const handleRemoveAdjustment = (id: string) => {
    setAdjustmentList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateAdjustment = (
    id: string,
    field: keyof AdjustmentItem,
    value: string
  ) => {
    setAdjustmentList((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      )
    );
  };

  // Valor B = Soma algébrica dos ajustes previstos (+ aumentos, - reduções)
  const B = adjustmentList.reduce((acc, curr) => {
    const val = parseCurrencyToNumber(curr.amount);
    if (isNaN(val)) return acc;
    return curr.type === "-" ? acc - val : acc + val;
  }, 0);

  // Valor C = Média das despesas mensais previstas
  const C = Math.max(0, (A + B) / 12);

  // Limites mínimos e máximos (2x a 3x o Valor C)
  const minLimit = C * 2;
  const maxLimit = C * 3;

  const parsedApproved = parseCurrencyToNumber(approvedAmount);
  const isApprovedValid =
    parsedApproved > 0 &&
    parsedApproved >= minLimit - 0.01 &&
    parsedApproved <= maxLimit + 0.01;

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val || 0);

  const { settings } = useUserSettings(targetUserId);

  const rawCongregation = settings?.congregationName?.trim();
  const congregationNameDisplay = rawCongregation
    ? (rawCongregation.toLowerCase().startsWith("congregação")
        ? rawCongregation
        : `Congregação ${rawCongregation}`)
    : (settings?.workMode === "team" ? "Congregação" : "");

  const handleGeneratePdf = () => {
    generateAndDownloadLimitBalancePdf({
      referenceYear,
      approvalDate,
      approvedAmount: parsedApproved,
      startMonth,
      months,
      expenses,
      donations,
      donationDetails,
      deductions,
      adjustmentList,
      serviceCommitteeNotes,
      congregationName: settings?.congregationName,
      secretaryName: settings?.secretaryName,
      accountsServantName: settings?.accountsServantName,
    });
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex-1 bg-background pb-12 print:bg-white print:pb-0">
      {/* Header Não Imprimível */}
      <header className="fixed top-0 left-0 right-0 bg-white border-b z-[60] shadow-sm print:hidden">
        <div className="px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <SidebarTrigger className="text-primary hover:bg-primary/5 shrink-0">
              <Menu className="h-6 w-6" />
            </SidebarTrigger>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative h-9 w-9 overflow-hidden rounded-xl shrink-0 bg-primary/10 flex items-center justify-center text-primary">
                <Scale className="h-5 w-5" />
              </div>
              <div className="flex flex-col justify-center min-w-0">
                <h1 className="text-base sm:text-xl font-headline font-bold text-primary tracking-tight leading-none truncate">
                  Saldo Limite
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
            <Button
              onClick={handleGeneratePdf}
              size="sm"
              className="h-9 px-3 text-xs font-semibold shadow-sm bg-primary hover:bg-primary/90 text-white gap-1.5 rounded-xl"
              title="Gerar e baixar PDF do Formulário S-27b"
            >
              <FileDown className="h-4 w-4" />
              <span className="hidden sm:inline">Gerar PDF do Formulário</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-20 print:pt-0">
        {/* Banner de Ajuda e Acesso ao Guia Completo */}
        <div className="mb-6 print:hidden">
          <GuideModal />
        </div>

        {/* Abas de Navegação */}
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="space-y-6 print:hidden"
        >
          <TabsList className="grid grid-cols-2 sm:grid-cols-4 w-full h-auto p-1.5 bg-slate-100 rounded-xl gap-1.5">
            <TabsTrigger
              value="passo1"
              className="w-full px-2 py-2.5 text-xs sm:text-sm font-medium rounded-lg data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              1. Despesas (A)
            </TabsTrigger>
            <TabsTrigger
              value="passo2"
              className="w-full px-2 py-2.5 text-xs sm:text-sm font-medium rounded-lg data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              2. Ajustes (B)
            </TabsTrigger>
            <TabsTrigger
              value="passo3"
              className="w-full px-2 py-2.5 text-xs sm:text-sm font-medium rounded-lg data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              3. Média e Faixa (C)
            </TabsTrigger>
            <TabsTrigger
              value="passo4"
              className="w-full px-2 py-2.5 text-xs sm:text-sm font-medium rounded-lg data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:shadow-sm flex items-center justify-center gap-1"
            >
              <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-emerald-600 shrink-0" />
              <span className="sm:hidden">4. Formulário</span>
              <span className="hidden sm:inline">4. Formulário de Registro</span>
            </TabsTrigger>
          </TabsList>

          {/* ===================== PASSO 1: VALOR A ===================== */}
          <TabsContent value="passo1" className="space-y-6">
            <Card className="border-sky-200 bg-sky-50/60 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-bold text-sky-950 flex items-center gap-2">
                  <FileText className="text-sky-700 h-5 w-5" />
                  Etapa 1 — Calcular as despesas regulares do último ano (Valor A)
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-sky-900 leading-relaxed space-y-2">
                <p>
                  É necessário somar todas as despesas dos últimos 12 meses que
                  aparecem no <strong>Relatório Mensal de Contas da Congregação (S-30)</strong>.
                </p>
                <div className="bg-white/80 p-3 rounded-md border border-sky-200">
                  <p className="font-semibold text-sky-950 mb-1">
                    Mas atenção: alguns valores precisam ser descontados dessa soma:
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
                    <li>
                      <strong>Donativos extras para a obra mundial:</strong> feitos com fundos que sobraram na conta da congregação.
                    </li>
                    <li>
                      <strong>Transferências à Comissão do Salão:</strong> somente a quantia que ultrapassou o valor mensal previsto no acordo entre as congregações.
                    </li>
                    <li>
                      <strong>Grandes despesas previstas:</strong> pagamentos listados e aprovados previamente nessa seção do S-30.
                    </li>
                  </ul>
                </div>
                <p className="text-xs text-sky-800">
                  <em>Objetivo:</em> Descobrir quanto a congregação realmente gasta para funcionar normalmente no dia a dia.
                </p>
              </CardContent>
            </Card>

            {/* Configuração do Mês Inicial */}
            <Card className="shadow-sm border-slate-200">
              <CardHeader className="pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base font-semibold">
                        Despesas e Donativos dos Últimos 12 Meses
                      </CardTitle>
                      {months.length > 0 && (
                        <span className="text-[11px] font-bold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-full capitalize">
                          {months[0].label} a {months[11].label}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Mostrando automaticamente os últimos 12 meses fechados até o mês anterior ({months[11]?.label}), totalizando 12 meses.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handlePullDonationsAutomatically}
                      disabled={isPullingDonations}
                      className="w-full sm:w-auto border-indigo-300 text-indigo-700 hover:bg-indigo-50 shadow-sm gap-1.5"
                      title="Puxar automaticamente os donativos da congregação do Painel Geral + donate.jw.org + Transferências Eletrônicas para cada um dos 12 meses"
                    >
                      {isPullingDonations ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                          <span>Puxando Donativos...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4 text-indigo-600" />
                          <span>Puxar Donativos Automaticamente</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {months.map((m, i) => (
                    <div
                      key={m.key}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 shadow-xs"
                    >
                      <div className="flex items-center justify-between border-b pb-1 text-xs font-semibold text-slate-700">
                        <span className="capitalize">{m.label}</span>
                        <span className="text-[10px] text-muted-foreground font-normal">
                          Mês {i + 1} de 12
                        </span>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-slate-600">
                          Total Despesas (S-30)
                        </Label>
                        <Input
                          type="text"
                          inputMode="numeric"
                          value={expenses[m.key] ? (expenses[m.key].includes(",") ? expenses[m.key] : handleBankInputFormat(expenses[m.key])) : ""}
                          onChange={(e) =>
                            setExpenses((prev) => ({
                              ...prev,
                              [m.key]: handleBankInputFormat(e.target.value),
                            }))
                          }
                          placeholder="0,00"
                          className="h-9 text-sm font-medium"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <Label className="text-[11px] text-muted-foreground">
                            Donativos congregação
                          </Label>
                          {donations[m.key] && (
                            <span className="text-[10px] text-emerald-600 font-semibold">
                              ✓ preenchido
                            </span>
                          )}
                        </div>

                        {/* Detalhamento: caixa de donativos + donate + transf. eletrônicas = total */}
                        {donationDetails[m.key] && (
                          <div className="p-1.5 bg-indigo-50/70 border border-indigo-200/80 rounded text-[10px] text-indigo-900 leading-tight">
                            <span className="text-slate-500 font-medium">Caixa:</span>{" "}
                            <span className="font-semibold text-slate-700">
                              {formatCurrency(donationDetails[m.key].box)}
                            </span>
                            {" + "}
                            <span className="text-slate-500 font-medium">Donate:</span>{" "}
                            <span className="font-semibold text-slate-700">
                              {formatCurrency(donationDetails[m.key].donate)}
                            </span>
                            {" + "}
                            <span className="text-slate-500 font-medium">Transf.:</span>{" "}
                            <span className="font-semibold text-teal-800">
                              {formatCurrency(donationDetails[m.key].transfers ?? 0)}
                            </span>
                            {" = "}
                            <span className="font-bold text-indigo-950">
                              {formatCurrency(donationDetails[m.key].total)}
                            </span>
                          </div>
                        )}

                        <div className="relative">
                          <Input
                            type="text"
                            inputMode="numeric"
                            value={donations[m.key] ? (donations[m.key].includes(",") ? donations[m.key] : handleBankInputFormat(donations[m.key])) : ""}
                            onChange={(e) => {
                              if (donationDetails[m.key]) return;
                              const val = handleBankInputFormat(e.target.value);
                              setDonations((prev) => ({
                                ...prev,
                                [m.key]: val,
                              }));
                            }}
                            disabled={Boolean(donationDetails[m.key])}
                            readOnly={Boolean(donationDetails[m.key])}
                            title={
                              donationDetails[m.key]
                                ? "Valor puxado automaticamente (bloqueado para edição manual)"
                                : undefined
                            }
                            placeholder="0,00"
                            className={
                              donationDetails[m.key]
                                ? "h-8 text-xs font-medium pr-7 bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed disabled:opacity-100"
                                : "h-8 text-xs text-slate-800 font-medium"
                            }
                          />
                          {donationDetails[m.key] && (
                            <Lock className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Resumo da Soma Bruta */}
                <div className="p-4 bg-slate-100 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border border-slate-200">
                  <div>
                    <span className="text-xs uppercase tracking-wider text-slate-500 font-bold">
                      Soma Bruta das Despesas dos 12 meses
                    </span>
                    <p className="text-xl font-bold text-slate-900">
                      {formatCurrency(totalExpensesRaw)}
                    </p>
                  </div>
                  {totalDonationsRaw > 0 && (
                    <div className="text-left sm:text-right">
                      <span className="text-xs text-slate-500 font-medium">
                        Total donativos: {formatCurrency(totalDonationsRaw)} | Média mensal:
                      </span>
                      <p className="text-base font-semibold text-slate-700">
                        {formatCurrency(avgDonations)}
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Deduções aplicáveis ao Valor A */}
            <Card className="shadow-sm border-slate-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold text-slate-800 uppercase tracking-wide">
                  Deduções Específicas do S-27b (Parágrafo 8)
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Subtraia apenas os valores que estiverem incluídos na soma acima
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5 p-3 bg-white border rounded-lg">
                    <Label className="text-xs font-semibold text-slate-800">
                      1. Donativo Obra Mundial
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Apenas fundos que sobraram na conta
                    </p>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={deductions.d1 ? (deductions.d1.includes(",") ? deductions.d1 : handleBankInputFormat(deductions.d1)) : ""}
                      onChange={(e) =>
                        setDeductions((p) => ({ ...p, d1: handleBankInputFormat(e.target.value) }))
                      }
                      placeholder="0,00"
                    />
                  </div>

                  <div className="space-y-1.5 p-3 bg-white border rounded-lg">
                    <Label className="text-xs font-semibold text-slate-800">
                      2. Excedente Comissão do Salão
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Valor além do acordo mensal
                    </p>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={deductions.d2 ? (deductions.d2.includes(",") ? deductions.d2 : handleBankInputFormat(deductions.d2)) : ""}
                      onChange={(e) =>
                        setDeductions((p) => ({ ...p, d2: handleBankInputFormat(e.target.value) }))
                      }
                      placeholder="0,00"
                    />
                  </div>

                  <div className="space-y-1.5 p-3 bg-white border rounded-lg">
                    <Label className="text-xs font-semibold text-slate-800">
                      3. Grandes Despesas Previstas
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Pagas e listadas no S-30
                    </p>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={deductions.d3 ? (deductions.d3.includes(",") ? deductions.d3 : handleBankInputFormat(deductions.d3)) : ""}
                      onChange={(e) =>
                        setDeductions((p) => ({ ...p, d3: handleBankInputFormat(e.target.value) }))
                      }
                      placeholder="0,00"
                    />
                  </div>
                </div>

                {/* Subtotal Valor A */}
                <div className="p-4 bg-sky-50 border border-sky-200 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-sky-800 uppercase tracking-wide">
                      Resultado do Valor A (Despesas Regulares Líquidas)
                    </span>
                    <p className="text-xs text-sky-700">
                      Soma bruta ({formatCurrency(totalExpensesRaw)}) − Deduções ({formatCurrency(totalDeductions)})
                    </p>
                  </div>
                  <div className="text-2xl font-black text-sky-950">
                    {formatCurrency(A)}
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    onClick={() => setActiveTab("passo2")}
                    className="w-full sm:w-auto gap-2 shadow-sm"
                  >
                    Avançar para Passo 2 (Ajustes) <ChevronRight size={16} />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ===================== PASSO 2: VALOR B ===================== */}
          <TabsContent value="passo2" className="space-y-6">
            <Card className="border-amber-200 bg-amber-50/60 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-bold text-amber-950 flex items-center gap-2">
                  <TrendingUp className="text-amber-700 h-5 w-5" />
                  Etapa 2 — Calcular os ajustes para o próximo ano (Valor B)
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-amber-900 leading-relaxed space-y-2">
                <p>
                  É preciso considerar se haverá aumento ou redução nas despesas
                  regulares de funcionamento para o próximo ano.
                </p>
                <div className="bg-white/80 p-3 rounded-md border border-amber-200 text-xs text-slate-700 space-y-1">
                  <p className="font-semibold text-amber-950">Exemplos práticos:</p>
                  <ul className="list-disc pl-5 space-y-0.5">
                    <li>A conta de energia deve aumentar R$ 100 por mês (Ex: +R$ 1.200 no ano).</li>
                    <li>O plano de internet foi reajustado.</li>
                    <li>Uma despesa mensal deixará de existir (valor entra subtraindo/negativo).</li>
                    <li>Ajustes devido à inflação ou desvalorização da moeda no país.</li>
                  </ul>
                </div>
                <p className="text-xs text-amber-800">
                  <em>Lembrete:</em> Não inclua grandes compras futuras aqui; estas devem ir para a seção "Grandes despesas previstas" no S-30.
                </p>
              </CardContent>
            </Card>

            <Card className="shadow-sm border-slate-200">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle className="text-base font-semibold">
                      Ajustes Previstos nas Despesas (Valor B)
                    </CardTitle>
                    {months.length > 0 && (
                      <span className="text-[11px] font-bold text-amber-800 bg-amber-100/80 border border-amber-200 px-2 py-0.5 rounded-full capitalize">
                        Base: {months[0].label} a {months[11].label}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Adicione os ajustes previstos com descrição, valor anual e se representa aumento (+) ou redução (-).
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddAdjustment}
                  className="gap-1.5 border-amber-300 text-amber-900 hover:bg-amber-50 shadow-xs"
                >
                  <Plus size={16} /> Adicionar Item de Ajuste
                </Button>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-3">
                  {adjustmentList.map((item, index) => (
                    <div
                      key={item.id}
                      className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row items-start sm:items-center gap-3 shadow-xs"
                    >
                      <div className="flex-1 w-full sm:w-auto space-y-1">
                        <Label className="text-[11px] text-slate-600 font-medium">
                          Descrição do Ajuste #{index + 1}
                        </Label>
                        <Input
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            handleUpdateAdjustment(item.id, "description", e.target.value)
                          }
                          placeholder="Ex: Aumento na energia elétrica, Reajuste de internet..."
                          className="h-9 text-xs"
                        />
                      </div>

                      <div className="w-full sm:w-36 space-y-1">
                        <Label className="text-[11px] text-slate-600 font-medium">
                          Efeito (+ ou -)
                        </Label>
                        <div className="grid grid-cols-2 gap-1 p-0.5 bg-white border rounded-md">
                          <button
                            type="button"
                            onClick={() => handleUpdateAdjustment(item.id, "type", "+")}
                            className={`py-1 text-xs font-bold rounded transition-colors ${
                              item.type === "+"
                                ? "bg-emerald-600 text-white shadow-xs"
                                : "text-slate-600 hover:bg-slate-100"
                            }`}
                            title="Aumento na despesa (+)"
                          >
                            + Aumento
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateAdjustment(item.id, "type", "-")}
                            className={`py-1 text-xs font-bold rounded transition-colors ${
                              item.type === "-"
                                ? "bg-red-600 text-white shadow-xs"
                                : "text-slate-600 hover:bg-slate-100"
                            }`}
                            title="Redução na despesa (-)"
                          >
                            - Redução
                          </button>
                        </div>
                      </div>

                      <div className="w-full sm:w-44 space-y-1">
                        <Label className="text-[11px] text-slate-600 font-medium">
                          Valor Estimado (R$)
                        </Label>
                        <Input
                          type="text"
                          inputMode="numeric"
                          value={item.amount ? (item.amount.includes(",") ? item.amount : handleBankInputFormat(item.amount)) : ""}
                          onChange={(e) =>
                            handleUpdateAdjustment(item.id, "amount", handleBankInputFormat(e.target.value))
                          }
                          placeholder="0,00"
                          className="h-9 text-xs font-semibold"
                        />
                      </div>

                      <div className="sm:self-end pt-1 sm:pt-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveAdjustment(item.id)}
                          disabled={adjustmentList.length <= 1 && !item.amount && !item.description}
                          className="h-9 w-9 p-0 text-slate-400 hover:text-red-600 hover:bg-red-50"
                          title="Remover este ajuste"
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-amber-800 uppercase tracking-wide">
                      Resultado Consolidado do Valor B
                    </span>
                    <p className="text-xs text-amber-700">
                      Soma algébrica de todos os aumentos (+) e reduções (-) para o próximo ano
                    </p>
                  </div>
                  <div
                    className={`text-2xl font-black ${
                      B >= 0 ? "text-amber-950" : "text-emerald-800"
                    }`}
                  >
                    {B >= 0 ? `+${formatCurrency(B)}` : formatCurrency(B)}
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row justify-between gap-2 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setActiveTab("passo1")}
                    className="w-full sm:w-auto"
                  >
                    Voltar para Passo 1
                  </Button>
                  <Button
                    onClick={() => setActiveTab("passo3")}
                    className="w-full sm:w-auto gap-2 shadow-sm"
                  >
                    Avançar para Passo 3 (Média e Faixa) <ChevronRight size={16} />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ===================== PASSO 3: RESULTADOS ===================== */}
          <TabsContent value="passo3" className="space-y-6">
            <Card className="border-indigo-200 bg-indigo-50/60 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-bold text-indigo-950 flex items-center gap-2">
                  <Calculator className="text-indigo-700 h-5 w-5" />
                  Etapas 3 e 4 — Média Mensal (Valor C) e Faixa do Saldo Limite
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-indigo-900 leading-relaxed space-y-2">
                <p>
                  <strong>Fórmula:</strong> Valor C = (Valor A + Valor B) ÷ 12.
                </p>
                <p>
                  O corpo de anciãos deve escolher um valor entre{" "}
                  <strong>duas e três vezes o Valor C</strong> para ser o saldo
                  limite da congregação.
                </p>
              </CardContent>
            </Card>

            {/* Painel de Resultados dos Cálculos */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="shadow-xs border-slate-200">
                <CardContent className="pt-6">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Valor A (Despesas Regulares)
                  </span>
                  <div className="text-2xl font-bold text-slate-800 mt-1">
                    {formatCurrency(A)}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 capitalize">
                    12 meses fechados ({months[0]?.label} a {months[11]?.label})
                  </p>
                </CardContent>
              </Card>

              <Card className="shadow-xs border-slate-200">
                <CardContent className="pt-6">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Valor B (Ajustes Previstos)
                  </span>
                  <div className="text-2xl font-bold text-slate-800 mt-1">
                    {formatCurrency(B)}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Ajuste anual estimado
                  </p>
                </CardContent>
              </Card>

              <Card className="shadow-xs border-indigo-200 bg-indigo-50/50">
                <CardContent className="pt-6">
                  <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
                    Valor C (Média Mensal Prevista)
                  </span>
                  <div className="text-2xl font-black text-indigo-950 mt-1">
                    {formatCurrency(C)}
                  </div>
                  <p className="text-xs text-indigo-700 mt-1">
                    (Valor A + Valor B) ÷ 12
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Cartão de Destaque da Faixa de Decisão dos Anciãos */}
            <Card className="border-2 border-emerald-300 bg-emerald-50/40 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold text-emerald-950 flex items-center justify-between">
                  <span>Faixa Recomendada para o Saldo Limite</span>
                  <span className="text-xs font-normal text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full border border-emerald-200">
                    2× a 3× o Valor C
                  </span>
                </CardTitle>
                <p className="text-xs text-emerald-800">
                  O corpo de anciãos deve selecionar um valor dentro desta faixa para aprovação.
                </p>
              </CardHeader>
              <CardContent className="space-y-6 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-white border border-emerald-200 rounded-lg text-center shadow-xs">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Limite Mínimo (2× C)
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-slate-800 mt-1">
                      {formatCurrency(minLimit)}
                    </div>
                  </div>

                  <div className="p-4 bg-white border border-emerald-200 rounded-lg text-center shadow-xs">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Limite Máximo (3× C)
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-slate-800 mt-1">
                      {formatCurrency(maxLimit)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row justify-between items-stretch sm:items-center gap-2 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setActiveTab("passo2")}
                    className="w-full sm:w-auto"
                  >
                    Voltar para Passo 2
                  </Button>
                  <Button
                    onClick={() => setActiveTab("passo4")}
                    className="w-full sm:w-auto gap-2 bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm"
                  >
                    Ir para o Formulário de Registro e Aprovação{" "}
                    <ChevronRight size={16} />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ===================== PASSO 4: FORMULÁRIO DE REGISTRO ===================== */}
          <TabsContent value="passo4" className="space-y-6">
            <Card className="border-slate-300 shadow-md">
              <CardHeader className="border-b bg-slate-50/80 pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-lg font-bold text-slate-900">
                        Registro de Aprovação Permanente do Saldo Limite
                      </CardTitle>
                      {months.length > 0 && (
                        <span className="text-[11px] font-bold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-full capitalize">
                          {months[0].label} a {months[11].label}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Documento a ser assinado pela Comissão de Serviço e mantido na pasta de aprovações permanentes (S-27b parágrafo 8)
                    </p>
                  </div>
                  <Button
                    onClick={handleGeneratePdf}
                    size="sm"
                    className="w-full sm:w-auto gap-1.5 shadow-sm bg-primary hover:bg-primary/90 text-white font-medium shrink-0"
                  >
                    <FileDown size={16} /> Gerar PDF do Formulário
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="pt-6 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Ano de Referência / Exercício
                    </Label>
                    <Input
                      type="text"
                      value={referenceYear}
                      onChange={(e) => setReferenceYear(e.target.value)}
                      placeholder="Ex: 2026/2027"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Data da Reunião dos Anciãos
                    </Label>
                    <Input
                      type="date"
                      value={approvalDate}
                      onChange={(e) => setApprovalDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-emerald-800">
                      Valor do Saldo Limite Aprovado (R$)
                    </Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={approvedAmount ? (approvedAmount.includes(",") ? approvedAmount : handleBankInputFormat(approvedAmount)) : ""}
                      onChange={(e) => setApprovedAmount(handleBankInputFormat(e.target.value))}
                      placeholder="0,00"
                      className="font-bold text-base"
                    />
                  </div>
                </div>

                {/* Validação de conformidade */}
                {parsedApproved > 0 && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                      isApprovedValid
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : "bg-amber-50 border-amber-200 text-amber-900"
                    }`}
                  >
                    {isApprovedValid ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>
                          <strong>Conforme:</strong> O valor de{" "}
                          {formatCurrency(parsedApproved)} está perfeitamente dentro
                          da faixa aprovada ({formatCurrency(minLimit)} a{" "}
                          {formatCurrency(maxLimit)}).
                        </span>
                      </>
                    ) : (
                      <>
                        <Info className="h-4 w-4 text-amber-600 shrink-0" />
                        <span>
                          <strong>Atenção:</strong> O valor informado (
                          {formatCurrency(parsedApproved)}) está fora da faixa de 2x
                          a 3x o Valor C ({formatCurrency(minLimit)} a{" "}
                          {formatCurrency(maxLimit)}). Verifiquem a justificativa
                          conforme o parágrafo 8 do S-27b.
                        </span>
                      </>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label className="text-xs font-semibold">
                    Observações e Justificativas da Comissão de Serviço / Corpo de Anciãos
                  </Label>
                  <textarea
                    rows={3}
                    value={serviceCommitteeNotes}
                    onChange={(e) => setServiceCommitteeNotes(e.target.value)}
                    placeholder="Registre decisões sobre manutenções previstas, ajustes aprovados, etc."
                    className="w-full text-xs p-3 border rounded-md shadow-xs focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* ===================== FICHA DE IMPRESSÃO / FORMULÁRIO COMPLETO ===================== */}
        <div className="mt-8 p-4 sm:p-6 bg-white border border-slate-200 rounded-lg shadow-sm print:m-0 print:border-none print:shadow-none print:p-0">
          <div className="border-b pb-4 mb-4 text-center">
            <h2 className="text-lg sm:text-xl font-bold uppercase tracking-wider text-slate-900">
              Cálculo e Registro do Saldo Limite da Congregação
            </h2>
            <p className="text-xs text-slate-600">
              Instruções para as contas da congregação (S-27b — Parágrafos 8 a 10)
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-6 p-3 bg-slate-50 border rounded">
            <div>
              <span className="text-slate-500 font-medium">Ano/Período:</span>
              <p className="font-bold text-slate-900">{referenceYear || "—"}</p>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Data da Aprovação:</span>
              <p className="font-bold text-slate-900">
                {approvalDate ? format(new Date(approvalDate + "T12:00:00"), "dd/MM/yyyy") : "—"}
              </p>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Faixa Calculada:</span>
              <p className="font-bold text-slate-900">
                {formatCurrency(minLimit)} a {formatCurrency(maxLimit)}
              </p>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Valor Aprovado:</span>
              <p className="font-bold text-emerald-800 text-sm">
                {parsedApproved > 0 ? formatCurrency(parsedApproved) : "Pendente"}
              </p>
            </div>
          </div>

          {/* Tabela de Memória de Cálculo dos 12 meses */}
          <div className="mb-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 mb-2">
              1. Memória de Cálculo — Despesas dos Últimos 12 Meses Fechados ({months[0]?.label} a {months[11]?.label} • S-30)
            </h3>

            {/* Cards no celular (não impresso) */}
            <div className="space-y-2 md:hidden print:hidden">
              {months.map((m) => (
                <div key={m.key} className="p-2.5 border rounded-lg bg-slate-50/70 text-xs space-y-1.5">
                  <div className="flex items-center justify-between font-bold text-slate-900 border-b border-slate-200 pb-1">
                    <span className="capitalize">{m.label}</span>
                    <span>
                      Desp.: {expenses[m.key] ? formatCurrency(parseCurrencyToNumber(expenses[m.key])) : "R$ 0,00"}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-700 flex flex-wrap justify-between gap-1">
                    <span className="text-slate-500 font-medium">Donativos:</span>
                    {donationDetails[m.key] ? (
                      <span className="text-right leading-tight">
                        Caixa: {formatCurrency(donationDetails[m.key].box)} + Donate:{" "}
                        {formatCurrency(donationDetails[m.key].donate)} + Transf.:{" "}
                        {formatCurrency(donationDetails[m.key].transfers ?? 0)} ={" "}
                        <strong className="text-slate-900">
                          {formatCurrency(donationDetails[m.key].total)}
                        </strong>
                      </span>
                    ) : (
                      <span className="font-semibold">
                        {donations[m.key] ? formatCurrency(parseCurrencyToNumber(donations[m.key])) : "—"}
                      </span>
                    )}
                  </div>
                </div>
              ))}
              <div className="p-3 border rounded-lg bg-slate-100 text-xs font-bold flex items-center justify-between">
                <span>Total 12 Meses</span>
                <div className="text-right">
                  <div>Desp.: {formatCurrency(totalExpensesRaw)}</div>
                  <div className="text-slate-700 font-semibold">Donat.: {formatCurrency(totalDonationsRaw)}</div>
                </div>
              </div>
            </div>

            {/* Tabela no desktop e impressão */}
            <div className="hidden md:block print:block overflow-x-auto">
              <table className="w-full text-xs border border-collapse text-left">
                <thead>
                  <tr className="bg-slate-100 border-b">
                    <th className="p-2 border">Mês/Ano</th>
                    <th className="p-2 border text-right">Total Despesas (S-30)</th>
                    <th className="p-2 border text-right">Donativos Recebidos</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.key} className="border-b hover:bg-slate-50/50">
                      <td className="p-2 border font-medium capitalize">{m.label}</td>
                      <td className="p-2 border text-right">
                        {expenses[m.key] ? formatCurrency(parseCurrencyToNumber(expenses[m.key])) : "R$ 0,00"}
                      </td>
                      <td className="p-2 border text-right text-slate-700">
                        {donationDetails[m.key] ? (
                          <div className="text-[11px] leading-tight">
                            <span className="text-slate-500">Caixa: {formatCurrency(donationDetails[m.key].box)}</span>
                            {" + "}
                            <span className="text-slate-500">Donate: {formatCurrency(donationDetails[m.key].donate)}</span>
                            {" + "}
                            <span className="text-slate-500">Transf.: {formatCurrency(donationDetails[m.key].transfers ?? 0)}</span>
                            {" = "}
                            <span className="font-bold text-slate-900">{formatCurrency(donationDetails[m.key].total)}</span>
                          </div>
                        ) : donations[m.key] ? (
                          formatCurrency(parseCurrencyToNumber(donations[m.key]))
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold border-t-2">
                    <td className="p-2 border">Total Bruto dos 12 Meses:</td>
                    <td className="p-2 border text-right text-slate-900">
                      {formatCurrency(totalExpensesRaw)}
                    </td>
                    <td className="p-2 border text-right text-slate-700">
                      {formatCurrency(totalDonationsRaw)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Resumo das Etapas A, B e C */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 text-xs">
            <div className="p-3 border rounded space-y-2 bg-slate-50/50">
              <h4 className="font-bold text-slate-800 uppercase tracking-wide">
                Deduções do Valor A
              </h4>
              {d1 > 0 && (
                <div className="flex justify-between py-1 border-b">
                  <span>(-) Donativo Obra Mundial (excedente):</span>
                  <span className="font-semibold">{formatCurrency(d1)}</span>
                </div>
              )}
              {d2 > 0 && (
                <div className="flex justify-between py-1 border-b">
                  <span>(-) Excedente Comissão do Salão:</span>
                  <span className="font-semibold">{formatCurrency(d2)}</span>
                </div>
              )}
              {d3 > 0 && (
                <div className="flex justify-between py-1 border-b">
                  <span>(-) Grandes Despesas Previstas pagas:</span>
                  <span className="font-semibold">{formatCurrency(d3)}</span>
                </div>
              )}
              <div className="flex justify-between py-1 font-bold text-slate-900">
                <span>Valor A (Despesas Regulares):</span>
                <span>{formatCurrency(A)}</span>
              </div>
            </div>

            <div className="p-3 border rounded space-y-2 bg-slate-50/50">
              <h4 className="font-bold text-slate-800 uppercase tracking-wide">
                Ajustes e Média (Valores B e C)
              </h4>
              <div className="flex justify-between py-1 border-b">
                <span>Valor B (Ajustes para próximo ano):</span>
                <span className="font-semibold">
                  {B >= 0 ? `+${formatCurrency(B)}` : formatCurrency(B)}
                </span>
              </div>
              {/* Discriminação de cada item de ajuste */}
              {adjustmentList.filter(a => a.description || parseCurrencyToNumber(a.amount) > 0).length > 0 && (
                <div className="py-1 border-b space-y-1 text-[11px] text-slate-600">
                  <span className="font-medium text-slate-500">Itens discriminados:</span>
                  {adjustmentList
                    .filter(a => a.description || parseCurrencyToNumber(a.amount) > 0)
                    .map((item, idx) => (
                      <div key={item.id || idx} className="flex justify-between pl-2">
                        <span>
                          {item.type} {item.description || "Ajuste sem descrição"}
                        </span>
                        <span className="font-mono">
                          {item.type} {formatCurrency(parseCurrencyToNumber(item.amount))}
                        </span>
                      </div>
                    ))}
                </div>
              )}
              <div className="flex justify-between py-1 border-b">
                <span>Total Ajustado (Valor A + B):</span>
                <span className="font-semibold">{formatCurrency(A + B)}</span>
              </div>
              <div className="flex justify-between py-1 font-bold text-indigo-900 text-sm">
                <span>Valor C (Média Mensal = Total ÷ 12):</span>
                <span>{formatCurrency(C)}</span>
              </div>
              <div className="flex justify-between py-1 text-slate-600">
                <span>Faixa Aprovável (2× C a 3× C):</span>
                <span className="font-medium">{formatCurrency(minLimit)} a {formatCurrency(maxLimit)}</span>
              </div>
            </div>
          </div>

          {/* Observações da Decisão */}
          {serviceCommitteeNotes && (
            <div className="mb-6 p-3 border rounded text-xs bg-slate-50">
              <h4 className="font-bold text-slate-800 mb-1">Observações da Comissão de Serviço:</h4>
              <p className="text-slate-700 whitespace-pre-wrap">{serviceCommitteeNotes}</p>
            </div>
          )}

          {/* Campo de Assinaturas para Arquivo Permanente */}
          <div className="mt-12 pt-6 border-t">
            <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-6 sm:gap-8 text-center text-xs mb-8">
              <div className="border-t border-slate-400 pt-2">
                <p className="font-semibold text-slate-800">Coordenador do Corpo de Anciãos</p>
                <p className="text-[10px] text-slate-500">Comissão de Serviço</p>
              </div>
              <div className="border-t border-slate-400 pt-2">
                <p className="font-semibold text-slate-800">Secretário</p>
                <p className="text-[10px] text-slate-500">Comissão de Serviço</p>
              </div>
              <div className="border-t border-slate-400 pt-2">
                <p className="font-semibold text-slate-800">Superintendente de Serviço</p>
                <p className="text-[10px] text-slate-500">Comissão de Serviço</p>
              </div>
            </div>
            <p className="text-center text-xs text-slate-500 space-y-1">
              <span>"Um registro do valor aprovado do saldo limite, assinado pela comissão de serviço da congregação, deve ser guardado na pasta de aprovações permanentes."</span>
              <br />
              <span className="italic font-medium">— S-27b, parágrafo 8.</span>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
