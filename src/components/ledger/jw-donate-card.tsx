"use client";

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Globe, Lock, Pencil, FileText, FileDown, Eye, CheckCircle, ShieldAlert, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { JwDonateData } from '@/lib/jw-donate-store';
import { AppRole } from '@/lib/role-store';
import { parseCurrencyToNumber, handleBankInputFormat } from '@/lib/currency';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';

interface JwDonateCardProps {
  jwData: JwDonateData;
  selectedMonth: Date;
  onUpdate: (data: Partial<JwDonateData>) => void;
  role?: AppRole;
  isTeamMode?: boolean;
  onOpenReport: () => void;
  onDownloadReport: () => void;
}

export function JwDonateCard({
  jwData,
  selectedMonth,
  onUpdate,
  role = 'secretary',
  isTeamMode = false,
  onOpenReport,
  onDownloadReport,
}: JwDonateCardProps) {
  const { toast } = useToast();
  const isAssistant = isTeamMode && role === 'accounts_servant';
  const isSecretary = !isAssistant;

  const [isMonthlyAmountOpen, setIsMonthlyAmountOpen] = useState(false);
  const [isWithdrawalOpen, setIsWithdrawalOpen] = useState(false);

  const [monthlyAmountInput, setMonthlyAmountInput] = useState('');
  const [notesInput, setNotesInput] = useState('');

  const [withdrawalInput, setWithdrawalInput] = useState('');
  const [withdrawalNotesInput, setWithdrawalNotesInput] = useState('');

  const monthName = format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR });
  const totalBalance = (jwData.previousBalance || 0) + (jwData.monthlyAmount || 0) - (jwData.withdrawalAmount || 0);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
  };

  const handleOpenEditMonthlyAmount = () => {
    setMonthlyAmountInput(jwData.monthlyAmount ? handleBankInputFormat(jwData.monthlyAmount) : '');
    setNotesInput(jwData.notes || '');
    setIsMonthlyAmountOpen(true);
  };

  const handleSaveMonthlyAmount = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseCurrencyToNumber(monthlyAmountInput);
    onUpdate({ monthlyAmount: parsed, notes: notesInput.trim() });
    setIsMonthlyAmountOpen(false);
    toast({
      title: "Donativo JW Salvo",
      description: `Donativo do mês para donate.jw.org registrado com valor de ${formatCurrency(parsed)}.`,
    });
  };

  const handleOpenEditWithdrawal = () => {
    setWithdrawalInput(jwData.withdrawalAmount ? handleBankInputFormat(jwData.withdrawalAmount) : '');
    setWithdrawalNotesInput(jwData.withdrawalNotes || '');
    setIsWithdrawalOpen(true);
  };

  const handleSaveWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseCurrencyToNumber(withdrawalInput);
    onUpdate({ withdrawalAmount: parsed, withdrawalNotes: withdrawalNotesInput.trim() });
    setIsWithdrawalOpen(false);
    toast({
      title: "Retirada Salva",
      description: `Retirada de ${formatCurrency(parsed)} registrada para o donate.jw.org e deduzida do saldo total.`,
    });
  };

  return (
    <>
      <Card className="border-primary/20 bg-linear-to-br from-primary/5 via-background to-primary/5 shadow-xs overflow-hidden">
        <CardHeader className="pb-3 border-b border-primary/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
                <Globe className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-headline font-bold text-primary flex items-center gap-2">
                  <span>Donativos donate.jw.org</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                    JW Online
                  </span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Registro de donativos e retiradas recebidos pelo site • {monthName}
                </CardDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={onDownloadReport}
                className="h-9 px-3 text-xs font-semibold border-primary/20 text-primary hover:bg-primary/10 gap-1.5 rounded-xl shadow-2xs"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Baixar PDF</span>
              </Button>
              <Button
                size="sm"
                onClick={onOpenReport}
                className="h-9 px-3 text-xs font-semibold bg-primary hover:bg-primary/90 text-white gap-1.5 rounded-xl shadow-2xs"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Abrir Relatório</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {/* Box 1: Saldo Anterior */}
            <div className="p-3.5 rounded-xl bg-white border border-border/60 flex flex-col justify-between shadow-2xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  Saldo Anterior
                </span>
              </div>
              <div className="text-xl font-bold font-headline text-foreground mt-1">
                {formatCurrency(jwData.previousBalance)}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Acumulado dos meses anteriores
              </p>
            </div>

            {/* Box 2: Donativo do Mês (Entrada +) */}
            <div className="p-3.5 rounded-xl bg-white border border-emerald-200/80 flex flex-col justify-between shadow-2xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                  <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />
                  Entradas do Mês
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleOpenEditMonthlyAmount}
                  className="h-7 px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  <Pencil className="h-3 w-3 mr-1" />
                  {jwData.monthlyAmount > 0 ? "Alterar" : "Lançar"}
                </Button>
              </div>
              <div className="text-xl font-bold font-headline text-emerald-700 mt-1 flex items-center justify-between">
                <span>+ {formatCurrency(jwData.monthlyAmount)}</span>
                {jwData.monthlyAmount > 0 && (
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle className="h-3 w-3 text-emerald-600" />
                    Marcado
                  </span>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1 truncate">
                {jwData.notes ? `Nota: "${jwData.notes}"` : 'Recebido pelo site no mês'}
              </p>
            </div>

            {/* Box 3: Retirada do Mês (Saída -) */}
            <div className="p-3.5 rounded-xl bg-white border border-rose-200/80 flex flex-col justify-between shadow-2xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-800 flex items-center gap-1">
                  <ArrowUpRight className="h-3.5 w-3.5 text-rose-600" />
                  Retiradas do Mês
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleOpenEditWithdrawal}
                  className="h-7 px-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Pencil className="h-3 w-3 mr-1" />
                  {jwData.withdrawalAmount > 0 ? "Alterar" : "Lançar"}
                </Button>
              </div>
              <div className="text-xl font-bold font-headline text-rose-700 mt-1 flex items-center justify-between">
                <span>- {formatCurrency(jwData.withdrawalAmount)}</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1 truncate">
                {jwData.withdrawalNotes ? `Motivo: "${jwData.withdrawalNotes}"` : 'Valor retirado do saldo'}
              </p>
            </div>

            {/* Box 4: Saldo Total Acumulado */}
            <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/20 flex flex-col justify-between shadow-2xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  Saldo Total JW
                </span>
              </div>
              <div className="text-2xl font-bold font-headline text-primary mt-1">
                {formatCurrency(totalBalance)}
              </div>
              <p className="text-[11px] text-primary/80 mt-1 font-medium">
                (Saldo Anterior + Entradas - Retiradas)
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Modal para Lançar Donativo do Mês (Entrada) */}
      <Dialog open={isMonthlyAmountOpen} onOpenChange={setIsMonthlyAmountOpen}>
        <DialogContent className="sm:max-w-[420px]" hideCloseButton>
          <form onSubmit={handleSaveMonthlyAmount}>
            <DialogHeader>
              <DialogTitle className="font-headline text-xl text-primary flex items-center gap-2">
                <FileText className="h-5 w-5 text-emerald-600" />
                <span>Donativo do Mês • Entrada (donate.jw.org)</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Informe o valor total de donativos recebidos via donate.jw.org referente a {monthName}.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="monthly-amount-input" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Valor Recebido no Mês (R$)
                </Label>
                <Input
                  id="monthly-amount-input"
                  type="text"
                  inputMode="numeric"
                  placeholder="0,00"
                  value={monthlyAmountInput ? (monthlyAmountInput.includes(",") ? monthlyAmountInput : handleBankInputFormat(monthlyAmountInput)) : ""}
                  onChange={(e) => setMonthlyAmountInput(handleBankInputFormat(e.target.value))}
                  className="h-10 text-base font-semibold"
                  autoFocus
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="jw-notes" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Observações (Opcional)
                </Label>
                <Textarea
                  id="jw-notes"
                  placeholder="Ex: Donativo transferido no dia 10 de outubro"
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

      {/* Modal para Lançar Retirada (Saída) */}
      <Dialog open={isWithdrawalOpen} onOpenChange={setIsWithdrawalOpen}>
        <DialogContent className="sm:max-w-[420px]" hideCloseButton>
          <form onSubmit={handleSaveWithdrawal}>
            <DialogHeader>
              <DialogTitle className="font-headline text-xl text-rose-700 flex items-center gap-2">
                <ArrowUpRight className="h-5 w-5 text-rose-600" />
                <span>Registrar Retirada (donate.jw.org)</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Informe o valor a ser retirado/deduzido do saldo total do donate.jw.org em {monthName}.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="withdrawal-amount-input" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Valor Solicitado / Retirado (R$)
                </Label>
                <Input
                  id="withdrawal-amount-input"
                  type="text"
                  inputMode="numeric"
                  placeholder="0,00"
                  value={withdrawalInput ? (withdrawalInput.includes(",") ? withdrawalInput : handleBankInputFormat(withdrawalInput)) : ""}
                  onChange={(e) => setWithdrawalInput(handleBankInputFormat(e.target.value))}
                  className="h-10 text-base font-semibold border-rose-300 focus:ring-rose-500"
                  autoFocus
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="withdrawal-notes" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Motivo / Destino da Retirada
                </Label>
                <Textarea
                  id="withdrawal-notes"
                  placeholder="Ex: Remessa para a Filial / Transferência de saldo"
                  value={withdrawalNotesInput}
                  onChange={(e) => setWithdrawalNotesInput(e.target.value)}
                  className="resize-none text-xs min-h-[60px]"
                />
              </div>

              <div className="p-3 bg-rose-50 border border-rose-200/80 rounded-xl text-xs text-rose-900">
                Este valor será deduzido do saldo total do donate.jw.org e registrado no relatório.
              </div>
            </div>

            <DialogFooter className="gap-2 flex flex-col-reverse sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setIsWithdrawalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="bg-rose-600 hover:bg-rose-700 text-white font-semibold">
                Confirmar Retirada
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
