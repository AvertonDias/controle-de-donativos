
'use client';

import * as React from 'react';
import { updateProfile, updatePassword, deleteUser, User } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useUserSettings } from '@/lib/settings-store';

interface ProfileModalProps {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileModal({ user, open, onOpenChange }: ProfileModalProps) {
  const router = useRouter();
  const { settings } = useUserSettings(user.uid);
  const [name, setName] = React.useState(user.displayName || '');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const { toast } = useToast();
  const auth = useAuth();

  // Atualiza o nome local quando o usuário do firebase mudar
  React.useEffect(() => {
    if (user.displayName) {
      setName(user.displayName);
    }
  }, [user.displayName]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Atualizar nome se mudou
      if (name !== user.displayName) {
        await updateProfile(user, { displayName: name });
      }

      // Atualizar senha se fornecida
      if (password) {
        if (password !== confirmPassword) {
          throw new Error('As senhas não coincidem');
        }
        if (password.length < 6) {
          throw new Error('A senha deve ter pelo menos 6 caracteres');
        }
        await updatePassword(user, password);
      }

      toast({
        title: 'Perfil atualizado!',
        description: 'Suas alterações foram salvas com sucesso.',
      });
      onOpenChange(false);
      setPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      let message = error.message || 'Não foi possível salvar as alterações.';
      
      if (error.code === 'auth/requires-recent-login') {
        message = 'Para alterar a senha, você precisa ter feito login recentemente. Por favor, saia e entre novamente.';
      }

      toast({
        variant: 'destructive',
        title: 'Erro ao atualizar',
        description: message,
      });
    } finally {
      setLoading(false);
    }
  };

  // Reseta confirmação de exclusão quando o modal fecha
  React.useEffect(() => {
    if (!open) {
      setShowDeleteConfirm(false);
    }
  }, [open]);

  const handleDeleteAccount = async () => {
    setDeleteLoading(true);
    try {
      await deleteUser(user);
      toast({
        title: 'Conta excluída!',
        description: 'Sua conta de usuário foi permanentemente removida.',
      });
      onOpenChange(false);
      router.push('/register');
    } catch (error: any) {
      let message = error.message || 'Não foi possível excluir sua conta.';
      
      if (error.code === 'auth/requires-recent-login') {
        message = 'Por motivos de segurança, você precisa ter feito login recentemente para excluir sua conta. Por favor, saia e faça login novamente.';
      }

      toast({
        variant: 'destructive',
        title: 'Erro ao excluir conta',
        description: message,
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <form onSubmit={handleUpdate}>
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl text-primary">Configurar Perfil</DialogTitle>
            <DialogDescription>
              Atualize suas informações básicas de conta.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-6 py-6">
            <div className="space-y-2">
              <Label htmlFor="profile-name" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Nome Completo</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Seu nome"
                required
                autoComplete="name"
              />
            </div>

            {settings?.acceptedTermsAt && (
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 flex items-start gap-2.5">
                <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-slate-700 leading-none">Privacidade & LGPD</p>
                  <p className="text-[10px] text-slate-500 leading-normal">
                    Você aceitou os Termos de Uso e a Política de Privacidade em{" "}
                    <span className="font-semibold text-slate-600">
                      {new Date(settings.acceptedTermsAt).toLocaleDateString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>.
                  </p>
                  <p className="text-[9px] text-slate-400 font-mono">Versão: {settings.acceptedTermsVersion || "v1_2026-07"}</p>
                </div>
              </div>
            )}
            <div className="space-y-4 border-t pt-4">
              <div className="flex flex-col gap-1">
                <h4 className="text-sm font-bold text-primary">Segurança</h4>
                <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">Alterar Senha</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-password">Nova Senha</Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Deixe em branco para manter"
                    autoComplete="new-password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirmar Nova Senha</Label>
                <div className="relative">
                  <Input
                    id="confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a nova senha"
                    autoComplete="new-password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Zona de Perigo */}
            <div className="space-y-4 border-t border-destructive/20 pt-4">
              <div className="flex flex-col gap-1">
                <h4 className="text-sm font-bold text-destructive">Zona de Perigo</h4>
                <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">Exclusão de Conta</p>
              </div>
              
              {!showDeleteConfirm ? (
                <Button
                  type="button"
                  variant="destructive"
                  className="w-full h-10 rounded-xl font-bold border border-destructive/30 bg-destructive/5 text-destructive hover:bg-destructive hover:text-white transition-all text-xs"
                  onClick={() => setShowDeleteConfirm(true)}
                  disabled={loading || deleteLoading}
                >
                  Excluir minha conta
                </Button>
              ) : (
                <div className="bg-destructive/5 border border-destructive/20 rounded-xl p-3 space-y-3">
                  <p className="text-xs text-destructive font-semibold leading-relaxed">
                    Aviso: Esta ação é irreversível e excluirá permanentemente sua conta de usuário.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="flex-1 h-9 rounded-lg font-semibold text-slate-600 hover:bg-slate-100 text-xs"
                      onClick={() => setShowDeleteConfirm(false)}
                      disabled={deleteLoading}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="flex-1 h-9 rounded-lg font-bold bg-destructive text-white hover:bg-destructive/95 text-xs"
                      onClick={handleDeleteAccount}
                      disabled={deleteLoading}
                    >
                      {deleteLoading ? 'Excluindo...' : 'Sim, Excluir'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" className="w-full bg-primary hover:bg-accent font-bold py-6 shadow-lg shadow-primary/20" disabled={loading}>
              {loading ? 'Salvando...' : 'Salvar Alterações'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
