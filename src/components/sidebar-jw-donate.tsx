"use client";

import React, { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Globe, Lock, Pencil, FileDown, Eye, CheckCircle, ShieldAlert, FileText } from 'lucide-react';
import { useJwDonate } from '@/lib/jw-donate-store';
import { UserSettings } from '@/lib/settings-store';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import { generateAndOpenJwDonateReport, generateAndDownloadJwDonateReport } from '@/lib/report-generator';

interface SidebarJwDonateSectionProps {
  userId: string | undefined;
  settings: UserSettings;
  isSecretary: boolean;
}

export function SidebarJwDonateSection({ userId, settings, isSecretary }: SidebarJwDonateSectionProps) {
  const { toast } = useToast();
  const [selectedMonth] = useState(() => new Date());
  const { jwData, updateJwDonate } = useJwDonate(selectedMonth, userId);

  const [isMonthlyAmountOpen, setIsMonthlyAmountOpen] = useState(false);

  const [monthlyAmountInput, setMonthlyAmountInput] = useState('');
  const [notesInput, setNotesInput] = useState('');

  const monthName = format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR });
  const totalBalance = (jwData.previousBalance || 0) + (jwData.monthlyAmount || 0);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
  };

  const handleOpenEditMonthlyAmount = () => {
    setMonthlyAmountInput(jwData.monthlyAmount ? jwData.monthlyAmount.toString() : '');
    setNotesInput(jwData.notes || '');
    setIsMonthlyAmountOpen(true);
  };

  const handleSaveMonthlyAmount = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(monthlyAmountInput) || 0;
    onUpdateJwDonate({ monthlyAmount: parsed, notes: notesInput.trim() });
    setIsMonthlyAmountOpen(false);
    toast({
      title: "Donativo JW Salvo",
      description: `Donativo do mês para donate.jw.org registrado com valor de ${formatCurrency(parsed)}.`,
    });
  };

  const onUpdateJwDonate = (data: Parameters<typeof updateJwDonate>[0]) => {
    updateJwDonate(data);
  };

  const handleOpenReport = () => {
    generateAndOpenJwDonateReport(jwData, selectedMonth, settings, false);
  };

  const handleDownloadReport = () => {
    generateAndDownloadJwDonateReport(jwData, selectedMonth, settings, false);
  };

  return (
    <div className="px-3 py-2">
      <div className="flex items-center justify-between px-2 mb-2">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70 flex items-center gap-1.5">
          <Globe className="h-3 w-3 text-primary" />
          <span>donate.jw.org</span>
        </span>
        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-primary/10 text-primary">
          Online
        </span>
      </div>

      <div className="p-3 bg-linear-to-br from-primary/5 via-primary/10 to-primary/5 border border-primary/20 rounded-2xl space-y-3 shadow-2xs">
        {/* Header do Widget */}
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-primary truncate capitalize">
            {monthName}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleOpenReport}
              className="h-7 w-7 text-primary hover:bg-primary/10 rounded-lg"
              title="Abrir Relatório JW Donate"
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleDownloadReport}
              className="h-7 w-7 text-primary hover:bg-primary/10 rounded-lg"
              title="Baixar Relatório JW Donate PDF"
            >
              <FileDown className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Linha 1: Saldo Anterior */}
        <div className="p-2.5 bg-white rounded-xl border border-primary/10 flex items-center justify-between">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <span>Saldo Anterior</span>
            </p>
            <p className="text-xs font-bold text-foreground mt-0.5">
              {formatCurrency(jwData.previousBalance)}
            </p>
          </div>
        </div>

        {/* Linha 2: Donativo do Mês */}
        <div className="p-2.5 bg-white rounded-xl border border-primary/10 flex items-center justify-between">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <span>Donativo do Mês</span>
              {jwData.monthlyAmount > 0 && <CheckCircle className="h-2.5 w-2.5 text-emerald-600" />}
            </p>
            <p className="text-xs font-bold text-primary mt-0.5">
              {formatCurrency(jwData.monthlyAmount)}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenEditMonthlyAmount}
            className="h-6 px-2 text-[10px] font-bold rounded-lg border-primary/20 text-primary hover:bg-primary/5"
          >
            <Pencil className="h-2.5 w-2.5 mr-1" />
            {jwData.monthlyAmount > 0 ? "Alterar" : "Lançar"}
          </Button>
        </div>

        {/* Linha 3: Total JW */}
        <div className="p-2.5 bg-primary/15 rounded-xl border border-primary/20 flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
            Saldo Total JW
          </span>
          <span className="text-sm font-extrabold font-headline text-primary">
            {formatCurrency(totalBalance)}
          </span>
        </div>
      </div>

      {/* Modal para Lançar Donativo do Mês */}
      <Dialog open={isMonthlyAmountOpen} onOpenChange={setIsMonthlyAmountOpen}>
        <DialogContent className="sm:max-w-[420px]" hideCloseButton>
          <form onSubmit={handleSaveMonthlyAmount}>
            <DialogHeader>
              <DialogTitle className="font-headline text-xl text-primary flex items-center gap-2">
                <FileText className="h-5 w-5" />
                <span>Donativo do Mês (donate.jw.org)</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Informe o valor total recebido via donate.jw.org referente a {monthName}.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="side-monthly-amount-input" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Valor Recebido no Mês (R$)
                </Label>
                <Input
                  id="side-monthly-amount-input"
                  type="number"
                  step="0.01"
                  placeholder="0,00"
                  value={monthlyAmountInput}
                  onChange={(e) => setMonthlyAmountInput(e.target.value)}
                  className="h-10 text-base font-semibold"
                  autoFocus
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="side-jw-notes" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Observações (Opcional)
                </Label>
                <Textarea
                  id="side-jw-notes"
                  placeholder="Ex: Donativo transferido no dia 10"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  className="resize-none text-xs min-h-[60px]"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 flex flex-col-reverse sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setIsMonthlyAmountOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="bg-primary hover:bg-primary/90 font-semibold">
                Salvar Donativo do Mês
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
