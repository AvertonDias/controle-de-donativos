"use client";

import * as React from "react";
import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { 
  ArrowRightLeft, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  User, 
  Building2, 
  ArrowRight, 
  Loader2, 
  Sparkles,
  Lock,
  ChevronLeft
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useUser, useFirestore } from "@/firebase";
import { doc, getDoc } from "firebase/firestore";
import { TransferRequest, transferCongregationData } from "@/lib/transfer-store";

function TransferContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const transferId = searchParams.get("id");
  const firestore = useFirestore();
  const { user, loading: userLoading } = useUser();
  const { toast } = useToast();

  const [loadingTransfer, setLoadingTransfer] = useState(true);
  const [transferData, setTransferData] = useState<TransferRequest | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newSecretaryName, setNewSecretaryName] = useState("");
  const [keepOldAsHelper, setKeepOldAsHelper] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");
  const [progressPercent, setProgressPercent] = useState(0);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (user?.displayName && !newSecretaryName) {
      setNewSecretaryName(user.displayName);
    }
  }, [user, newSecretaryName]);

  useEffect(() => {
    if (userLoading) return;

    if (!transferId) {
      setErrorMsg("Identificador de transferência não encontrado na URL.");
      setLoadingTransfer(false);
      return;
    }

    if (!user) {
      // Não lê transfers/{id} sem autenticação (regras fechadas exigem login)
      setLoadingTransfer(false);
      return;
    }

    if (!firestore) return;

    const fetchTransfer = async () => {
      try {
        setLoadingTransfer(true);
        const transferRef = doc(firestore, "transfers", transferId);
        const snap = await getDoc(transferRef);

        if (!snap.exists()) {
          setErrorMsg("Este convite de transferência não foi encontrado ou foi excluído.");
          return;
        }

        const data = snap.data() as TransferRequest;

        // Verificar expiração
        if (data.status === "pending" && data.expiresAt && new Date(data.expiresAt) < new Date()) {
          setErrorMsg("Este convite de transferência expirou.");
          return;
        }

        setTransferData({ ...data, id: snap.id });
      } catch (err: any) {
        console.error("Erro ao carregar transferência:", err);
        setErrorMsg(
          err?.code === "permission-denied"
            ? "Esta conta não tem permissão para acessar este convite de transferência ou o link expirou."
            : "Não foi possível carregar os dados desta transferência."
        );
      } finally {
        setLoadingTransfer(false);
      }
    };

    fetchTransfer();
  }, [firestore, transferId, user, userLoading]);

  const handleAcceptTransfer = async () => {
    if (!firestore || !user || !transferData) return;

    if (!newSecretaryName.trim()) {
      toast({
        variant: "destructive",
        title: "Nome obrigatório",
        description: "Por favor, informe seu nome como novo Secretário.",
      });
      return;
    }

    if (user.uid === transferData.fromSecretaryId) {
      toast({
        variant: "destructive",
        title: "Transferência inválida",
        description: "Você já é o secretário atual desta congregação.",
      });
      return;
    }

    setIsProcessing(true);
    setProgressMsg("Iniciando transferência...");
    setProgressPercent(5);

    try {
      const result = await transferCongregationData(
        firestore,
        transferData.fromSecretaryId,
        user.uid,
        newSecretaryName.trim(),
        transferData.id,
        keepOldAsHelper,
        (msg, pct) => {
          setProgressMsg(msg);
          setProgressPercent(pct);
        }
      );

      if (result.success) {
        setCompleted(true);
        toast({
          title: "Transferência concluída com sucesso!",
          description: `Você assumiu como Secretário. ${result.entriesCount} lançamentos foram importados para sua conta.`,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Falha na transferência",
          description: result.error || "Ocorreu um erro ao migrar os registros.",
        });
        setIsProcessing(false);
      }
    } catch (e: any) {
      console.error("Erro ao aceitar transferência:", e);
      toast({
        variant: "destructive",
        title: "Erro inesperado",
        description: e.message || "Não foi possível concluir a transferência.",
      });
      setIsProcessing(false);
    }
  };

  if (loadingTransfer || userLoading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-4">
        <Loader2 className="h-10 w-10 text-primary animate-spin mb-4" />
        <p className="text-muted-foreground text-sm font-medium">Carregando convite de transferência...</p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="max-w-md mx-auto my-12 p-4">
        <Card className="border-rose-200 shadow-sm">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center text-rose-600 mb-2">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl text-rose-950">Não foi possível prosseguir</CardTitle>
            <CardDescription className="text-rose-800/80">{errorMsg}</CardDescription>
          </CardHeader>
          <CardFooter className="pt-4 flex justify-center">
            <Button asChild variant="outline" className="rounded-xl">
              <Link href="/">Voltar ao início</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  if (!user && transferId) {
    const encodedRedirect = encodeURIComponent(`/transfer?id=${transferId}`);
    return (
      <div className="max-w-xl mx-auto my-8 p-4">
        <Card className="shadow-lg border-primary/20 overflow-hidden">
          <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-5 border-b flex items-center gap-3.5">
            <div className="p-3 bg-primary text-white rounded-2xl shadow-sm">
              <ArrowRightLeft className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-headline text-xl sm:text-2xl font-bold text-foreground">
                Transferência de Responsabilidade
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Autenticação necessária para visualizar o convite
              </p>
            </div>
          </div>
          <CardContent className="p-6">
            <div className="p-5 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-950 space-y-4 text-center">
              <div className="mx-auto w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-700">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-amber-900">Acesse sua conta para continuar</h3>
                <p className="text-xs text-amber-800 mt-1 max-w-sm mx-auto">
                  Por segurança, entre na sua conta ou crie uma nova conta antes de visualizar e aceitar os dados desta transferência.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
                <Button asChild className="rounded-xl font-bold">
                  <Link href={`/login?redirect=${encodedRedirect}`}>
                    Entrar na minha conta
                  </Link>
                </Button>
                <Button asChild variant="outline" className="rounded-xl bg-white border-amber-300">
                  <Link href={`/register?redirect=${encodedRedirect}`}>
                    Cadastrar nova conta
                  </Link>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!transferData) return null;

  if (completed) {
    return (
      <div className="max-w-md mx-auto my-12 p-4">
        <Card className="border-emerald-200 shadow-md">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 mb-2">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <CardTitle className="text-2xl text-emerald-950 font-headline">
              Responsabilidade Assumida!
            </CardTitle>
            <CardDescription className="text-emerald-800 text-sm mt-1">
              Todos os dados, contagens e configurações da congregação foram vinculados à sua conta com sucesso.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4 text-center">
            <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 text-emerald-950 text-xs text-left space-y-1">
              <p><strong>Novo Secretário:</strong> {newSecretaryName}</p>
              <p><strong>Transferido por:</strong> {transferData.fromSecretaryName}</p>
              <p><strong>Status:</strong> Ativo e pronto para uso</p>
            </div>
            <Button asChild className="w-full rounded-xl h-11 text-base font-bold shadow-md">
              <Link href="/">
                Acessar Painel da Congregação <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (transferData.status === "completed") {
    return (
      <div className="max-w-md mx-auto my-12 p-4">
        <Card className="border-border shadow-sm">
          <CardHeader className="text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 mb-2">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl">Transferência Já Concluída</CardTitle>
            <CardDescription>
              Esta responsabilidade já foi assumida por {transferData.completedByName || "outro usuário"}.
            </CardDescription>
          </CardHeader>
          <CardFooter className="pt-2 flex justify-center">
            <Button asChild variant="outline" className="rounded-xl">
              <Link href="/">Ir para tela principal</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  if (transferData.status === "cancelled") {
    return (
      <div className="max-w-md mx-auto my-12 p-4">
        <Card className="border-border shadow-sm">
          <CardHeader className="text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 mb-2">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl">Transferência Cancelada</CardTitle>
            <CardDescription>
              O secretário anterior cancelou este convite de transferência.
            </CardDescription>
          </CardHeader>
          <CardFooter className="pt-2 flex justify-center">
            <Button asChild variant="outline" className="rounded-xl">
              <Link href="/">Ir para o aplicativo</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  if (transferData.status === "in_progress" && transferData.completedByUserId !== user?.uid) {
    return (
      <div className="max-w-md mx-auto my-12 p-4">
        <Card className="border-amber-200 shadow-sm">
          <CardHeader className="text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center text-amber-700 mb-2">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <CardTitle className="text-xl">Transferência em Andamento</CardTitle>
            <CardDescription>
              Este convite já está sendo processado por outro usuário. Aguarde ou solicite um novo link ao Secretário.
            </CardDescription>
          </CardHeader>
          <CardFooter className="pt-2 flex justify-center">
            <Button asChild variant="outline" className="rounded-xl">
              <Link href="/">Ir para o aplicativo</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto my-8 p-4">
      <Card className="shadow-lg border-primary/20 overflow-hidden">
        <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-5 border-b flex items-center gap-3.5">
          <div className="p-3 bg-primary text-white rounded-2xl shadow-sm">
            <ArrowRightLeft className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-headline text-xl sm:text-2xl font-bold text-foreground">
              Transferência de Responsabilidade
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Assumir a função de Secretário da Congregação
            </p>
          </div>
        </div>

        <CardContent className="space-y-6 pt-6">
          {/* Informações de origem */}
          <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 text-blue-950 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-blue-900">
              <User className="h-4 w-4" />
              Solicitado pelo Secretário Atual:
            </div>
            <p className="text-base font-bold text-blue-950 pl-6">
              {transferData.fromSecretaryName}
            </p>
            <p className="text-xs text-blue-800/90 pl-6 leading-relaxed">
              Você foi designado para assumir a gestão de contagens e recibos da congregação. Ao confirmar, todos os dados cadastrados serão migrados de forma segura para o seu login.
            </p>
          </div>

          {!user ? (
            /* Usuário ainda não logado */
            <div className="p-5 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-950 space-y-4 text-center">
              <div className="mx-auto w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-700">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-amber-900">Acesse sua conta para continuar</h3>
                <p className="text-xs text-amber-800 mt-1 max-w-sm mx-auto">
                  Para assumir a responsabilidade e vincular os registros, entre na sua conta ou crie uma conta gratuita no aplicativo.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
                <Button asChild className="rounded-xl font-bold">
                  <Link href={`/login?redirect=${encodeURIComponent(`/transfer?id=${transferId || ""}`)}`}>
                    Entrar na minha conta
                  </Link>
                </Button>
                <Button asChild variant="outline" className="rounded-xl bg-white border-amber-300">
                  <Link href={`/register?redirect=${encodeURIComponent(`/transfer?id=${transferId || ""}`)}`}>
                    Cadastrar nova conta
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            /* Usuário logado: formulário de confirmação */
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="newSecName" className="font-bold text-sm">
                  Seu Nome (como Novo Secretário)
                </Label>
                <Input
                  id="newSecName"
                  value={newSecretaryName}
                  onChange={(e) => setNewSecretaryName(e.target.value)}
                  placeholder="Ex: João Silva"
                  className="rounded-xl h-11"
                  disabled={isProcessing}
                />
                <p className="text-xs text-muted-foreground">
                  Este nome aparecerá nos recibos e no cabeçalho das reuniões.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border bg-muted/30 space-y-2">
                <label className="flex items-start gap-3 cursor-pointer text-xs leading-relaxed text-foreground">
                  <input
                    type="checkbox"
                    checked={keepOldAsHelper}
                    onChange={(e) => setKeepOldAsHelper(e.target.checked)}
                    disabled={isProcessing}
                    className="mt-0.5 rounded border-muted-foreground text-primary focus:ring-primary"
                  />
                  <span>
                    <strong>Manter o irmão {transferData.fromSecretaryName} como Ajudante (Servo de Contas)</strong>
                    <br />
                    <span className="text-muted-foreground">
                      Se marcado, ele continuará podendo lançar contagens para você conferir. Se desmarcado, a congregação passará para o Modo Solo.
                    </span>
                  </span>
                </label>
              </div>

              {isProcessing && (
                <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 space-y-2.5 animate-in fade-in">
                  <div className="flex items-center justify-between text-xs font-bold text-primary">
                    <span>{progressMsg}</span>
                    <span>{progressPercent}%</span>
                  </div>
                  <Progress value={progressPercent} className="h-2" />
                </div>
              )}

              <Button
                type="button"
                onClick={handleAcceptTransfer}
                disabled={isProcessing || !newSecretaryName.trim()}
                className="w-full rounded-xl h-12 text-base font-bold shadow-md gap-2"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Migrando registros da congregação...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-5 w-5" />
                    Aceitar e Assumir Responsabilidade
                  </>
                )}
              </Button>
            </div>
          )}
        </CardContent>

        <CardFooter className="bg-muted/20 border-t py-3 flex justify-between items-center text-xs text-muted-foreground">
          <Link href="/" className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="h-3.5 w-3.5" /> Voltar ao aplicativo
          </Link>
          <span>Controle de Donativos</span>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function TransferPage() {
  return (
    <Suspense fallback={
      <div className="min-h-[70vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
    }>
      <TransferContent />
    </Suspense>
  );
}
