"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Sparkles,
  UserCheck,
  Scale,
  CheckCircle2,
  FileText,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";

interface WhatsNewModalProps {
  userId?: string;
}

export function WhatsNewModal({ userId }: WhatsNewModalProps) {
  const [isOpen, setIsOpen] = React.useState(false);

  React.useEffect(() => {
    if (!userId || typeof window === "undefined") return;

    // Chave única para a versão de novidades atual (Preenchido por/Conferido por + Saldo Limite)
    const storageKey = `donativos_whats_new_seen_v3_${userId}`;
    const hasSeen = localStorage.getItem(storageKey);

    if (!hasSeen) {
      // Pequeno delay para garantir que a página principal terminou de montar
      const timer = setTimeout(() => {
        setIsOpen(true);
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [userId]);

  const handleClose = () => {
    if (typeof window !== "undefined" && userId) {
      localStorage.setItem(`donativos_whats_new_seen_v3_${userId}`, "true");
    }
    setIsOpen(false);
  };

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-[620px] max-h-[90vh] flex flex-col p-6 rounded-2xl shadow-2xl border-slate-200">
        <DialogHeader className="space-y-2 text-left relative pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5 text-primary">
            <div className="p-2.5 bg-gradient-to-br from-indigo-500/20 to-primary/10 rounded-xl text-primary">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                Novidades no Aplicativo
              </span>
              <DialogTitle className="text-xl font-headline font-bold text-slate-900">
                Novos Recursos de Auditoria e Saldo Limite
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="text-xs text-slate-500 leading-relaxed pt-1">
            Separamos duas importantes novidades para facilitar o cumprimento das diretrizes oficiais e a organização das contas da congregação.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto pr-1 my-3 space-y-4 text-xs text-slate-600 leading-relaxed">
          {/* Novidade 1: Preenchido por e Conferido por */}
          <div className="flex gap-3.5 p-4 bg-sky-50/70 rounded-xl border border-sky-200/80">
            <div className="p-2.5 bg-sky-600 text-white rounded-lg h-fit shrink-0 shadow-xs">
              <UserCheck className="h-5 w-5" />
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-900 text-sm">
                  1. Nomes em &quot;Preenchido por&quot; e &quot;Conferido por&quot;
                </h4>
                <span className="text-[10px] bg-sky-200 text-sky-800 font-bold px-2 py-0.5 rounded-full uppercase">
                  Novo
                </span>
              </div>
              <p className="text-slate-700">
                Agora, em cada recibo de donativo registrado, é possível identificar e registrar nominalmente os dois irmãos que realizaram a contagem e a conferência:
              </p>
              <ul className="list-disc pl-4 space-y-1 text-slate-600">
                <li>
                  <strong>Preenchido por:</strong> O irmão que inseriu os valores da contagem no sistema.
                </li>
                <li>
                  <strong>Conferido por:</strong> O irmão designado que verificou e aprovou a contagem do recibo.
                </li>
                <li>
                  <strong>Controle Interno:</strong> Os nomes ficam devidamente registrados e salvos em cada recibo no aplicativo para consulta e conferência interna entre os irmãos designados.
                </li>
              </ul>
            </div>
          </div>

          {/* Novidade 2: Página de Saldo Limite */}
          <div className="flex gap-3.5 p-4 bg-emerald-50/70 rounded-xl border border-emerald-200/80">
            <div className="p-2.5 bg-emerald-600 text-white rounded-lg h-fit shrink-0 shadow-xs">
              <Scale className="h-5 w-5" />
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-900 text-sm">
                  2. Página de Cálculo do Saldo Limite (S-27b)
                </h4>
                <span className="text-[10px] bg-emerald-200 text-emerald-800 font-bold px-2 py-0.5 rounded-full uppercase">
                  Exclusivo
                </span>
              </div>
              <p className="text-slate-700">
                Uma ferramenta completa desenvolvida estritamente de acordo com as instruções do <strong>documento oficial S-27b (parágrafos 8 a 10)</strong>:
              </p>
              <div className="bg-white p-2.5 rounded-lg border border-emerald-200/70 space-y-1 text-slate-600">
                <p>
                  <strong>O que é o Saldo Limite?</strong> É a reserva financeira necessária para cobrir as despesas mensais regulares, a cota de funcionamento do Salão do Reino e imprevistos, evitando que a congregação fique sem recursos.
                </p>
                <p>
                  <strong>Como o app calcula?</strong> Soma os últimos 12 meses do S-30, aplica as 3 deduções oficiais (Valor A), inclui aumentos/reduções previstos (Valor B) e calcula a média mensal (Valor C), sugerindo a faixa oficial de <strong>2× a 3× o Valor C</strong> para aprovação anual dos anciãos.
                </p>
              </div>
              <div className="pt-1">
                <Link
                  href="/limit-balance"
                  onClick={handleClose}
                  className="inline-flex items-center gap-1.5 text-emerald-700 hover:text-emerald-800 font-semibold underline text-xs"
                >
                  Conhecer a página de Saldo Limite agora <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          </div>

          {/* Lembrete de Auditoria */}
          <div className="flex items-center gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-600 text-[11px]">
            <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
            <span>
              Todas essas melhorias visam facilitar o trabalho do Secretário e do Servo de Contas nas auditorias periódicas da congregação.
            </span>
          </div>
        </div>

        <DialogFooter className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:justify-between items-center gap-3">
          <span className="text-[11px] text-slate-400 text-center sm:text-left">
            Este aviso será exibido apenas uma vez.
          </span>
          <Button
            onClick={handleClose}
            className="w-full sm:w-auto px-6 font-bold shadow-md bg-primary hover:bg-primary/90 text-white"
          >
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Entendido, Continuar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
