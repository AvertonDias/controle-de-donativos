"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore } from "@/firebase";
import { useTeamMembership } from "@/lib/team-store";
import { useUserSettings } from "@/lib/settings-store";
import {
  generateAndOpenAnnualSummaryReport,
  generateAndDownloadAnnualSummaryReport,
} from "@/lib/report-generator";
import { collection, getDocs, doc, getDoc } from "firebase/firestore";
import {
  Menu,
  Globe,
  Users,
  Wallet,
  ChevronLeft,
  ChevronRight,
  Calendar,
  CreditCard,
  Landmark,
  FileDown,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { SidebarTrigger } from "@/components/ui/sidebar";
import Image from "next/image";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from "@/components/ui/table";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface MonthlyTotal {
  month: string;
  worldwideWork: number;
  congregation: number;
  jwDonate: number;
  electronicTransfers: number;
  total: number;
}

export default function AnnualSummaryPage() {
  const router = useRouter();
  const { user, loading: userLoading } = useUser();
  const { effectiveUserId, loading: teamLoading } = useTeamMembership(user?.uid);
  const { settings } = useUserSettings(!teamLoading ? (effectiveUserId || user?.uid) : undefined);
  const firestore = useFirestore();
  const [year, setYear] = React.useState(new Date().getFullYear());
  const [data, setData] = React.useState<MonthlyTotal[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [isPopoverOpen, setIsPopoverOpen] = React.useState(false);

  // Lista de anos para o seletor (2020 até 2030)
  const availableYears = React.useMemo(() => {
    const list = [];
    for (let i = 2020; i <= 2030; i++) {
      list.push(i);
    }
    return list;
  }, []);

  React.useEffect(() => {
    if (!userLoading && !user) {
      router.push("/login");
    }
  }, [user, userLoading, router]);

  React.useEffect(() => {
    if (userLoading || teamLoading) return;

    const targetId = effectiveUserId || user?.uid;
    if (!targetId || !firestore) {
      setLoading(false);
      return;
    }

    const fetchAnnualData = async () => {
      setLoading(true);
      const yearStr = year.toString();
      const monthsData: MonthlyTotal[] = [];

      try {
        for (let m = 1; m <= 12; m++) {
          const monthStr = m.toString().padStart(2, "0");
          const docId = `${yearStr}-${monthStr}`;

          // 1. Donativos físicos da caixa (Obra Mundial e Congregação)
          let worldwide = 0;
          let congregation = 0;

          try {
            const entriesRef = collection(
              firestore,
              "users",
              targetId,
              "donations",
              yearStr,
              "months",
              monthStr,
              "entries"
            );
            const snapshot = await getDocs(entriesRef);
            snapshot.forEach((docSnap) => {
              const entry = docSnap.data();
              worldwide += entry.worldwideWork || 0;
              congregation += entry.congregation || 0;
            });
          } catch (err) {
            console.warn(`Erro ao buscar donativos da caixa de ${monthStr}/${yearStr}`, err);
          }

          // 2. Entradas do donate.jw.org
          let jwAmount = 0;
          try {
            const jwDocRef = doc(firestore, "users", targetId, "jwDonate", docId);
            const jwSnap = await getDoc(jwDocRef);
            if (jwSnap.exists()) {
              const jwData = jwSnap.data();
              jwAmount = typeof jwData.monthlyAmount === "number" ? jwData.monthlyAmount : 0;
            }
          } catch (err) {
            console.warn(`Erro ao buscar donate.jw.org de ${docId}`, err);
          }

          // 3. Transferências Eletrônicas (soma mensal via PIX / Transferência direta em conta)
          let electronicTransfers = 0;
          try {
            const transferDocRef = doc(firestore, "users", targetId, "electronicTransfers", docId);
            const tSnap = await getDoc(transferDocRef);
            if (tSnap.exists()) {
              const tData = tSnap.data();
              electronicTransfers = typeof tData.monthlyAmount === "number" ? tData.monthlyAmount : 0;
            }
          } catch (err) {
            console.warn(`Erro ao buscar transferências eletrônicas de ${docId}`, err);
          }

          monthsData.push({
            month: monthStr,
            worldwideWork: worldwide,
            congregation: congregation,
            jwDonate: jwAmount,
            electronicTransfers,
            total: worldwide + congregation + jwAmount + electronicTransfers,
          });
        }
        setData(monthsData);
      } catch (error) {
        console.warn("Aviso ao carregar dados anuais:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchAnnualData();
  }, [user, userLoading, teamLoading, effectiveUserId, year, firestore]);

  const annualTotals = React.useMemo(() => {
    return data.reduce(
      (acc, curr) => ({
        worldwideWork: acc.worldwideWork + curr.worldwideWork,
        congregation: acc.congregation + curr.congregation,
        jwDonate: acc.jwDonate + curr.jwDonate,
        electronicTransfers: acc.electronicTransfers + curr.electronicTransfers,
        total: acc.total + curr.total,
      }),
      { worldwideWork: 0, congregation: 0, jwDonate: 0, electronicTransfers: 0, total: 0 }
    );
  }, [data]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const buildPdfRows = () =>
    data.map((m) => ({
      monthLabel: format(new Date(year, parseInt(m.month, 10) - 1, 1), "MMMM", { locale: ptBR }),
      worldwideWork: m.worldwideWork,
      congregation: m.congregation,
      jwDonate: m.jwDonate,
      electronicTransfers: m.electronicTransfers,
      total: m.total,
    }));

  const handleOpenReport = () => {
    generateAndOpenAnnualSummaryReport(buildPdfRows(), year, settings);
  };

  const handleDownloadReport = () => {
    generateAndDownloadAnnualSummaryReport(buildPdfRows(), year, settings);
  };

  if (userLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary font-headline text-xl">
          Consolidando dados anuais...
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 pb-12 bg-background">
      <header className="fixed top-0 left-0 right-0 bg-white border-b z-[60] shadow-sm">
        <div className="px-4 h-16 flex items-center justify-start gap-4">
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
              Resumo Anual
            </h1>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-16 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center bg-white p-1 rounded-xl border shadow-sm w-fit">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => setYear(year - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  className="px-4 flex items-center gap-2 h-9 hover:bg-muted/50"
                >
                  <Calendar className="h-4 w-4 text-primary" />
                  <span className="font-headline font-bold text-lg">
                    Ano de {year}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-48 p-2" align="center">
                <div className="grid grid-cols-2 gap-1">
                  {availableYears.map((y) => (
                    <Button
                      key={y}
                      variant="ghost"
                      size="sm"
                      className={cn(
                        "text-sm font-bold",
                        year === y &&
                          "bg-primary text-white hover:bg-primary hover:text-white"
                      )}
                      onClick={() => {
                        setYear(y);
                        setIsPopoverOpen(false);
                      }}
                    >
                      {y}
                    </Button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => setYear(year + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadReport}
              title={`Baixar relatório anual consolidado de ${year} em PDF`}
              className="h-10 px-3.5 text-xs font-semibold border-primary/20 text-primary hover:bg-primary/10 gap-1.5 rounded-xl shadow-2xs bg-white"
            >
              <FileDown className="h-4 w-4" />
              <span>Baixar PDF</span>
            </Button>
            <Button
              size="sm"
              onClick={handleOpenReport}
              title={`Abrir relatório anual consolidado de ${year} em PDF`}
              className="h-10 px-3.5 text-xs font-semibold bg-primary hover:bg-primary/90 text-white gap-1.5 rounded-xl shadow-2xs"
            >
              <Eye className="h-4 w-4" />
              <span>Abrir Relatório</span>
            </Button>
          </div>
        </div>

        {/* Cartões de Resumo Anual (5 colunas para incluir Donate e Transferências Eletrônicas) */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <Card className="border-none shadow-sm bg-blue-50">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-bold text-blue-600 uppercase tracking-widest flex items-center gap-1.5">
                <Globe className="h-4 w-4 shrink-0" /> Obra Mundial (Caixa)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold font-headline text-blue-900">
                {formatCurrency(annualTotals.worldwideWork)}
              </div>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-indigo-50">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-bold text-indigo-600 uppercase tracking-widest flex items-center gap-1.5">
                <Users className="h-4 w-4 shrink-0" /> Congregação (Caixa)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold font-headline text-indigo-900">
                {formatCurrency(annualTotals.congregation)}
              </div>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-purple-50">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-bold text-purple-600 uppercase tracking-widest flex items-center gap-1.5">
                <CreditCard className="h-4 w-4 shrink-0" /> donate.jw.org
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold font-headline text-purple-900">
                {formatCurrency(annualTotals.jwDonate)}
              </div>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-teal-50">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-bold text-teal-700 uppercase tracking-widest flex items-center gap-1.5">
                <Landmark className="h-4 w-4 shrink-0" /> Transf. Eletrônicas
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold font-headline text-teal-900">
                {formatCurrency(annualTotals.electronicTransfers)}
              </div>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-primary/5 border-primary/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-bold text-primary uppercase tracking-widest flex items-center gap-1.5">
                <Wallet className="h-4 w-4 shrink-0" /> Total Consolidado
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold font-headline text-primary">
                {formatCurrency(annualTotals.total)}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tabela de Detalhamento por Mês */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="font-headline text-2xl text-primary">
              Detalhamento por Mês
            </CardTitle>
            <CardDescription>
              Valores acumulados da Caixa de Donativos, do donate.jw.org e de Transferências Eletrônicas em {year}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Visualização em Cards (Mobile) */}
            <div className="space-y-3 md:hidden">
              {data.map((m) => (
                <div
                  key={m.month}
                  className="p-3.5 rounded-xl border bg-card shadow-2xs space-y-2.5"
                >
                  <div className="flex items-center justify-between border-b pb-2">
                    <span className="font-bold text-sm capitalize text-foreground">
                      {format(
                        new Date(year, parseInt(m.month) - 1, 1),
                        "MMMM",
                        { locale: ptBR }
                      )}
                    </span>
                    <span className="text-sm font-bold text-primary">
                      {formatCurrency(m.total)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] uppercase text-muted-foreground block">
                        Obra Mundial
                      </span>
                      <span className="font-semibold text-foreground">
                        {formatCurrency(m.worldwideWork)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-muted-foreground block">
                        Congregação
                      </span>
                      <span className="font-semibold text-foreground">
                        {formatCurrency(m.congregation)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-purple-700 block">
                        donate.jw.org
                      </span>
                      <span className="font-semibold text-purple-900">
                        {m.jwDonate > 0 ? formatCurrency(m.jwDonate) : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-teal-700 block">
                        Transf. Eletrônicas
                      </span>
                      <span className="font-semibold text-teal-900">
                        {m.electronicTransfers > 0
                          ? formatCurrency(m.electronicTransfers)
                          : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              ))}

              <div className="p-3.5 rounded-xl border-2 border-primary/20 bg-primary/5 flex items-center justify-between">
                <span className="text-sm font-bold text-primary">Total Anual ({year})</span>
                <span className="text-base font-extrabold text-primary">
                  {formatCurrency(annualTotals.total)}
                </span>
              </div>
            </div>

            {/* Visualização em Tabela (Desktop) */}
            <div className="hidden md:block overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-bold whitespace-nowrap">Mês</TableHead>
                    <TableHead className="font-bold whitespace-nowrap">Obra Mundial (Caixa)</TableHead>
                    <TableHead className="font-bold whitespace-nowrap">Congregação (Caixa)</TableHead>
                    <TableHead className="font-bold text-purple-700 whitespace-nowrap">donate.jw.org</TableHead>
                    <TableHead className="font-bold text-teal-700 whitespace-nowrap">Transf. Eletrônicas</TableHead>
                    <TableHead className="text-right font-bold whitespace-nowrap">Total do Mês</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((m) => (
                    <TableRow key={m.month}>
                      <TableCell className="font-medium capitalize whitespace-nowrap">
                        {format(
                          new Date(year, parseInt(m.month) - 1, 1),
                          "MMMM",
                          { locale: ptBR }
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{formatCurrency(m.worldwideWork)}</TableCell>
                      <TableCell className="whitespace-nowrap">{formatCurrency(m.congregation)}</TableCell>
                      <TableCell className="font-medium text-purple-900 whitespace-nowrap">
                        {m.jwDonate > 0 ? formatCurrency(m.jwDonate) : "—"}
                      </TableCell>
                      <TableCell className="font-medium text-teal-900 whitespace-nowrap">
                        {m.electronicTransfers > 0 ? formatCurrency(m.electronicTransfers) : "—"}
                      </TableCell>
                      <TableCell className="text-right font-bold text-primary whitespace-nowrap">
                        {formatCurrency(m.total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow className="font-bold bg-muted/50">
                    <TableCell className="whitespace-nowrap">Total Anual</TableCell>
                    <TableCell className="whitespace-nowrap">{formatCurrency(annualTotals.worldwideWork)}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatCurrency(annualTotals.congregation)}</TableCell>
                    <TableCell className="text-purple-900 whitespace-nowrap">
                      {formatCurrency(annualTotals.jwDonate)}
                    </TableCell>
                    <TableCell className="text-teal-900 whitespace-nowrap">
                      {formatCurrency(annualTotals.electronicTransfers)}
                    </TableCell>
                    <TableCell className="text-right text-primary text-base whitespace-nowrap">
                      {formatCurrency(annualTotals.total)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
