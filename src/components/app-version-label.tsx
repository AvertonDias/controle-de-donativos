"use client";

import { useEffect, useState } from "react";
import { App } from "@capacitor/app";
import { isNativeApp } from "@/lib/capacitor-adapter";
import packageJson from "../../package.json";

const BUNDLE_VERSION = packageJson.version || "1.0.2";

interface AppVersionLabelProps {
  className?: string;
}

export function AppVersionLabel({ className = "text-[11px] text-muted-foreground/70 text-center" }: AppVersionLabelProps) {
  const [label, setLabel] = useState<string>(`Versão ${BUNDLE_VERSION}`);

  useEffect(() => {
    if (!isNativeApp()) return;

    let cancelled = false;
    App.getInfo()
      .then((info) => {
        if (cancelled) return;
        const version = info?.version?.trim() || BUNDLE_VERSION;
        const build = info?.build?.toString().trim();
        setLabel(build ? `Versão ${version} (${build})` : `Versão ${version}`);
      })
      .catch(() => {
        // Fallback silencioso para a versão do bundle
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return <p className={className}>{label}</p>;
}
