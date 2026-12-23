"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { 
  Sparkles, 
  Calendar, 
  PlusCircle, 
  FileText, 
  CheckCircle2, 
  ChevronRight, 
  ChevronLeft, 
  HelpCircle,
  Users,
  ShieldCheck,
  Building,
  Bell
} from "lucide-react";
import { cn } from "@/lib/utils";

const TOUR_STORAGE_KEY = "donativos_quick_tour_completed_v2";

export interface TourStep {
  title: string;
  description: string;
  icon: React.ReactNode;
  targetId?: string;
  badgeText: string;
}

const steps: TourStep[] = [
  {
    badgeText: "Início • Visão Geral",
    title: "Bem-vindo ao Controle de Donativos",
    description: "Este aplicativo foi desenhado para facilitar a gestão transparente e segura dos donativos da congregação, mantendo o livro-caixa organizado e em total conformidade.",
    icon: <Sparkles className="h-8 w-8 text-primary" />,
  },
  {
    badgeText: "Passo 1 • Auditoria (Parágrafo 12)",
    title: "O Papel dos Recibos e Auditoria",
    description: "O irmão que verificou a contagem deve entregar o Recibo original ao secretário, que guardará todos os Recibos para a auditoria que é feita a cada três meses. O app ajuda a conferir todos esses valores.",
    icon: <ShieldCheck className="h-8 w-8 text-primary" />,
  },
  {
    badgeText: "Passo 2 • Trabalho em Equipe",
    title: "Secretário & Servo de Contas",
    description: "No Modo Equipe, o Secretário e o Servo de Contas trabalham juntos. Quando um faz um lançamento, o outro recebe uma notificação instantânea para conferir e confirmar o valor. Quem cria não confirma o próprio lançamento!",
    icon: <Users className="h-8 w-8 text-primary" />,
  },
  {
    badgeText: "Passo 3 • Navegação",
    title: "Como Filtrar por Mês e Ano",
    description: "Utilize o seletor no topo da página para alternar entre os meses. Todos os totais, resumos e conferências do painel se ajustam automaticamente ao período escolhido.",
    icon: <Calendar className="h-8 w-8 text-primary" />,
    targetId: "month-selector-container",
  },
  {
    badgeText: "Passo 4 • Lançamentos",
    title: "Adicionando Donativos",
    description: "Para registrar uma nova contagem de reunião (Obra Mundial e Congregação), clique no botão flutuante '+' no canto inferior direito. O lançamento ficará pendente até que a outra parte da equipe confirme.",
    icon: <PlusCircle className="h-8 w-8 text-primary" />,
    targetId: "add-entry-btn",
  },
  {
    badgeText: "Passo 5 • Relatórios",
    title: "Relatórios e Fechamento em PDF",
    description: "Acompanhe os cartões de resumo em tempo real e utilize os botões 'Baixar relatório' ou 'Abrir relatório' para gerar a folha de conferência mensal e conferir o fechamento com tranquilidade.",
    icon: <FileText className="h-8 w-8 text-primary" />,
    targetId: "summary-cards-container",
  },
  {
    badgeText: "Passo 6 • Configurações",
    title: "Convite de Ajudante & Transferência",
    description: "Nas Configurações, você pode gerar o link de convite personalizado para o Servo de Contas (Ajudante) com mensagem pronta para WhatsApp, além de gerenciar a transferência de responsabilidades com segurança.",
    icon: <Building className="h-8 w-8 text-primary" />,
  },
  {
    badgeText: "Concluído",
    title: "Tudo Pronto para Começar!",
    description: "Agora você conhece os principais recursos. Caso queira rever estas dicas a qualquer momento, basta clicar no botão 'Guia Rápido' no topo da tela.",
    icon: <CheckCircle2 className="h-8 w-8 text-emerald-600" />,
  },
];

