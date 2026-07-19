
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { 
  createUserWithEmailAndPassword, 
  updateProfile,
  signInWithPopup,
  GoogleAuthProvider
} from "firebase/auth";
import { useAuth } from "@/firebase";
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
import { Chrome, Eye, EyeOff, ShieldCheck, FileText } from "lucide-react";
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
  
  // Estados para LGPD e Termos
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);

  const auth = useAuth();
  const router = useRouter();
  const { toast } = useToast();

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
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(userCredential.user, { displayName: name });
      router.push("/register/complete");
    } catch (error: any) {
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

    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
      router.push("/register/complete");
    } catch (error: any) {
      let errorMessage = "Não foi possível cadastrar com sua conta Google.";
      toast({
        variant: "destructive",
        title: "Erro com Google",
        description: errorMessage,
      });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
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
            <Link href="/login" className="text-primary hover:underline font-bold">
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
            <p>
              Bem-vindo(a) ao <strong>Controle de Donativos</strong>. Nós valorizamos sua privacidade e estamos comprometidos em proteger suas informações pessoais. Esta Política de Privacidade explica como coletamos, utilizamos, armazenamos, protegemos e, quando necessário, compartilhamos seus dados ao utilizar nosso aplicativo de controle contábil. Ao utilizar o aplicativo, você declara que leu e concorda com esta Política de Privacidade.
            </p>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">1. Quem somos</h4>
              <p>Este aplicativo é desenvolvido e mantido por:</p>
              <ul className="list-disc pl-4 mt-1 space-y-1">
                <li><strong>Desenvolvedor:</strong> Averton Silva Dias</li>
                <li><strong>E-mail para contato:</strong> tonaplicativos@gmail.com</li>
                <li><strong>Site:</strong> <a href="https://aplicativos-ton.vercel.app/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">https://aplicativos-ton.vercel.app/</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">2. Quais dados coletamos</h4>
              <p>Dependendo das funcionalidades utilizadas, o aplicativo poderá coletar:</p>
              <ul className="list-disc pl-4 mt-1 space-y-1">
                <li><strong>Dados informados pelo usuário:</strong> Nome, E-mail, Foto de perfil, Telefone (quando necessário), e dados cadastrados voluntariamente.</li>
                <li><strong>Dados da conta:</strong> Identificador do usuário (UID) e informações de autenticação.</li>
                <li><strong>Dados do dispositivo:</strong> Modelo do aparelho, sistema operacional, idioma, fuso horário, endereço IP, identificadores técnicos.</li>
                <li><strong>Dados de uso:</strong> Horário de acesso, recursos utilizados, informações para diagnóstico de erros e estatísticas de utilização.</li>
                <li><strong>Notificações:</strong> Caso autorizado, token de notificações (Firebase Cloud Messaging).</li>
                <li><strong>Localização:</strong> Somente quando necessária para determinada funcionalidade e mediante autorização.</li>
                <li><strong>Câmera, Microfone e Arquivos:</strong> Somente quando necessário/autorizado ou quando você decidir selecionar e enviar arquivos.</li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">3. Dados que NÃO coletamos</h4>
              <p>Não coletamos informações além das necessárias para o funcionamento do aplicativo. Jamais coletamos dados ocultos ou realizamos monitoramento sem conhecimento do usuário.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">4. Como utilizamos seus dados</h4>
              <p>Os dados poderão ser utilizados para: criar e manter sua conta; sincronizar informações; armazenar dados na nuvem; autenticar usuários; melhorar o desempenho; corrigir erros; oferecer suporte; enviar notificações autorizadas; proteger contra fraudes; e cumprir obrigações legais.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">5. Compartilhamento de informações</h4>
              <p>Não vendemos, alugamos ou comercializamos informações pessoais. Os dados poderão ser compartilhados apenas quando necessário para: funcionamento dos serviços utilizados; processamento de autenticação; armazenamento em nuvem; envio de notificações; cumprimento de obrigação legal ou determinação judicial.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">6. Serviços de terceiros</h4>
              <p>Este aplicativo poderá utilizar serviços como: Firebase Authentication, Cloud Firestore, Firebase Storage, Firebase Cloud Messaging (FCM), Firebase Crashlytics, Firebase Analytics, Google Sign-In, Apple Sign-In, Google Play Services e Apple Services. Cada serviço possui sua própria Política de Privacidade.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">7. Segurança das informações</h4>
              <p>Empregamos medidas técnicas e administrativas para proteger os dados contra acesso não autorizado, alteração, destruição, divulgação indevida ou perda. Embora adotemos boas práticas de segurança, nenhum sistema é completamente imune a riscos.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">8. Retenção dos dados</h4>
              <p>Os dados permanecerão armazenados apenas pelo tempo necessário para fornecer os serviços, cumprir obrigações legais ou atender solicitações do usuário. Após esse período, poderão ser excluídos ou anodizados.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">9. Direitos do usuário</h4>
              <p>Nos termos da legislação aplicável, o usuário poderá solicitar: confirmação do tratamento; acesso aos dados; correção de informações; atualização cadastral; exclusão da conta; exclusão dos dados pessoais; portabilidade dos dados; e revogação do consentimento.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">10. Exclusão da conta</h4>
              <p>O usuário poderá solicitar a exclusão da conta. Após a confirmação, a conta será removida e os dados poderão ser excluídos, salvo quando a legislação exigir sua manutenção.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">11. Cookies e tecnologias semelhantes</h4>
              <p>Quando aplicável, poderão ser utilizados cookies ou identificadores para autenticação, segurança, funcionamento do aplicativo e melhoria da experiência.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">12. Menores de idade</h4>
              <p>Caso o aplicativo seja destinado a menores, a utilização deverá ocorrer conforme a legislação aplicável e, quando necessário, mediante autorização dos responsáveis.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">13. Alterações desta Política</h4>
              <p>Esta Política poderá ser atualizada periodicamente. A versão mais recente estará sempre disponível.</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">14. Contato</h4>
              <p>Caso tenha dúvidas sobre esta Política, entre em contato através do e-mail: <strong className="text-primary">tonaplicativos@gmail.com</strong></p>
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
