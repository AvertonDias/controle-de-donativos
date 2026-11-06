"use client";

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LedgerEntry } from '@/lib/ledger-store';
import { FileText, DollarSign } from "lucide-react";
import { cn } from '@/lib/utils';
import { parseCurrencyToNumber, handleBankInputFormat } from '@/lib/currency';

interface EditEntryModalProps {
  entry: LedgerEntry | null;
  onClose: () => void;
  onUpdate: (id: string, originalDate: string, entry: Omit<LedgerEntry, 'id' | 'dailySum' | 'createdAt'>) => void;
}

export function EditEntryModal({ entry, onClose, onUpdate }: EditEntryModalProps) {
  const [entryType, setEntryType] = useState<'values' | 'observation_only'>('values');
  const [formData, setFormData] = useState({
    date: '',
    worldwideWork: '',
    congregation: '',
    observations: '',
    filledBy: '',
    checkedBy: '',
  });

  useEffect(() => {
    if (entry) {
      const isObsOnly = entry.entryType === 'observation_only' || 
        (entry.worldwideWork === 0 && entry.congregation === 0 && Boolean(entry.observations));
      
      setEntryType(isObsOnly ? 'observation_only' : 'values');
      setFormData({
        date: entry.date,
        worldwideWork: entry.worldwideWork ? handleBankInputFormat(entry.worldwideWork) : '',
        congregation: entry.congregation ? handleBankInputFormat(entry.congregation) : '',
        observations: entry.observations || '',
        filledBy: entry.filledBy || '',
        checkedBy: entry.checkedBy || '',
      });
    }
  }, [entry]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entry) return;

    const isObsOnly = entryType === 'observation_only';

    onUpdate(entry.id, entry.date, {
      date: formData.date,
      worldwideWork: isObsOnly ? 0 : parseCurrencyToNumber(formData.worldwideWork),
      congregation: isObsOnly ? 0 : parseCurrencyToNumber(formData.congregation),
      observations: formData.observations,
      filledBy: formData.filledBy?.trim() || undefined,
      checkedBy: formData.checkedBy?.trim() || undefined,
      entryType: isObsOnly ? 'observation_only' : 'values',
      status: entry.status,
      createdByRole: entry.createdByRole,
      createdByName: entry.createdByName,
      confirmedAt: entry.confirmedAt,
      confirmedBy: entry.confirmedBy,
    });
    onClose();
  };

  return (
    <Dialog open={!!entry} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[480px] max-h-[92vh] overflow-y-auto" hideCloseButton>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl text-primary">Editar Registro</DialogTitle>
            <DialogDescription className="sr-only">
              Altere as informações do registro de donativo selecionado.
            </DialogDescription>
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
              <Label htmlFor="edit-date" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Data do Lançamento
              </Label>
              <Input
                id="edit-date"
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                required
              />
            </div>

            {entryType === 'values' ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-worldwide" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Obra Mundial
                    </Label>
                    <Input
                      id="edit-worldwide"
                      type="text"
                      inputMode="numeric"
                      placeholder="0,00"
                      value={formData.worldwideWork ? (formData.worldwideWork.includes(",") ? formData.worldwideWork : handleBankInputFormat(formData.worldwideWork)) : ""}
                      onChange={(e) => setFormData({ ...formData, worldwideWork: handleBankInputFormat(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-congregation" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Congregação
                    </Label>
                    <Input
                      id="edit-congregation"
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
                    <span className="text-xl font-bold font-headline text-primary">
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
              <Label htmlFor="edit-observations" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {entryType === 'observation_only' ? 'Observações / Justificativa *' : 'Observações (Opcional)'}
              </Label>
              <Textarea
                id="edit-observations"
                placeholder={entryType === 'observation_only' ? "Escreva aqui a observação ou motivo..." : "Notas sobre este registro"}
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
                  <Label htmlFor="edit-filledBy" className="text-xs font-medium text-foreground">
                    Preenchido por
                  </Label>
                  <Input
                    id="edit-filledBy"
                    placeholder="Ex: Nome do irmão"
                    value={formData.filledBy}
                    onChange={(e) => setFormData({ ...formData, filledBy: e.target.value })}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-checkedBy" className="text-xs font-medium text-foreground">
                    Conferido por
                  </Label>
                  <Input
                    id="edit-checkedBy"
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
              onClick={onClose}
              className="w-full sm:w-auto font-semibold py-5 text-muted-foreground hover:text-foreground"
            >
              Cancelar
            </Button>
            <Button type="submit" className="w-full sm:flex-1 bg-primary hover:bg-accent font-semibold py-5">
              Salvar Alterações
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
