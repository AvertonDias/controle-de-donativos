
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
        <DialogContent className="sm:max-w-[500px] max-h-[85vh] flex flex-col p-6 rounded-2xl">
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
              <h4 className="font-bold text-slate-800 text-sm mb-1">1. Objeto e Definição</h4>
              <p>
                Este aplicativo consiste em um sistema de controle de livro-caixa, donativos e relatórios financeiros voltado para uso estritamente operacional por congregações locais. Ele visa organizar de forma prática e em conformidade com as necessidades internas os registros de receitas e despesas.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">2. Elegibilidade e Cadastro</h4>
              <p>
                O uso deste sistema é destinado exclusivamente a membros voluntários ou pessoas designadas pela administração da congregação. Ao criar uma conta, o usuário se compromete a fornecer informações verídicas e manter a segurança de suas credenciais de acesso, sendo integralmente responsável pelas operações realizadas em seu nome.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">3. Responsabilidades do Usuário</h4>
              <p>
                O usuário é responsável por registrar de forma fidedigna as transações financeiras. É expressamente proibida a utilização do sistema para qualquer fim ilícito, para fins comerciais, ou para inserção de dados que infrinjam direitos de terceiros ou as políticas éticas da congregação.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">4. Limitação de Responsabilidade</h4>
              <p>
                Este sistema é disponibilizado &quot;como está&quot;, não havendo garantias expressas ou implícitas de que estará disponível ininterruptamente. A administração do aplicativo empenha-se em manter as ferramentas seguras e livres de erros, porém não se responsabiliza por perdas acidentais de dados decorrentes de fatores de infraestrutura de terceiros.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">5. Alteração dos Termos</h4>
              <p>
                Estes Termos podem ser atualizados periodicamente para refletir melhorias no sistema ou adequações de legislação. O uso contínuo após as modificações constituirá aceitação tácita dos novos termos.
              </p>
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
        <DialogContent className="sm:max-w-[500px] max-h-[85vh] flex flex-col p-6 rounded-2xl">
          <DialogHeader className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
              <DialogTitle className="text-xl font-headline font-bold">Política de Privacidade (LGPD)</DialogTitle>
            </div>
            <DialogDescription className="text-slate-500 text-xs">
              Em total conformidade com a Lei nº 13.709/2018 (LGPD)
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto pr-2 my-4 space-y-4 text-xs text-slate-600 leading-relaxed border-y py-4">
            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">1. Dados Pessoais Coletados</h4>
              <p>
                Para possibilitar o acesso seguro e o correto funcionamento do sistema, nós coletamos os seguintes dados pessoais:
              </p>
              <ul className="list-disc pl-4 mt-1 space-y-1 font-medium">
                <li>Nome Completo (para identificação e autoria dos lançamentos)</li>
                <li>Endereço de E-mail (para autenticação de login e recuperação de senha)</li>
                <li>Nomes dos Responsáveis pela Congregação (Secretário e Servo de Contas - opcionais, utilizados exclusivamente para constar nos rodapés dos relatórios fiscais/financeiros gerados)</li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">2. Finalidade do Tratamento</h4>
              <p>
                Os dados coletados são tratados única e exclusivamente para a finalidade de gerenciar o acesso ao livro-caixa digital e permitir a geração de relatórios de donativos oficiais da congregação. Não realizamos qualquer tipo de tratamento de dados para fins comerciais, marketing, criação de perfis comportamentais ou compartilhamento com terceiros.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">3. Bases Legais para o Tratamento</h4>
              <p>
                Em conformidade com o Artigo 7º da LGPD, o tratamento é baseado no:
              </p>
              <ul className="list-disc pl-4 mt-1 space-y-1 font-medium">
                <li><strong>Consentimento do titular:</strong> fornecido de maneira livre e inequívoca ao marcar a opção de cadastro.</li>
                <li><strong>Interesse Legítimo:</strong> para o controle seguro dos registros contábeis por parte da organização religiosa/institucional.</li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">4. Direitos do Titular (Seus Direitos)</h4>
              <p>
                De acordo com o Artigo 18 da LGPD, você possui plenos direitos sobre os seus dados pessoais, incluindo:
              </p>
              <ul className="list-disc pl-4 mt-1 space-y-1 font-medium">
                <li>Confirmar a existência de tratamento e acessar seus dados.</li>
                <li>Corrigir dados incompletos ou inexatos através do painel do perfil.</li>
                <li><strong>Direito à Eliminação:</strong> Você tem o direito de excluir permanentemente seus dados pessoais do sistema a qualquer momento. Para fazer isso, basta clicar no seu avatar, selecionar &quot;Editar Perfil&quot; e acionar o botão &quot;Excluir minha conta&quot; na Zona de Perigo.</li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-1">5. Segurança e Armazenamento</h4>
              <p>
                Os dados são armazenados de forma extremamente segura através da infraestrutura de ponta do Firebase/Google Cloud, utilizando criptografia em trânsito e em repouso. Implementamos regras rígidas de segurança no banco de dados para garantir que apenas usuários devidamente autorizados possam visualizar as informações de sua respectiva congregação.
              </p>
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
