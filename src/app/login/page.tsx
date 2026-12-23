"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { 
  signInWithEmailAndPassword, 
  sendPasswordResetEmail,
  getAdditionalUserInfo,
  deleteUser
} from "firebase/auth";
import { useAuth, useFirestore } from "@/firebase";
import { signInWithGoogleUnified, isGoogleAuthCancelled } from "@/lib/auth-google";
import { acceptHelperInvite, savePendingInviteToken, getPendingInviteToken, isValidInviteToken } from "@/lib/team-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Chrome, Eye, EyeOff, ShieldAlert, KeyRound, UserCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { AppVersionLabel } from "@/components/app-version-label";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [inviteId, setInviteId] = useState<string | null>(null);
  const [safeRedirect, setSafeRedirect] = useState<string | null>(null);
  
  const auth = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const validateRedirectPath = (raw: string | null): string | null => {
    if (!raw) return null;
    const trimmed = raw.trim();
    return /^\/transfer\?id=[a-zA-Z0-9_-]{8,128}$/.test(trimmed) ? trimmed : null;
  };

  useEffect(() => {
    let activeInvite: string | null = null;
    let nextRedirect: string | null = null;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const invite = params.get('invite');
      nextRedirect = validateRedirectPath(params.get('redirect'));
      setSafeRedirect(nextRedirect);

      if (invite && isValidInviteToken(invite)) {
        activeInvite = invite.trim();
        setInviteId(activeInvite);
        savePendingInviteToken(activeInvite);
      } else {
        const pending = getPendingInviteToken();
        if (pending) {
          activeInvite = pending;
          setInviteId(pending);
        }
      }
    }

    // Se já estiver autenticado e houver convite, vincula e redireciona
    if (auth.currentUser) {
      if (activeInvite && firestore) {
        acceptHelperInvite(firestore, activeInvite, {
          uid: auth.currentUser.uid,
          email: auth.currentUser.email,
          displayName: auth.currentUser.displayName,
          emailVerified: auth.currentUser.emailVerified,
        }).then((res) => {
          if (res.ok) {
            toast({
              title: "Conectado à congregação!",
              description: "Você foi vinculado como Servo de Contas (Ajudante).",
            });
          } else if (res.reason) {
            toast({
              variant: "destructive",
              title: "Convite não aplicado",
              description: res.reason,
            });
          }
          router.push(nextRedirect || "/");
        });
      } else {
        router.push(nextRedirect || "/");
      }
    }
  }, [auth.currentUser, firestore, router, toast]);

  // Monitora as tentativas gravadas no localStorage para o email atual
  useEffect(() => {
    if (!email) {
      setAttempts(0);
      setIsLocked(false);
      return;
    }
    const savedAttempts = localStorage.getItem(`login_attempts_${email}`);
    const count = savedAttempts ? parseInt(savedAttempts, 10) : 0;
    setAttempts(count);
    if (count >= 5) {
      setIsLocked(true);
    } else {
      setIsLocked(false);
    }
  }, [email]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    // Se já estiver bloqueado
    if (isLocked) {
      toast({
        variant: "destructive",
        title: "Acesso bloqueado temporariamente",
        description: "Você excedeu o limite de 5 tentativas com senha incorreta. Use a recuperação de senha por e-mail.",
      });
      return;
    }

    setLoading(true);
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      // Sucesso! Limpa as tentativas do localStorage
      localStorage.removeItem(`login_attempts_${email}`);

      if (inviteId && firestore) {
        const res = await acceptHelperInvite(firestore, inviteId, {
          uid: userCredential.user.uid,
          email: userCredential.user.email,
          displayName: userCredential.user.displayName,
          emailVerified: userCredential.user.emailVerified,
        });
        if (res.ok) {
          toast({
            title: "Conectado à congregação!",
            description: "Você foi vinculado como Servo de Contas (Ajudante).",
          });
        } else {
          toast({
            variant: "destructive",
            title: "Convite não aplicado",
            description: res.reason || "Solicite um novo link ao Secretário.",
          });
        }
      }

      router.push(safeRedirect || "/");
    } catch (error: any) {
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      localStorage.setItem(`login_attempts_${email}`, newAttempts.toString());
      
      if (newAttempts >= 5) {
        setIsLocked(true);
        toast({
          variant: "destructive",
          title: "Limite de tentativas excedido!",
          description: "Esta conta foi temporariamente bloqueada por segurança após 5 tentativas incorretas. Redefina sua senha por e-mail para recuperar o acesso.",
        });
      } else {
        toast({
          variant: "destructive",
          title: "Erro ao entrar",
          description: `E-mail ou senha incorretos. Tentativa ${newAttempts} de 5.`,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!email) {
      toast({
        variant: "destructive",
        title: "E-mail necessário",
        description: "Por favor, digite seu e-mail no campo acima para receber o link de recuperação.",
      });
      return;
    }

    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, email);
      toast({
        title: "E-mail de recuperação enviado!",
        description: `Enviamos um link para ${email} redefinir sua senha de forma segura.`,
      });
      // Após enviar a redefinição, damos uma colher de chá e resetamos as tentativas locais
      localStorage.removeItem(`login_attempts_${email}`);
      setAttempts(0);
      setIsLocked(false);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Erro ao enviar e-mail",
        description: "Verifique se o e-mail digitado está correto.",
      });
    } finally {
      setSendingReset(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      const result = await signInWithGoogleUnified(auth);
      const additionalInfo = getAdditionalUserInfo(result);
      
      if (additionalInfo?.isNewUser) {
        // Se for um novo usuário, significa que ele não estava cadastrado previamente.
        // Nós removemos a conta recém-criada imediatamente para evitar o cadastro direto pela tela de login.
        await deleteUser(result.user);
        toast({
          variant: "destructive",
          title: "Conta não cadastrada",
          description: "Nenhuma conta correspondente ao seu e-mail foi encontrada. Por favor, crie sua conta na tela de cadastro antes de fazer o login.",
        });
        return;
      }

      if (inviteId && firestore) {
        const res = await acceptHelperInvite(firestore, inviteId, {
          uid: result.user.uid,
          email: result.user.email,
          displayName: result.user.displayName,
          emailVerified: result.user.emailVerified,
        });
        if (res.ok) {
          toast({
            title: "Conectado à congregação!",
            description: "Você foi vinculado como Servo de Contas (Ajudante).",
          });
        } else {
          toast({
            variant: "destructive",
            title: "Convite não aplicado",
            description: res.reason || "Solicite um novo link ao Secretário.",
          });
        }
      }

      router.push(safeRedirect || "/");
    } catch (error: any) {
      if (isGoogleAuthCancelled(error)) {
        return;
      }
      console.error("Erro no login com Google:", error);
      const rawCode = error?.code || error?.message || "desconhecido";
      const safeCode = String(rawCode)
        .replace(/Bearer\s+\S+/gi, "[oculto]")
        .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?/g, "[oculto]")
        .slice(0, 120);
      toast({
        variant: "destructive",
        title: "Erro com Google",
        description: `Não foi possível entrar com sua conta Google (código: ${safeCode}).`,
      });
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center bg-slate-50/50 px-4 py-8">
      <Card className="w-full max-w-md shadow-xl border-slate-100 rounded-2xl bg-white">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <div className="relative h-16 w-16 overflow-hidden rounded-xl shadow-lg shadow-primary/20">
              <Image 
                src="/Icon.png" 
                alt="Logo App" 
                fill 
                sizes="64px"
                priority
                className="object-cover"
              />
            </div>
          </div>
          <CardTitle className="text-3xl font-headline font-bold text-primary">Bem-vindo</CardTitle>
          <CardDescription>
            Acesse o sistema de Controle de Donativos
          </CardDescription>

          {inviteId && (
            <div className="mt-3 p-3 bg-primary/10 border border-primary/20 rounded-xl text-primary flex items-center gap-2.5 text-left animate-in fade-in">
              <div className="p-1.5 bg-primary text-white rounded-lg shrink-0">
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <h5 className="font-bold text-xs">Convite de Ajudante</h5>
                <p className="text-[11px] text-muted-foreground leading-tight">
                  Faça login para se vincular como <strong>Servo de Contas (Ajudante)</strong> desta congregação.
                </p>
              </div>
            </div>
          )}
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input 
                id="email" 
                type="email" 
                placeholder="seu@email.com" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required 
                autoComplete="email username"
                className="h-11 rounded-xl"
              />
            </div>

            {isLocked ? (
              <div className="bg-destructive/5 border border-destructive/20 rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-destructive">
                  <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold text-xs uppercase tracking-wider">Acesso Bloqueado</h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Por segurança, esta conta foi bloqueada temporariamente neste navegador após <strong>5 erros de senha</strong> seguidos.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={handleSendResetEmail}
                  disabled={sendingReset}
                  className="w-full gap-2 h-10 font-bold text-xs rounded-lg bg-destructive text-white hover:bg-destructive/90"
                >
                  <KeyRound className="h-4 w-4" />
                  {sendingReset ? "Enviando e-mail..." : "Receber link de redefinição por e-mail"}
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Senha</Label>
                  <Link 
                    href="/forgot-password" 
                    className="text-xs text-primary hover:underline font-medium"
                  >
                    Esqueceu a senha?
                  </Link>
                </div>
                <div className="relative">
                  <Input 
                    id="password" 
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required 
                    autoComplete="current-password"
                    className="pr-10 h-11 rounded-xl"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-3.5 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {attempts > 0 && (
                  <p className="text-[11px] text-amber-600 font-medium">
                    Tentativas incorretas: {attempts} de 5 (bloqueio automático após o limite)
                  </p>
                )}
              </div>
            )}

            <Button 
              type="submit" 
              className="w-full h-11 font-bold rounded-xl mt-2" 
              disabled={loading || isLocked}
            >
              {loading ? "Entrando..." : "Entrar"}
            </Button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-slate-100" />
            </div>
            <div className="relative flex justify-center text-[10px] uppercase tracking-wider font-bold">
              <span className="bg-white px-3 text-slate-400">Ou continue com</span>
            </div>
          </div>
          <Button 
            variant="outline" 
            className="w-full h-11 font-medium gap-2 border-slate-200 hover:bg-slate-50 transition-colors rounded-xl text-xs"
            onClick={handleGoogleLogin}
          >
            <Chrome className="h-4 w-4" />
            Entrar com Google
          </Button>
        </CardContent>
        <CardFooter className="flex flex-col space-y-3 pt-0">
          <div className="text-center text-xs text-slate-500">
            Não tem uma conta?{" "}
            <Link
              href={
                inviteId
                  ? `/register?invite=${encodeURIComponent(inviteId)}`
                  : safeRedirect
                  ? `/register?redirect=${encodeURIComponent(safeRedirect)}`
                  : "/register"
              }
              className="text-primary hover:underline font-bold"
            >
              Cadastre-se agora
            </Link>
          </div>
          <AppVersionLabel className="text-[11px] text-slate-400 text-center" />
        </CardFooter>
      </Card>
    </div>
  );
}
