"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@/firebase";
import { useUserSettings } from "@/lib/settings-store";
import { useTeamMembership, getStoredLinkedSecretary, getPendingInvite } from "@/lib/team-store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "motion/react";
import { User, Calendar, ArrowRight, ArrowLeft, Check, Sparkles, ClipboardCheck } from "lucide-react";
import Image from "next/image";

const DAYS_OF_WEEK = [
  { id: 0, label: "Domingo" },
  { id: 1, label: "Segunda-feira" },
  { id: 2, label: "Terça-feira" },
  { id: 3, label: "Quarta-feira" },
  { id: 4, label: "Quinta-feira" },
  { id: 5, label: "Sexta-feira" },
  { id: 6, label: "Sábado" },
];

export default function CompleteRegistrationPage() {
  const router = useRouter();
  const { user, loading: userLoading } = useUser();
  const { isHelper, loading: teamLoading } = useTeamMembership(user?.uid);
  const { settings, updateSettings, loading: settingsLoading } = useUserSettings(user?.uid);
  const { toast } = useToast();

  const [step, setStep] = React.useState(1);
  const [secretaryName, setSecretaryName] = React.useState("");
  const [accountsServantName, setAccountsServantName] = React.useState("");
  const [selectedDays, setSelectedDays] = React.useState<number[]>([4, 6]); // Quinta e Sábado por padrão
  const [isSaving, setIsSaving] = React.useState(false);

  // Se o usuário for ajudante, não deve completar congregação
  React.useEffect(() => {
    if (user) {
      const storedSec = getStoredLinkedSecretary(user.uid);
      const pendingInv = getPendingInvite();
      if (isHelper || (storedSec && storedSec !== user.uid) || (pendingInv && pendingInv !== user.uid)) {
        router.replace("/");
      }
    }
  }, [user, isHelper, router]);

  // Redireciona se não estiver logado
  React.useEffect(() => {
    if (!userLoading && !user) {
      router.push("/login");
    }
  }, [user, userLoading, router]);

  // Se o usuário já tiver as configurações preenchidas, ele pode pular ou ser redirecionado para a home
  // Mas se ele acabou de entrar, permitimos que ele edite/veja aqui.
  React.useEffect(() => {
    if (settings && (settings.secretaryName || settings.accountsServantName)) {
      setSecretaryName(settings.secretaryName || "");
      setAccountsServantName(settings.accountsServantName || "");
      if (settings.meetingDays && settings.meetingDays.length > 0) {
        setSelectedDays(settings.meetingDays);
      }
    }
  }, [settings]);

  const toggleDay = (dayId: number) => {
    setSelectedDays((prev) =>
      prev.includes(dayId)
        ? prev.filter((id) => id !== dayId)
        : [...prev, dayId].sort()
    );
  };

  const handleNextStep = () => {
    if (step === 1) {
      // Responsáveis agora são opcionais, avança direto
      setStep(2);
    } else if (step === 2) {
      if (selectedDays.length < 2) {
        toast({
          variant: "destructive",
          title: "Selecione pelo menos 2 dias",
          description: "Por favor, selecione pelo menos 2 dias de reunião para continuar.",
        });
        return;
      }
      setStep(3);
    }
  };

  const handlePrevStep = () => {
    if (step > 1) {
      setStep(step - 1);
    }
  };

  const handleFinish = async () => {
    if (!user) return;
    setIsSaving(true);
    try {
      await updateSettings({
        secretaryName,
        accountsServantName,
        meetingDays: selectedDays,
        acceptedTermsAt: new Date().toISOString(),
        acceptedTermsVersion: "v1_2026-07",
      });

      toast({
        title: "Cadastro concluído!",
        description: "Seu aplicativo foi configurado com sucesso.",
      });

      router.push("/");
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erro ao salvar",
        description: "Ocorreu um erro ao salvar suas configurações.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (userLoading || settingsLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-primary font-headline text-lg animate-pulse">Carregando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50/50 px-4 py-8">
      <div className="w-full max-w-lg space-y-6">
        {/* Header com Logo */}
        <div className="flex flex-col items-center text-center space-y-2 mb-2">
          <div className="relative h-14 w-14 overflow-hidden rounded-xl shadow-md shadow-primary/10">
            <Image 
              src="/Icon.png" 
              alt="Logo App" 
              fill 
              sizes="56px"
              className="object-cover"
              priority
            />
          </div>
          <h2 className="text-xl font-bold font-headline text-slate-800 tracking-tight">
            Controle de Donativos
          </h2>
        </div>

        {/* Indicador de progresso */}
        <div className="px-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-2">
            <span className={step >= 1 ? "text-primary font-bold" : ""}>1. RESPONSÁVEIS</span>
            <span className={step >= 2 ? "text-primary font-bold" : ""}>2. REUNIÕES</span>
            <span className={step >= 3 ? "text-primary font-bold" : ""}>3. CONCLUÍDO</span>
          </div>
          <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
            <div 
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </div>

        {/* Card Principal com transição de etapas */}
        <Card className="shadow-lg border-slate-100 overflow-hidden bg-white rounded-2xl">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
              >
                <CardHeader className="space-y-1">
                  <div className="flex items-center gap-2 text-primary mb-1">
                    <User className="h-5 w-5" />
                    <span className="text-xs font-bold uppercase tracking-wider">Etapa 1 de 2</span>
                  </div>
                  <CardTitle className="text-2xl font-headline font-bold text-slate-800">
                    Quem são os responsáveis? (Opcional)
                  </CardTitle>
                  <CardDescription className="text-slate-500">
                    Se preferir, você pode pular e preencher estes nomes depois nas Configurações. Eles são usados para assinar os relatórios gerados.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-0">
                  <div className="space-y-2">
                    <Label htmlFor="secretaryName" className="text-slate-700 font-medium">Nome do Secretário (Opcional)</Label>
                    <div className="relative">
                      <Input
                        id="secretaryName"
                        placeholder="Nome completo do secretário"
                        value={secretaryName}
                        onChange={(e) => setSecretaryName(e.target.value)}
                        className="pl-10 h-12 rounded-xl border-slate-200 focus-visible:ring-primary"
                      />
                      <User className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                    </div>
                    <p className="text-[11px] text-slate-400">Responsável por conferir e assinar os relatórios junto com o servo.</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="accountsServantName" className="text-slate-700 font-medium">Nome do Servo de Contas (Opcional)</Label>
                    <div className="relative">
                      <Input
                        id="accountsServantName"
                        placeholder="Nome completo do servo de contas"
                        value={accountsServantName}
                        onChange={(e) => setAccountsServantName(e.target.value)}
                        className="pl-10 h-12 rounded-xl border-slate-200 focus-visible:ring-primary"
                      />
                      <User className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                    </div>
                    <p className="text-[11px] text-slate-400">Responsável por realizar os lançamentos diários e gerir o caixa.</p>
                  </div>
                </CardContent>
                <CardFooter className="bg-slate-50/50 border-t border-slate-100 px-6 py-4 flex justify-end">
                  <Button 
                    onClick={handleNextStep}
                    className="gap-2 h-11 px-6 rounded-xl font-bold bg-primary text-white hover:bg-primary/90"
                  >
                    Próximo Passo
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </CardFooter>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
              >
                <CardHeader className="space-y-1">
                  <div className="flex items-center gap-2 text-primary mb-1">
                    <Calendar className="h-5 w-5" />
                    <span className="text-xs font-bold uppercase tracking-wider">Etapa 2 de 2</span>
                  </div>
                  <CardTitle className="text-2xl font-headline font-bold text-slate-800">
                    Dias de Reunião
                  </CardTitle>
                  <CardDescription className="text-slate-500">
                    Selecione <strong>pelo menos 2 dias</strong> em que ocorrem as reuniões da sua congregação. Isso ajuda o sistema a auditar os lançamentos.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-0">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {DAYS_OF_WEEK.map((day) => {
                      const isSelected = selectedDays.includes(day.id);
                      return (
                        <div
                          key={day.id}
                          className={`flex items-center space-x-3 p-3.5 rounded-xl border transition-all cursor-pointer ${
                            isSelected
                              ? "bg-primary/5 border-primary/30 ring-1 ring-primary/10"
                              : "border-slate-150 hover:bg-slate-50"
                          }`}
                          onClick={() => toggleDay(day.id)}
                        >
                          <Checkbox
                            id={`setup-day-${day.id}`}
                            checked={isSelected}
                            onCheckedChange={() => toggleDay(day.id)}
                            className="h-5 w-5 pointer-events-none"
                          />
                          <Label
                            htmlFor={`setup-day-${day.id}`}
                            className="flex-1 cursor-pointer font-semibold text-slate-700"
                          >
                            {day.label}
                          </Label>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
                <CardFooter className="bg-slate-50/50 border-t border-slate-100 px-6 py-4 flex justify-between">
                  <Button
                    variant="ghost"
                    onClick={handlePrevStep}
                    className="gap-2 h-11 rounded-xl font-bold text-slate-600 hover:bg-slate-100"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Voltar
                  </Button>
                  <Button
                    onClick={handleNextStep}
                    className="gap-2 h-11 px-6 rounded-xl font-bold bg-primary text-white hover:bg-primary/90"
                  >
                    Próximo Passo
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </CardFooter>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2 }}
              >
                <CardHeader className="text-center pb-2">
                  <div className="mx-auto h-16 w-16 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mb-2 animate-bounce">
                    <Sparkles className="h-8 w-8" />
                  </div>
                  <CardTitle className="text-2xl font-headline font-bold text-slate-800">
                    Prontinho!
                  </CardTitle>
                  <CardDescription className="text-slate-500">
                    O aplicativo foi devidamente configurado com as informações da sua congregação.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Resumo das configurações</h4>
                    
                    <div className="flex items-start gap-2 text-sm text-slate-600">
                      <ClipboardCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-slate-700">Responsáveis:</span>
                        <p className="text-xs text-slate-500">Secretário: {secretaryName.trim() || "Não preenchido (opcional)"}</p>
                        <p className="text-xs text-slate-500">Servo de Contas: {accountsServantName.trim() || "Não preenchido (opcional)"}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 text-sm text-slate-600">
                      <Calendar className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-slate-700">Dias de Reunião:</span>
                        <p className="text-xs text-slate-500">
                          {selectedDays.map(id => DAYS_OF_WEEK.find(d => d.id === id)?.label).join(", ")}
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="bg-slate-50/50 border-t border-slate-100 px-6 py-4 flex flex-col sm:flex-row gap-2">
                  <Button
                    variant="outline"
                    onClick={handlePrevStep}
                    className="w-full sm:w-auto gap-2 h-11 rounded-xl font-bold text-slate-600"
                    disabled={isSaving}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Ajustar Dados
                  </Button>
                  <Button
                    onClick={handleFinish}
                    className="w-full sm:flex-1 gap-2 h-11 rounded-xl font-bold bg-primary text-white hover:bg-primary/90 shadow-md shadow-primary/10"
                    disabled={isSaving}
                  >
                    {isSaving ? (
                      <>
                        <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      <>
                        Concluir e Começar
                        <Check className="h-4 w-4" />
                      </>
                    )}
                  </Button>
                </CardFooter>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>
      </div>
    </div>
  );
}
