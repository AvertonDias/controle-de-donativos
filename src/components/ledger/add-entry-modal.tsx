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
import { Plus, UserCheck } from "lucide-react";
import { AppRole } from '@/lib/role-store';

interface AddEntryModalProps {
  onAdd: (entry: { 
    date: string; 
    worldwideWork: number; 
    congregation: number; 
    observations: string;
    status?: 'pending' | 'confirmed';
    createdByRole?: 'secretary' | 'accounts_servant';
    createdByName?: string;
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
  const [formData, setFormData] = useState({
    date: '',
    worldwideWork: '',
    congregation: '',
    observations: '',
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
    onAdd({
      date: formData.date,
      worldwideWork: parseFloat(formData.worldwideWork) || 0,
      congregation: parseFloat(formData.congregation) || 0,
      observations: formData.observations,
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
    });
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
        <DialogContent className="sm:max-w-[425px]">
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
                  Preencha os valores para a obra mundial e congregação para registrar o donativo.
                </DialogDescription>
              )}
            </DialogHeader>
            <div className="grid gap-6 py-6">
              <div className="space-y-2">
                <Label htmlFor="date" className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Data do Lançamento</Label>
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
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="worldwide" className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Obra Mundial</Label>
                  <Input
                    id="worldwide"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={formData.worldwideWork}
                    onChange={(e) => setFormData({ ...formData, worldwideWork: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="congregation" className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Congregação</Label>
                  <Input
                    id="congregation"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={formData.congregation}
                    onChange={(e) => setFormData({ ...formData, congregation: e.target.value })}
                  />
                </div>
              </div>

              {/* Campo de Total calculado */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Total do Lançamento</Label>
                <div className="p-3.5 bg-primary/5 rounded-xl border border-primary/20 flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Soma (Obra Mundial + Congregação)</span>
                  <span className="text-xl font-bold font-headline text-primary">
                    {((parseFloat(formData.worldwideWork) || 0) + (parseFloat(formData.congregation) || 0)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="observations" className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Observações</Label>
                <Textarea
                  id="observations"
                  placeholder="Ex: Refere-se à reunião de quinta-feira passada"
                  value={formData.observations}
                  onChange={(e) => setFormData({ ...formData, observations: e.target.value })}
                  className="resize-none"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" className="w-full bg-primary hover:bg-accent font-semibold py-6">
                {isAssistant ? "Enviar Contagem para Conferência" : "Adicionar Registro"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
