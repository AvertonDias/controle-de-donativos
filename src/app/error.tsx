"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle, RotateCcw, Settings } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Erro tratado na interface:", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="max-w-md w-full bg-white border border-border rounded-2xl p-6 shadow-sm text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-headline font-bold text-primary">
            Não foi possível carregar esta tela
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Ocorreu uma falha inesperada ao abrir os dados da conta. Tente recarregar a tela ou concluir a configuração inicial.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <Button onClick={() => reset()} className="flex-1 gap-2 font-bold">
            <RotateCcw className="h-4 w-4" />
            Tentar novamente
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              if (typeof window !== "undefined") {
                window.location.href = "/register/complete";
              }
            }}
            className="flex-1 gap-2 font-medium"
          >
            <Settings className="h-4 w-4" />
            Concluir cadastro
          </Button>
        </div>
      </div>
    </div>
  );
}
