"use client";

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, UserCheck, FileText, DollarSign } from "lucide-react";
import { AppRole } from '@/lib/role-store';
import { cn } from '@/lib/utils';
import { parseCurrencyToNumber, handleBankInputFormat } from '@/lib/currency';

interface AddEntryModalProps {
  onAdd: (entry: { 
    date: string; 
    worldwideWork: number; 
    congregation: number; 
    observations: string;
    status?: 'pending' | 'confirmed';
    createdByRole?: 'secretary' | 'accounts_servant';
    createdByName?: string;
    filledBy?: string;
    checkedBy?: string;
    entryType?: 'values' | 'observation_only';
  }) => void;
  role?: AppRole;
  creatorName?: string;
  isTeamMode?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  initialDate?: string;
  fixedDate?: boolean;
}

export function AddEntryModal({ 
  onAdd, 
  role = 'secretary', 
  creatorName, 
  isTeamMode = false,
  open: externalOpen,
  onOpenChange: externalOnOpenChange,
  initialDate,
  fixedDate = false
}: AddEntryModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = externalOpen !== undefined;
  const open = isControlled ? externalOpen : internalOpen;
  const setOpen = (value: boolean) => {
    if (isControlled && externalOnOpenChange) {
      externalOnOpenChange(value);
    } else {
      setInternalOpen(value);
    }
  };

  const isAssistant = isTeamMode && role === 'accounts_servant';
  const [entryType, setEntryType] = useState<'values' | 'observation_only'>('values');
  const [formData, setFormData] = useState({
    date: '',
    worldwideWork: '',
    congregation: '',
    observations: '',
    filledBy: '',
    checkedBy: '',
  });

  // Define a data padrão como "hoje" ou initialDate ao abrir
  useEffect(() => {
    const getBrasiliaDate = () => {
      const now = new Date();
      return new Intl.DateTimeFormat('fr-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(now);
    };
    
    if (open) {
      setFormData(prev => ({ 
        ...prev, 
        date: initialDate || getBrasiliaDate() 
      }));
    }
  }, [open, initialDate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isPending = isTeamMode;
    const isObsOnly = entryType === 'observation_only';

    onAdd({
      date: formData.date,
      worldwideWork: isObsOnly ? 0 : parseCurrencyToNumber(formData.worldwideWork),
      congregation: isObsOnly ? 0 : parseCurrencyToNumber(formData.congregation),
      observations: formData.observations,
      filledBy: formData.filledBy?.trim() || undefined,
      checkedBy: formData.checkedBy?.trim() || undefined,
      entryType: isObsOnly ? 'observation_only' : 'values',
      status: isPending ? 'pending' : 'confirmed',
      createdByRole: isAssistant ? 'accounts_servant' : 'secretary',
      createdByName: creatorName || (isAssistant ? 'Servo de Contas' : 'Secretário'),
    });
    
    // Resetar campos mantendo a data de hoje
    const now = new Date();
    const today = new Intl.DateTimeFormat('fr-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);

    setFormData({
      date: today,
      worldwideWork: '',
      congregation: '',
      observations: '',
      filledBy: '',
      checkedBy: '',
    });
    setEntryType('values');
    setOpen(false);
  };

  return (
    <>
      {!isControlled && (
        <Button onClick={() => setInternalOpen(true)} id="add-entry-btn" className="rounded-full h-14 w-14 shadow-lg fixed bottom-8 right-8 bg-primary hover:bg-accent transition-all z-40">
          <Plus className="h-6 w-6" />
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[480px] max-h-[92vh] overflow-y-auto" hideCloseButton>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle className="font-headline text-2xl text-primary">Novo Recibo</DialogTitle>
              {isTeamMode ? (
                isAssistant ? (
                  <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200/80 px-2.5 py-1.5 rounded-lg mt-1 font-medium">
                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>Lançamento do Ajudante • Ficará aguardando conferência do Secretário.</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs text-blue-700 bg-blue-50 border border-blue-200/80 px-2.5 py-1.5 rounded-lg mt-1 font-medium">
                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <span>Modo Equipe • Ficará aguardando o Servo de Contas conferir e confirmar o valor.</span>
                  </div>
                )
              ) : (
                <DialogDescription className="sr-only">
                  Preencha os valores para a obra mundial e congregação ou registre apenas observações para o donativo.
                </DialogDescription>
              )}
            </DialogHeader>

            <div className="grid gap-5 py-4">
              {/* Seletor: Valores e Observações OU Apenas Observação */}
              <div className="flex p-1 bg-muted/70 rounded-xl gap-1 border border-border/40">
                <button
                  type="button"
                  onClick={() => setEntryType('values')}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs rounded-lg transition-all font-semibold",
                    entryType === 'values' 
                      ? "bg-white text-primary shadow-xs font-bold" 
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <DollarSign className="h-3.5 w-3.5" />
                  <span>Valores e Observações</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEntryType('observation_only')}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs rounded-lg transition-all font-semibold",
                    entryType === 'observation_only' 
                      ? "bg-white text-primary shadow-xs font-bold" 
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Apenas Observação</span>
                </button>
              </div>

              {/* Data do Lançamento */}
              <div className="space-y-1.5">
                <Label htmlFor="date" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Data do Lançamento
                </Label>
                <Input
                  id="date"
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  disabled={fixedDate}
                  className={fixedDate ? "bg-muted cursor-not-allowed opacity-80" : ""}
                  required
                />
              </div>

              {/* Se for modo 'values' */}
              {entryType === 'values' ? (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="worldwide" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Obra Mundial
                      </Label>
                      <Input
                        id="worldwide"
                        type="text"
                        inputMode="numeric"
                        placeholder="0,00"
                        value={formData.worldwideWork ? (formData.worldwideWork.includes(",") ? formData.worldwideWork : handleBankInputFormat(formData.worldwideWork)) : ""}
                        onChange={(e) => setFormData({ ...formData, worldwideWork: handleBankInputFormat(e.target.value) })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="congregation" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Congregação
                      </Label>
                      <Input
                        id="congregation"
                        type="text"
                        inputMode="numeric"
                        placeholder="0,00"
                        value={formData.congregation ? (formData.congregation.includes(",") ? formData.congregation : handleBankInputFormat(formData.congregation)) : ""}
                        onChange={(e) => setFormData({ ...formData, congregation: handleBankInputFormat(e.target.value) })}
                      />
                    </div>
                  </div>

                  {/* Campo de Total calculado */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Total do Lançamento
                    </Label>
                    <div className="p-3 bg-primary/5 rounded-xl border border-primary/20 flex items-center justify-between">
                      <span className="text-xs font-semibold text-muted-foreground">Soma (Obra Mundial + Congregação)</span>
                      <span className="text-lg font-bold font-headline text-primary">
                        {(parseCurrencyToNumber(formData.worldwideWork) + parseCurrencyToNumber(formData.congregation)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-3 bg-primary/5 rounded-xl border border-primary/20 text-xs text-muted-foreground">
                  <p className="font-semibold text-primary mb-0.5">Lançamento de Apenas Observação</p>
                  <p>Este recibo será salvo com valores zerados (R$ 0,00) servindo para notas, justificativas ou avisos da data.</p>
                </div>
              )}

              {/* Observações */}
              <div className="space-y-1.5">
                <Label htmlFor="observations" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {entryType === 'observation_only' ? 'Observações / Justificativa *' : 'Observações (Opcional)'}
                </Label>
                <Textarea
                  id="observations"
                  placeholder={entryType === 'observation_only' ? "Escreva aqui a observação ou motivo..." : "Ex: Refere-se à reunião de quinta-feira passada"}
                  value={formData.observations}
                  onChange={(e) => setFormData({ ...formData, observations: e.target.value })}
                  className="resize-none min-h-[70px]"
                  required={entryType === 'observation_only'}
                />
              </div>

              {/* Identificação de Conferência: Preenchido por e Conferido por */}
              <div className="pt-3 border-t border-border/60 space-y-2.5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Controle de Nomes (Opcional)
                  </p>
                  <p className="text-[11px] text-muted-foreground/70">
                    Estes nomes são para controle interno e não aparecerão no relatório final.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="filledBy" className="text-xs font-medium text-foreground">
                      Preenchido por
                    </Label>
                    <Input
                      id="filledBy"
                      placeholder="Ex: Nome do irmão"
                      value={formData.filledBy}
                      onChange={(e) => setFormData({ ...formData, filledBy: e.target.value })}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="checkedBy" className="text-xs font-medium text-foreground">
                      Conferido por
                    </Label>
                    <Input
                      id="checkedBy"
                      placeholder="Ex: Nome do conferente"
                      value={formData.checkedBy}
                      onChange={(e) => setFormData({ ...formData, checkedBy: e.target.value })}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="pt-2 flex flex-col-reverse sm:flex-row gap-2">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setOpen(false)}
                className="w-full sm:w-auto font-semibold py-5 text-muted-foreground hover:text-foreground"
              >
                Cancelar
              </Button>
              <Button type="submit" className="w-full sm:flex-1 bg-primary hover:bg-accent font-semibold py-5">
                {isAssistant ? "Enviar Contagem para Conferência" : "Adicionar Registro"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
