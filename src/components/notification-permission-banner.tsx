"use client";

import * as React from "react";
import { Bell, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFirebaseApp, useFirestore, useUser } from "@/firebase";
import { useToast } from "@/hooks/use-toast";
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from "@/lib/notification-service";
import { registerDevicePushToken } from "@/lib/fcm-client";
import { isNativeApp } from "@/lib/capacitor-adapter";

const DISMISS_SESSION_KEY = "donativos_notif_banner_dismissed";

export function NotificationPermissionBanner() {
  const { user } = useUser();
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const { toast } = useToast();

  const [permission, setPermission] = React.useState<string>("unsupported");
  const [dismissed, setDismissed] = React.useState<boolean>(true);
  const [requesting, setRequesting] = React.useState<boolean>(false);

  React.useEffect(() => {
    if (typeof window === "undefined" || isNativeApp()) {
      setPermission("unsupported");
      return;
    }

    const syncPermission = () => {
      setPermission(getNotificationPermissionStatus());
    };

    syncPermission();

    try {
      const wasDismissed = sessionStorage.getItem(DISMISS_SESSION_KEY) === "true";
      setDismissed(wasDismissed);
    } catch {
      setDismissed(false);
    }

    window.addEventListener("focus", syncPermission);

    let permStatusObj: PermissionStatus | null = null;
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "notifications" as PermissionName })
        .then((status) => {
          permStatusObj = status;
          status.onchange = syncPermission;
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("focus", syncPermission);
      if (permStatusObj) {
        permStatusObj.onchange = null;
      }
    };
  }, []);

  if (permission !== "default" || dismissed) {
    return null;
  }

  const handleActivate = async () => {
    setRequesting(true);
    try {
      const result = await requestNotificationPermission();
      setPermission(result);

      if (result === "granted") {
        if (user?.uid && firebaseApp && firestore) {
          await registerDevicePushToken(firebaseApp, firestore, user.uid, true);
        }
        toast({
          title: "Notificações ativadas!",
          description: "Você receberá os avisos neste aparelho mesmo com o aplicativo fechado.",
        });
      } else if (result === "denied") {
        toast({
          variant: "destructive",
          title: "Notificações bloqueadas",
          description: "Você pode liberar as notificações depois nas configurações do seu navegador.",
        });
      }
    } finally {
      setRequesting(false);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_SESSION_KEY, "true");
    } catch {
      // ignora erro de storage
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3.5 shadow-xs animate-in fade-in slide-in-from-top-2">
      <div className="flex items-start sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-primary/10 text-primary shrink-0 mt-0.5 sm:mt-0">
            <Bell className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground leading-snug">
              Ative as notificações neste aparelho
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Receba avisos de recibos e atualizações da equipe mesmo com o aplicativo fechado.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handleActivate}
            disabled={requesting}
            className="rounded-xl font-bold h-9 px-3.5 text-xs"
          >
            {requesting ? "Ativando..." : "Ativar"}
          </Button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dispensar aviso de notificações"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-primary/10 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
