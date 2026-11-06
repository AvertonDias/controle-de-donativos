"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useUser, useFirestore } from "@/firebase";
import { useTeamMembership } from "@/lib/team-store";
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
  total: number;
}

export default function AnnualSummaryPage() {
  const router = useRouter();
  const { user, loading: userLoading } = useUser();
  const { effectiveUserId, loading: teamLoading } = useTeamMembership(user?.uid);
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

          monthsData.push({
            month: monthStr,
            worldwideWork: worldwide,
            congregation: congregation,
            jwDonate: jwAmount,
            total: worldwide + congregation + jwAmount,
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
        total: acc.total + curr.total,
      }),
      { worldwideWork: 0, congregation: 0, jwDonate: 0, total: 0 }
    );
  }, [data]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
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
    <div className="min-h-screen pb-24 bg-background">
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
        <div className="mt-8 flex items-center gap-2">
          <div className="flex items-center bg-white p-1 rounded-xl border shadow-sm">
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
        </div>

        {/* Cartões de Resumo Anual (4 colunas para incluir Donate) */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card className="border-none shadow-sm bg-blue-50">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-bold text-blue-600 uppercase tracking-widest flex items-center gap-1.5">
                <Globe className="h-4 w-4" /> Obra Mundial (Caixa)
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
                <Users className="h-4 w-4" /> Congregação (Caixa)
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
                <CreditCard className="h-4 w-4" /> donate.jw.org
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold font-headline text-purple-900">
                {formatCurrency(annualTotals.jwDonate)}
              </div>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-primary/5 border-primary/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-bold text-primary uppercase tracking-widest flex items-center gap-1.5">
                <Wallet className="h-4 w-4" /> Total Consolidado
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
              Valores acumulados da Caixa de Donativos e do donate.jw.org em {year}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-bold whitespace-nowrap">Mês</TableHead>
                    <TableHead className="font-bold whitespace-nowrap">Obra Mundial (Caixa)</TableHead>
                    <TableHead className="font-bold whitespace-nowrap">Congregação (Caixa)</TableHead>
                    <TableHead className="font-bold text-purple-700 whitespace-nowrap">donate.jw.org</TableHead>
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
