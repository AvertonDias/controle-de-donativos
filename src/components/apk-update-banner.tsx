"use client";

import { useEffect, useState } from "react";
import { Download, Copy, Check, X } from "lucide-react";
import { App } from "@capacitor/app";
import { Button } from "@/components/ui/button";
import { isNativeApp } from "@/lib/capacitor-adapter";

const GITHUB_RELEASE_API =
  "https://api.github.com/repos/AvertonDias/controle-de-donativos/releases/latest";

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);

interface UpdateInfo {
  version: string;
  downloadUrl: string;
}

function parseSemver(raw: string): number[] | null {
  const cleaned = raw.trim().replace(/^v/i, "").split("-")[0];
  if (!/^\d+(\.\d+){0,2}$/.test(cleaned)) return null;
  const parts = cleaned.split(".").map((n) => parseInt(n, 10));
  while (parts.length < 3) parts.push(0);
  return parts;
}

function isRemoteVersionNewer(remote: string, current: string): boolean {
  const r = parseSemver(remote);
  const c = parseSemver(current);
  if (!r || !c) return false;
  for (let i = 0; i < 3; i++) {
    if (r[i] > c[i]) return true;
    if (r[i] < c[i]) return false;
  }
  return false;
}

function getSafeApkUrl(raw?: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function ApkUpdateBanner() {
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isNativeApp()) return;

    let cancelled = false;

    const checkForUpdate = async () => {
      try {
        const appInfo = await App.getInfo();
        const currentVersion = appInfo?.version || "0.0.0";

        const response = await fetch(GITHUB_RELEASE_API, {
          headers: { Accept: "application/vnd.github+json" },
          cache: "no-store",
        });
        if (!response.ok) return;

        const data = await response.json();
        const tagName = typeof data?.tag_name === "string" ? data.tag_name : "";
        if (!tagName || !isRemoteVersionNewer(tagName, currentVersion)) return;

        const assets = Array.isArray(data?.assets) ? data.assets : [];
        const apkAsset = assets.find(
          (asset: any) =>
            typeof asset?.name === "string" &&
            asset.name.toLowerCase().endsWith(".apk")
        );

        const safeUrl = getSafeApkUrl(apkAsset?.browser_download_url);
        if (!safeUrl || cancelled) return;

        setUpdate({
          version: tagName.replace(/^v/i, ""),
          downloadUrl: safeUrl,
        });
      } catch {
        // Silencioso se offline, sem releases ou limite da API
      }
    };

    checkForUpdate();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!update || dismissed) return null;

  const handleDownload = () => {
    // Dispara o DownloadListener nativo configurado em MainActivity.java
    const link = document.createElement("a");
    link.href = update.downloadUrl;
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(update.downloadUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback caso a WebView bloqueie clipboard
    }
  };

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md rounded-xl border border-primary/20 bg-white p-3.5 shadow-xl animate-in slide-in-from-bottom-4"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Download className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">
            Nova versão do aplicativo disponível (v{update.version})
          </p>
          <p className="mt-0.5 text-xs text-slate-600 leading-snug">
            Atualize o aplicativo para aproveitar as melhorias mais recentes.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs font-semibold"
              onClick={handleDownload}
            >
              <Download className="h-3.5 w-3.5" />
              Baixar atualização
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-xs"
              onClick={handleCopyLink}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Link copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar link
                </>
              )}
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Fechar aviso de atualização"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
