
"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { 
  createUserWithEmailAndPassword, 
  updateProfile
} from "firebase/auth";
import { useAuth, useFirestore } from "@/firebase";
import { signInWithGoogleUnified, isGoogleAuthCancelled } from "@/lib/auth-google";
import { doc, setDoc } from "firebase/firestore";
import { acceptHelperInvite, savePendingInviteToken, getPendingInviteToken, isValidInviteToken } from "@/lib/team-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Chrome, Eye, EyeOff, ShieldCheck, FileText, UserCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [inviteId, setInviteId] = useState<string | null>(null);
  const [safeRedirect, setSafeRedirect] = useState<string | null>(null);
  
  // Estados para LGPD e Termos
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);

  const auth = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const isSubmittingRef = useRef(false);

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

    // Se o usuário já estiver logado (fora de um cadastro ativo) e chegou aqui com convite, vincula e redireciona
    if (auth.currentUser && !isSubmittingRef.current) {
      const currentInvite = activeInvite || inviteId || getPendingInviteToken();
      if (currentInvite && firestore) {
        acceptHelperInvite(firestore, currentInvite, {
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
  }, [auth.currentUser, firestore, inviteId, router, toast]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!acceptedTerms) {
      toast({
        variant: "destructive",
        title: "Termos não aceitos",
        description: "Você precisa ler e aceitar os Termos de Uso e a Política de Privacidade para continuar.",
      });
      return;
    }

    if (password !== confirmPassword) {
      toast({
        variant: "destructive",
        title: "Erro",
        description: "As senhas não coincidem.",
      });
      return;
    }
    setLoading(true);
    isSubmittingRef.current = true;
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(userCredential.user, { displayName: name });

      // Salva aceite dos termos para não abrir popups invasivos
      const now = new Date().toISOString();
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(`donativos_terms_accepted_${userCredential.user.uid}`, 'true');
        } catch {
          // Ignora indisponibilidade de armazenamento local
        }
      }
      try {
        const userSettingsRef = doc(firestore, 'users', userCredential.user.uid, 'settings', 'general');
        await setDoc(userSettingsRef, {
          acceptedTermsAt: now,
          acceptedTermsVersion: "v1_2026-07",
        }, { merge: true });
      } catch (err) {
        // Ignora erro silencioso
      }

      if (inviteId && firestore) {
        const res = await acceptHelperInvite(firestore, inviteId, {
          uid: userCredential.user.uid,
          email: userCredential.user.email,
          displayName: name,
          emailVerified: userCredential.user.emailVerified,
        });
        if (res.ok) {
          toast({
            title: "Conectado à congregação!",
            description: "Você foi vinculado com sucesso como Servo de Contas (Ajudante).",
          });
        } else {
          toast({
            variant: "destructive",
            title: "Convite não aplicado",
            description: res.reason || "Solicite um novo link ao Secretário.",
          });
        }
        router.push(safeRedirect || "/");
        return;
      }

      router.push(safeRedirect || "/register/complete");
    } catch (error: any) {
      isSubmittingRef.current = false;
      toast({
        variant: "destructive",
        title: "Erro ao cadastrar",
        description: error.message || "Não foi possível criar sua conta.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRegister = async () => {
    if (!acceptedTerms) {
      toast({
        variant: "destructive",
        title: "Termos não aceitos",
        description: "Por favor, aceite os Termos de Uso e a Política de Privacidade antes de se cadastrar com o Google.",
      });
      return;
    }

    isSubmittingRef.current = true;
    try {
      const result = await signInWithGoogleUnified(auth);

      // Salva aceite dos termos
      const now = new Date().toISOString();
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(`donativos_terms_accepted_${result.user.uid}`, 'true');
        } catch {
          // Ignora indisponibilidade de armazenamento local
        }
      }
      try {
        const userSettingsRef = doc(firestore, 'users', result.user.uid, 'settings', 'general');
        await setDoc(userSettingsRef, {
          acceptedTermsAt: now,
          acceptedTermsVersion: "v1_2026-07",
        }, { merge: true });
      } catch (err) {
        // Ignora erro silencioso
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
            description: "Você foi vinculado com sucesso como Servo de Contas (Ajudante).",
          });
        } else {
          toast({
            variant: "destructive",
            title: "Convite não aplicado",
            description: res.reason || "Solicite um novo link ao Secretário.",
          });
        }
        router.push(safeRedirect || "/");
        return;
      }

      router.push(safeRedirect || "/register/complete");
    } catch (error: any) {
      isSubmittingRef.current = false;
      if (isGoogleAuthCancelled(error)) {
        return;
      }
      const rawCode = error?.code || error?.message || "desconhecido";
      const safeCode = String(rawCode)
        .replace(/Bearer\s+\S+/gi, "[oculto]")
        .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?/g, "[oculto]")
        .slice(0, 120);
      toast({
        variant: "destructive",
        title: "Erro com Google",
        description: `Não foi possível cadastrar com sua conta Google (código: ${safeCode}).`,
      });
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center bg-background px-4 py-8">
      <Card className="w-full max-w-md shadow-xl border-primary/10">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <div className="relative h-16 w-16 overflow-hidden rounded-xl shadow-lg shadow-primary/20">
              <Image 
                src="/Icon.png" 
                alt="Logo App" 
                fill 
                sizes="64px"
                className="object-cover"
              />
            </div>
          </div>
          <CardTitle className="text-3xl font-headline font-bold text-primary">Criar Conta</CardTitle>
          <CardDescription>
            Cadastre-se para gerenciar os donativos da congregação
          </CardDescription>

          {inviteId && (
            <div className="mt-3 p-3 bg-primary/10 border border-primary/20 rounded-xl text-primary flex items-center gap-2.5 text-left animate-in fade-in">
              <div className="p-1.5 bg-primary text-white rounded-lg shrink-0">
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <h5 className="font-bold text-xs">Convite de Ajudante</h5>
                <p className="text-[11px] text-muted-foreground leading-tight">
                  Você está se cadastrando como <strong>Servo de Contas (Ajudante)</strong> desta congregação.
                </p>
              </div>
            </div>
          )}
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nome Completo</Label>
              <Input 
                id="name" 
                placeholder="João Silva" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                required 
                autoComplete="name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input 
                id="email" 
                type="email" 
                placeholder="seu@email.com" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required 
                autoComplete="email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <div className="relative">
                <Input 
                  id="password" 
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required 
                  minLength={6}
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
              <p className="text-[10px] text-muted-foreground">Mínimo de 6 caracteres</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirmar Senha</Label>
              <div className="relative">
                <Input 
                  id="confirm-password" 
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required 
                  minLength={6}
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
            <div className="flex items-start gap-2.5 space-y-0 pt-2">
              <Checkbox 
                id="lgpd-consent" 
                checked={acceptedTerms} 
                onCheckedChange={(checked) => setAcceptedTerms(checked === true)}
                className="mt-1 border-slate-300 focus-visible:ring-primary h-5 w-5 rounded-md"
              />
              <Label 
                htmlFor="lgpd-consent" 
                className="text-xs leading-normal font-normal text-slate-600 select-none cursor-pointer"
              >
                Declaro que li e concordo com os{" "}
                <button
                  type="button"
                  onClick={() => setShowTerms(true)}
                  className="text-primary hover:underline font-semibold focus:outline-none"
                >
                  Termos de Uso
                </button>{" "}
                e com a{" "}
                <button
                  type="button"
                  onClick={() => setShowPrivacy(true)}
                  className="text-primary hover:underline font-semibold focus:outline-none"
                >
                  Política de Privacidade
                </button>{" "}
                em conformidade com as diretrizes da LGPD (Lei Geral de Proteção de Dados). <span className="text-destructive font-bold">*</span>
              </Label>
            </div>

            <Button type="submit" className="w-full py-6 font-bold" disabled={loading}>
              {loading ? "Criando conta..." : "Criar Conta"}
            </Button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">Ou cadastre-se com</span>
            </div>
          </div>

          <Button 
            variant="outline" 
            className="w-full py-6 font-medium gap-2 border-primary/20 hover:bg-primary/5 hover:text-primary transition-colors"
            onClick={handleGoogleRegister}
          >
            <Chrome className="h-5 w-5 text-primary" />
            Cadastrar com Google
          </Button>
        </CardContent>
        <CardFooter className="flex flex-col space-y-4">
          <div className="text-center text-sm text-muted-foreground">
            Já tem uma conta?{" "}
            <Link
              href={
                inviteId
                  ? `/login?invite=${encodeURIComponent(inviteId)}`
                  : safeRedirect
                  ? `/login?redirect=${encodeURIComponent(safeRedirect)}`
                  : "/login"
              }
              className="text-primary hover:underline font-bold"
            >
              Faça login
            </Link>
          </div>
        </CardFooter>
      </Card>

      {/* Modal - Termos de Uso */}
      <Dialog open={showTerms} onOpenChange={setShowTerms}>
        <DialogContent className="sm:max-w-[550px] max-h-[85vh] flex flex-col p-6 rounded-2xl">
          <DialogHeader className="space-y-1">
            <div className="flex items-center gap-2 text-primary">
              <FileText className="h-5 w-5" />
              <DialogTitle className="text-xl font-headline font-bold">Termos de Uso</DialogTitle>
            </div>
            <DialogDescription className="text-slate-500 text-xs">
              Última atualização: Julho de 2026
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto pr-2 my-4 space-y-4 text-xs text-slate-600 leading-relaxed border-y py-4">
            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">1. Aceitação</h4>
              <p>Ao utilizar o aplicativo Controle de Donativos, o usuário concorda integralmente com estes Termos de Uso.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">2. Objetivo</h4>
              <p>O aplicativo Controle de Donativos foi desenvolvido para fornecer ferramentas práticas de gestão financeira consolidada para congregações locais, facilitando o registro do livro-caixa, entradas de donativos, despesas e emissão de relatórios de auditoria financeira mensal e anual de forma segura.</p>
              <p className="mt-2 text-slate-700 italic font-medium">"O irmão que verificou a contagem deve entregar o Recibo original ao secretário, que guardará todos os Recibos para a auditoria que é feita a cada três meses."</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">3. Cadastro</h4>
              <p>Quando necessário: as informações deverão ser verdadeiras; o usuário é responsável pela segurança da conta; o compartilhamento de senhas é de responsabilidade do usuário.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">4. Uso permitido</h4>
              <p>É permitido utilizar o aplicativo exclusivamente para as finalidades previstas.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">5. É proibido</h4>
              <p>O usuário não poderá: tentar invadir servidores; explorar falhas; distribuir vírus; modificar o aplicativo; copiar partes protegidas; utilizar robôs para acesso automatizado sem autorização; utilizar informações falsas; praticar atividades ilegais; violar direitos autorais; prejudicar outros usuários.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">6. Suspensão</h4>
              <p>Poderemos suspender ou encerrar contas que violem estes Termos.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">7. Atualizações</h4>
              <p>O aplicativo poderá receber atualizações sem aviso prévio.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">8. Disponibilidade</h4>
              <p>Não garantimos disponibilidade ininterrupta dos serviços. Poderão ocorrer manutenções programadas ou emergenciais.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">9. Propriedade intelectual</h4>
              <p>Todo o conteúdo do aplicativo pertence ao desenvolvedor ou aos respectivos titulares. É proibida a reprodução sem autorização.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">10. Limitação de responsabilidade</h4>
              <p>Não nos responsabilizamos por: falhas da internet; problemas do dispositivo; indisponibilidade de serviços de terceiros; uso inadequado do aplicativo; perdas decorrentes do descumprimento destes Termos.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">11. Cancelamento</h4>
              <p>O usuário poderá deixar de utilizar o aplicativo a qualquer momento. Também poderá solicitar a exclusão da conta.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">12. Alterações</h4>
              <p>Os Termos poderão ser modificados sempre que necessário.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">13. Legislação</h4>
              <p>Estes Termos são regidos pelas leis da República Federativa do Brasil, especialmente pela Lei Geral de Proteção de Dados (LGPD), pelo Marco Civil da Internet e demais normas aplicáveis.</p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button 
              onClick={() => {
                setAcceptedTerms(true);
                setShowTerms(false);
              }}
              className="bg-primary hover:bg-accent font-bold px-6"
            >
              Aceitar e Fechar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal - Política de Privacidade */}
      <Dialog open={showPrivacy} onOpenChange={setShowPrivacy}>
        <DialogContent className="sm:max-w-[550px] max-h-[85vh] flex flex-col p-6 rounded-2xl">
          <DialogHeader className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
              <DialogTitle className="text-xl font-headline font-bold">Política de Privacidade</DialogTitle>
            </div>
            <DialogDescription className="text-slate-500 text-xs">
              Última atualização: Julho de 2026
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto pr-2 my-4 space-y-4 text-xs text-slate-600 leading-relaxed border-y py-4">
            <p>A Ton Aplicativos respeita a privacidade de seus usuários e está comprometida com a proteção dos dados pessoais tratados pelo aplicativo Controle de Donativos. Esta Política explica como as informações são coletadas, utilizadas, armazenadas e protegidas, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 – LGPD) e com as diretrizes aplicáveis da Google Play e da Apple App Store. Ao utilizar este aplicativo, o usuário declara que leu e concorda com esta Política.</p>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">1. Quem somos</h4>
              <p>Este aplicativo é desenvolvido e mantido por: Ton Aplicativos. E-mail: tonaplicativos@gmail.com. Site: <a href="https://aplicativos-ton.vercel.app/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">https://aplicativos-ton.vercel.app/</a></p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">2. Finalidade do aplicativo</h4>
              <p>O Controle de Donativos foi desenvolvido para auxiliar no registro, organização e acompanhamento de informações relacionadas aos donativos da congregação, facilitando controles internos, conferências, auditorias e emissão de relatórios. O aplicativo foi projetado para utilização por irmãos designados responsáveis pelo controle contábil da congregação.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">3. Dados coletados</h4>
              <p><strong>Dados da conta:</strong> Nome do usuário, endereço de e-mail e identificador exclusivo (UID) do Firebase Authentication. <br />
              <strong>Dados cadastrados pelo usuário:</strong> Nome da congregação, número da congregação, nome de irmãos, valores de entradas e saídas, datas dos lançamentos, categorias financeiras, observações e informações utilizadas na elaboração de relatórios.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">4. Dados que NÃO coletamos</h4>
              <p>O aplicativo não coleta: senhas bancárias, números de cartão, chaves Pix, contas bancárias, dados biométricos, localização GPS, contatos do aparelho, fotografias, gravações de áudio, vídeos, nem realiza monitoramento do dispositivo.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">5. Finalidade do tratamento</h4>
              <p>As informações são utilizadas para: registro de donativos, organização de lançamentos, geração de relatórios (PDF), conferência de movimentações, apoio às auditorias internas e sincronização segura entre dispositivos do próprio usuário.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">6. Compartilhamento</h4>
              <p>A Ton Aplicativos não vende, comercializa ou compartilha dados pessoais. As informações permanecem privadas na conta do usuário, sendo compartilhadas apenas com os serviços necessários (Firebase) ou por determinação legal.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">7. Armazenamento e Relatórios</h4>
              <p>Dados são armazenados no Google Cloud Firestore com recursos locais para uso offline. Relatórios em PDF são gerados exclusivamente por solicitação do usuário.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">8. Segurança e Confidencialidade</h4>
              <p>Empregamos medidas técnicas e administrativas para proteger as informações. As informações possuem natureza confidencial e o usuário compromete-se a utilizá-lo com responsabilidade, preservando o sigilo dos registros.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">9. Direitos e Exclusão</h4>
              <p>Nos termos da LGPD, o usuário pode solicitar acesso, correção, atualização ou exclusão de dados e da conta. As solicitações podem ser encaminhadas para: tonaplicativos@gmail.com.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">10. Aviso Legal</h4>
              <p>O Controle de Donativos é uma ferramenta independente. Este aplicativo não possui vínculo, não é afiliado e não é endossado por qualquer organização, entidade religiosa ou instituição.</p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button 
              onClick={() => {
                setAcceptedTerms(true);
                setShowPrivacy(false);
              }}
              className="bg-primary hover:bg-accent font-bold px-6"
            >
              Aceitar e Fechar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
