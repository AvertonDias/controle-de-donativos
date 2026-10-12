"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Sparkles, Users, ArrowRightLeft, CheckCircle2, ShieldCheck } from "lucide-react";

interface WhatsNewModalProps {
  userId?: string;
}

export function WhatsNewModal({ userId }: WhatsNewModalProps) {
  const [isOpen, setIsOpen] = React.useState(false);

  React.useEffect(() => {
    if (!userId || typeof window === 'undefined') return;

    const storageKey = `donativos_whats_new_seen_v2_${userId}`;
    const hasSeen = localStorage.getItem(storageKey);

    if (!hasSeen) {
      // Pequeno delay para garantir que a página carregou
      const timer = setTimeout(() => {
        setIsOpen(true);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [userId]);

  const handleClose = () => {
    if (typeof window !== 'undefined' && userId) {
      localStorage.setItem(`donativos_whats_new_seen_v2_${userId}`, 'true');
    }
    setIsOpen(false);
  };

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-[620px] max-h-[90vh] flex flex-col p-6 rounded-2xl shadow-2xl border-slate-200">
        <DialogHeader className="space-y-2 text-left relative pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2.5 text-primary">
            <div className="p-2 bg-primary/10 rounded-xl">
              <Sparkles className="h-6 w-6 text-primary" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-primary">Novidades na Versão</span>
              <DialogTitle className="text-xl font-headline font-bold text-slate-900">
                Modo de Trabalho & Transferência de Responsabilidades
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="text-xs text-slate-500 leading-relaxed pt-1">
            Atualizações importantes foram adicionadas para aprimorar a colaboração e a segurança na gestão financeira da congregação.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto pr-1 my-3 space-y-5 text-xs text-slate-600 leading-relaxed">
          {/* Seção 1: Modo de Trabalho */}
          <div className="flex gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-100">
            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg h-fit">
              <Users className="h-5 w-5" />
            </div>
            <div className="space-y-1.5 flex-1">
              <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                1. Modo de Trabalho (Secretário & Servo de Contas)
              </h4>
              <p>
                O aplicativo agora conta com integração completa entre o Secretário e o Servo de Contas (Ajudante):
              </p>
              <ul className="list-disc pl-4 space-y-1 text-slate-600">
                <li><strong>Notificações mútuas em tempo real:</strong> Quando o servo faz um lançamento ou o secretário atualiza registros, a outra parte é notificada imediatamente.</li>
                <li><strong>Confirmação de lançamentos:</strong> O servo de contas cadastra os lançamentos, e o secretário realiza a conferência e confirmação na tela principal.</li>
                <li><strong>Convite facilitado:</strong> Compartilhe o link de convite do ajudante via WhatsApp ou copie com mensagem padrão formatada.</li>
              </ul>
            </div>
          </div>

          {/* Seção 2: Transferência de Responsabilidades */}
          <div className="flex gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-100">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-lg h-fit">
              <ArrowRightLeft className="h-5 w-5" />
            </div>
            <div className="space-y-1.5 flex-1">
              <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                2. Transferência de Responsabilidades
              </h4>
              <p>
                Nas Configurações (posicionado agora em destaque na parte inferior), a nova ferramenta de <strong>Transferência de Responsabilidade</strong> permite:
              </p>
              <ul className="list-disc pl-4 space-y-1 text-slate-600">
                <li>Transferir a congregação e os dados históricos de forma segura para um novo irmão designado.</li>
                <li>Gerar link de transferência com validação e acompanhamento de progresso em tempo real.</li>
                <li>Manter o histórico preservado e a transição organizada entre secretários.</li>
              </ul>
            </div>
          </div>

          {/* Seção 3: Diretriz de Auditoria */}
          <div className="flex gap-3.5 p-4 bg-amber-50 rounded-xl border border-amber-200/60">
            <div className="p-2 bg-amber-100 text-amber-800 rounded-lg h-fit">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="space-y-1 flex-1">
              <h4 className="font-bold text-amber-900 text-sm">
                3. Diretriz de Guarda de Recibos
              </h4>
              <p className="text-amber-800/90 italic">
                &quot;O irmão que verificou a contagem deve entregar o Recibo original ao secretário, que guardará todos os Recibos para a auditoria que é feita a cada três meses.&quot;
              </p>
            </div>
          </div>
        </div>

        <DialogFooter className="pt-3 border-t border-slate-100 flex sm:justify-between items-center gap-3">
          <span className="text-[11px] text-slate-400">
            Você pode rever estas informações a qualquer momento.
          </span>
          <Button onClick={handleClose} className="w-full sm:w-auto px-6 font-bold shadow-md">
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Entendido, Continuar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