interface DashboardTourProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function DashboardTour({ open: externalOpen, onOpenChange }: DashboardTourProps) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const [currentStep, setCurrentStep] = React.useState(0);

  const isControlled = externalOpen !== undefined;
  const isOpen = isControlled ? externalOpen : internalOpen;

  const setIsOpen = (value: boolean) => {
    if (isControlled && onOpenChange) {
      onOpenChange(value);
    } else {
      setInternalOpen(value);
    }
  };

  // Auto-exibe o tour na primeira visita do usuário
  React.useEffect(() => {
    if (typeof window !== "undefined" && !isControlled) {
      let tourSeen: string | null = null;
      try {
        tourSeen = localStorage.getItem(TOUR_STORAGE_KEY);
      } catch {
        return;
      }
      if (!tourSeen) {
        const timer = setTimeout(() => {
          setInternalOpen(true);
        }, 900);
        return () => clearTimeout(timer);
      }
    }
  }, [isControlled]);

  React.useEffect(() => {
    if (!isOpen) {
      removeAllHighlights();
      return;
    }

    const step = steps[currentStep];
    removeAllHighlights();

    if (step?.targetId) {
      const el = document.getElementById(step.targetId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add(
          "ring-4",
          "ring-primary",
          "ring-offset-4",
          "transition-all",
          "duration-500",
          "scale-[1.04]",
          "z-30",
          "animate-pulse",
          "shadow-2xl",
          "shadow-primary/50"
        );
      }
    }

    return () => {
      removeAllHighlights();
    };
  }, [isOpen, currentStep]);

  const removeAllHighlights = () => {
    steps.forEach((s) => {
      if (s.targetId) {
        const el = document.getElementById(s.targetId);
        if (el) {
          el.classList.remove(
            "ring-4",
            "ring-primary",
            "ring-offset-4",
            "transition-all",
            "duration-500",
            "scale-[1.04]",
            "z-30",
            "animate-pulse",
            "shadow-2xl",
            "shadow-primary/50"
          );
        }
      }
    });
  };

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      handleComplete();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleComplete = () => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(TOUR_STORAGE_KEY, "true");
      } catch {
        // Ignora indisponibilidade de armazenamento local
      }
    }
    removeAllHighlights();
    setIsOpen(false);
    setCurrentStep(0);
  };

  const handleSkip = () => {
    handleComplete();
  };

  const stepData = steps[currentStep];

  return (
    <Dialog open={isOpen} onOpenChange={(val) => {
      if (!val) handleComplete();
      else setIsOpen(val);
    }}>
      <DialogContent overlayClassName="bg-black/15 backdrop-blur-none" className="sm:max-w-[520px] p-6 rounded-2xl shadow-2xl border-primary/20 bg-white">
        <DialogHeader className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 bg-primary/10 text-primary rounded-full">
              {stepData.badgeText}
            </span>
            <div className="flex gap-1 text-xs text-muted-foreground font-medium">
              {steps.map((_, idx) => (
                <span
                  key={idx}
                  className={cn(
                    "h-2 w-2 rounded-full transition-all",
                    idx === currentStep ? "bg-primary w-6" : "bg-muted hover:bg-muted-foreground/30"
                  )}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 pt-2">
            <div className="p-3 bg-primary/5 rounded-2xl border border-primary/10 shrink-0">
              {stepData.icon}
            </div>
            <div>
              <DialogTitle className="font-headline text-xl sm:text-2xl text-primary font-bold">
                {stepData.title}
              </DialogTitle>
            </div>
          </div>

          <DialogDescription className="text-base text-muted-foreground leading-relaxed pt-2">
            {stepData.description}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-6 border-t mt-4">
          <div className="flex items-center justify-between w-full sm:w-auto gap-2">
            {currentStep > 0 ? (
              <Button
                type="button"
                variant="ghost"
                onClick={handlePrev}
                className="text-muted-foreground hover:text-foreground text-sm font-semibold"
              >
                <ChevronLeft className="h-4 w-4 mr-1" />
                Anterior
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                onClick={handleSkip}
                className="text-muted-foreground hover:text-foreground text-sm font-semibold"
              >
                Pular Guia
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {currentStep < steps.length - 1 ? (
              <Button
                type="button"
                onClick={handleNext}
                className="w-full sm:w-auto bg-primary text-white hover:bg-primary/90 font-bold px-5 h-11 rounded-xl shadow-md gap-2"
              >
                Próximo
                <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleComplete}
                className="w-full sm:w-auto bg-emerald-600 text-white hover:bg-emerald-700 font-bold px-6 h-11 rounded-xl shadow-md gap-2"
              >
                Entendi, Concluir
                <CheckCircle2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function QuickTourButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onClick}
      className="rounded-xl border-primary/30 text-primary hover:bg-primary/5 transition-all gap-1.5 font-bold h-9 text-xs shadow-xs"
      title="Abrir guia interativo do sistema"
    >
      <HelpCircle className="h-4 w-4 text-primary" />
      <span className="hidden xs:inline">Guia Rápido</span>
    </Button>
  );
}
