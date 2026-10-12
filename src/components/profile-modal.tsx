
'use client';

import * as React from 'react';
import { updateProfile, updatePassword, deleteUser, User, EmailAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { useAuth, useFirestore } from '@/firebase';
import { doc, deleteDoc, collection, getDocs } from 'firebase/firestore';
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
import { useTeamMembership, clearHelperMembership } from '@/lib/team-store';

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
  const [passwordForDelete, setPasswordForDelete] = React.useState('');
  const [showPasswordForDelete, setShowPasswordForDelete] = React.useState(false);
  const { toast } = useToast();
  const auth = useAuth();
  const firestore = useFirestore();
  const { isHelper } = useTeamMembership(user.uid);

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
      setPasswordForDelete('');
      setShowPasswordForDelete(false);
    }
  }, [open]);

  const handleDeleteAccount = async () => {
    setDeleteLoading(true);
    try {
      const isGoogleUser = user.providerData.some(p => p.providerId === 'google.com');

      // 1. Reautenticação segura do usuário
      if (!isGoogleUser) {
        if (!passwordForDelete) {
          toast({
            variant: 'destructive',
            title: 'Senha necessária',
            description: 'Por favor, insira sua senha atual para confirmar a exclusão da conta.',
          });
          setDeleteLoading(false);
          return;
        }
        const credential = EmailAuthProvider.credential(user.email!, passwordForDelete);
        await reauthenticateWithCredential(user, credential);
      } else {
        const provider = new GoogleAuthProvider();
        await reauthenticateWithPopup(user, provider);
      }

      // 2. Apaga de forma profunda todos os dados do usuário no Firestore
      if (firestore) {
        // Deletar o documento de configurações gerais
        const settingsRef = doc(firestore, 'users', user.uid, 'settings', 'general');
        await deleteDoc(settingsRef).catch(e => console.error("Erro ao deletar configurações:", e));

        // Deletar todas as entradas de doações de todos os meses de 2020 a 2032
        const deletePromises: Promise<void>[] = [];
        const currentYear = new Date().getFullYear();
        const startYear = Math.min(2020, currentYear - 2);
        const endYear = Math.max(2032, currentYear + 2);

        for (let year = startYear; year <= endYear; year++) {
          for (let month = 1; month <= 12; month++) {
            const monthStr = month.toString().padStart(2, '0');
            const entriesRef = collection(firestore, 'users', user.uid, 'donations', year.toString(), 'months', monthStr, 'entries');
            
            const deleteSubcollection = async () => {
              try {
                const snapshot = await getDocs(entriesRef);
                if (!snapshot.empty) {
                  const docDeletes = snapshot.docs.map(doc => deleteDoc(doc.ref));
                  await Promise.all(docDeletes);
                }
              } catch (e) {
                console.error(`Erro ao deletar registros de ${year}-${monthStr}:`, e);
              }
            };
            deletePromises.push(deleteSubcollection());
          }
        }
        await Promise.all(deletePromises);
      }

      // 3. Exclui definitivamente a conta de autenticação
      await deleteUser(user);
      
      toast({
        title: 'Conta excluída!',
        description: 'Sua conta de usuário e dados foram permanentemente removidos.',
      });
      onOpenChange(false);
      router.push('/register');
    } catch (error: any) {
      console.error("Erro ao excluir conta:", error);
      let message = error.message || 'Não foi possível excluir sua conta.';
      
      if (error.code === 'auth/requires-recent-login') {
        message = 'Por motivos de segurança, você precisa reautenticar para poder excluir sua conta.';
      } else if (error.code === 'auth/wrong-password') {
        message = 'A senha digitada está incorreta. Por favor, tente novamente.';
      } else if (error.code === 'auth/user-mismatch') {
        message = 'A credencial fornecida não corresponde ao usuário conectado.';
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
      <DialogContent className="sm:max-w-[425px] max-h-[90vh] flex flex-col p-6">
        <form onSubmit={handleUpdate} className="flex flex-col h-full overflow-hidden">
          <DialogHeader className="shrink-0 pb-2">
            <DialogTitle className="font-headline text-2xl text-primary">Configurar Perfil</DialogTitle>
            <DialogDescription>
              Atualize suas informações básicas de conta.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-6 py-4 overflow-y-auto flex-1 pr-1">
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
                  <p className="text-[11px] text-destructive font-medium leading-relaxed">
                    Aviso: Esta ação é irreversível. Excluirá permanentemente seus dados do livro-caixa e o seu cadastro de login.
                  </p>
                  
                  {user.providerData.some(p => p.providerId === 'google.com') ? (
                    <p className="text-[10px] text-slate-500 leading-normal">
                      Sua conta é vinculada ao Google. Ao clicar em excluir, uma janela popup se abrirá para que você reautentique com sua conta Google com segurança antes de remover o cadastro.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor="delete-confirm-password" className="text-[10px] text-slate-600 font-bold uppercase tracking-wide">
                        Sua Senha Atual
                      </Label>
                      <div className="relative">
                        <Input
                          id="delete-confirm-password"
                          type={showPasswordForDelete ? "text" : "password"}
                          value={passwordForDelete}
                          onChange={(e) => setPasswordForDelete(e.target.value)}
                          placeholder="Digite sua senha para confirmar"
                          className="pr-10 h-9 text-xs rounded-lg border-destructive/20 focus-visible:ring-destructive bg-white"
                        />
                        <button
                          type="button"
                          className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                          onClick={() => setShowPasswordForDelete(!showPasswordForDelete)}
                        >
                          {showPasswordForDelete ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="flex-1 h-9 rounded-lg font-semibold text-slate-600 hover:bg-slate-100 text-xs border border-slate-200 bg-white"
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setPasswordForDelete('');
                      }}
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
          <DialogFooter className="shrink-0 pt-3 border-t">
            <Button type="submit" className="w-full bg-primary hover:bg-accent font-bold py-6 shadow-lg shadow-primary/20" disabled={loading}>
              {loading ? 'Salvando...' : 'Salvar Alterações'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
