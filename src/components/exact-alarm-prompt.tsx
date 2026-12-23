"use client";

import * as React from "react";
import { App } from "@capacitor/app";
import { AlarmClock } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { isAndroidNativeApp, type ExactAlarmStatus } from "@/lib/capacitor-adapter";
import {
  getExactAlarmPermissionStatusAsync,
  openExactAlarmSettingsAsync,
} from "@/lib/notification-service";

export function useExactAlarmPrompt() {
  const { toast } = useToast();
  const [exactAlarmStatus, setExactAlarmStatus] = React.useState<ExactAlarmStatus>("unsupported");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [awaitingReturn, setAwaitingReturn] = React.useState(false);

  const awaitingReturnRef = React.useRef(false);
  const wentHiddenRef = React.useRef(false);
  const dismissedThisSessionRef = React.useRef(false);

  const refreshExactAlarmStatus = React.useCallback(async (): Promise<ExactAlarmStatus> => {
    const status = await getExactAlarmPermissionStatusAsync();
    setExactAlarmStatus(status);
    return status;
  }, []);

  const finalizeReturnCheck = React.useCallback(async () => {
    if (!awaitingReturnRef.current) return;
    awaitingReturnRef.current = false;
    wentHiddenRef.current = false;
    setAwaitingReturn(false);

    const status = await refreshExactAlarmStatus();
    if (status === "unsupported") return;

    if (status === "granted") {
      toast({
        title: "Alarmes e lembretes ativados",
        description: "Os lembretes de recibos chegarão no horário configurado.",
      });
    } else {
      toast({
        title: "Alarmes e lembretes ainda não ativados",
        description: "Ainda não ativado — os lembretes podem atrasar.",
      });
    }
  }, [refreshExactAlarmStatus, toast]);

  React.useEffect(() => {
    if (!isAndroidNativeApp()) return;

    let cancelled = false;
    let appListenerHandle: { remove: () => Promise<void> } | null = null;

    refreshExactAlarmStatus().catch(() => {});

    App.addListener("appStateChange", ({ isActive }) => {
      if (cancelled) return;
      if (!isActive) {
        wentHiddenRef.current = true;
        return;
      }
      if (awaitingReturnRef.current) {
        void finalizeReturnCheck();
      } else {
        void refreshExactAlarmStatus();
      }
    })
      .then((handle) => {
        if (cancelled) {
          handle.remove().catch(() => {});
        } else {
          appListenerHandle = handle;
        }
      })
      .catch(() => {});

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        wentHiddenRef.current = true;
        return;
      }
      if (document.visibilityState === "visible") {
        if (awaitingReturnRef.current && wentHiddenRef.current) {
          void finalizeReturnCheck();
        } else {
          void refreshExactAlarmStatus();
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (appListenerHandle) {
        appListenerHandle.remove().catch(() => {});
      }
    };
  }, [finalizeReturnCheck, refreshExactAlarmStatus]);

  const checkAndPromptIfNeeded = React.useCallback(
    async (options?: { forcePrompt?: boolean }) => {
      if (!isAndroidNativeApp()) return;
      const status = await refreshExactAlarmStatus();
      if (status === "granted" || status === "unsupported") return;
      if (!options?.forcePrompt && dismissedThisSessionRef.current) return;
      setDialogOpen(true);
    },
    [refreshExactAlarmStatus]
  );

  const handleDismiss = React.useCallback(() => {
    dismissedThisSessionRef.current = true;
    setDialogOpen(false);
  }, []);

  const handleContinue = React.useCallback(async () => {
    setDialogOpen(false);
    wentHiddenRef.current = false;
    awaitingReturnRef.current = true;
    setAwaitingReturn(true);

    const status = await openExactAlarmSettingsAsync();
    if (status === "unsupported") {
      awaitingReturnRef.current = false;
      setAwaitingReturn(false);
      return;
    }

    // Caso a chamada já resolva após o usuário voltar da tela do sistema, confirma uma única vez
    await finalizeReturnCheck();
  }, [finalizeReturnCheck]);

  return {
    exactAlarmStatus,
    dialogOpen,
    awaitingReturn,
    setDialogOpen,
    refreshExactAlarmStatus,
    checkAndPromptIfNeeded,
    handleDismiss,
    handleContinue,
  };
}

interface ExactAlarmPromptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onContinue: () => void;
  onDismiss: () => void;
}

export function ExactAlarmPromptDialog({
  open,
  onOpenChange,
  onContinue,
  onDismiss,
}: ExactAlarmPromptDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlarmClock className="h-5 w-5 text-primary" />
            Autorização extra: Alarmes e lembretes
          </AlertDialogTitle>
          <AlertDialogDescription>
            Para os lembretes chegarem na hora certa, o Android pede uma autorização extra: Alarmes e lembretes. Toque em Continuar e ative a opção para o Controle de Donativos.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onDismiss}>Agora não</AlertDialogCancel>
          <AlertDialogAction onClick={onContinue}>Continuar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
