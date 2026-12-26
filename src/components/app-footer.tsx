"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { ExternalLink, MessageCircle } from "lucide-react"; import { APP_VERSION } from "@/lib/app-version";

const APPS_PORTFOLIO_URL = "https://aplicativos-ton.vercel.app/";
const WHATSAPP_SUPPORT_URL =
  "https://wa.me/5535991210466?text=Ol%C3%A1!%20Preciso%20de%20suporte%20no%20aplicativo%20Controle%20de%20Donativos.";

export function AppFooter() {
  const pathname = usePathname();
  const hasFloatingAddButton = pathname === "/";

  return (
    <footer
      className={`w-full border-t border-border/70 bg-background/80 pt-7 px-4 text-center text-muted-foreground print:hidden ${
        hasFloatingAddButton ? "pb-28 sm:pb-24" : "pb-7"
      }`}
    >
      <div className="max-w-5xl mx-auto flex flex-col items-center gap-3">
        <div className="flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-8 gap-y-2.5">
          <a
            href={APPS_PORTFOLIO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-medium text-foreground/80 hover:text-primary transition-colors py-1.5 px-2.5 rounded-xl hover:bg-primary/5"
          >
            <ExternalLink className="h-4 w-4 text-muted-foreground shrink-0" />
            <span>Conheça meus aplicativos</span>
          </a>

          <a
            href={WHATSAPP_SUPPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir conversa no WhatsApp (35) 99121-0466"
            className="inline-flex items-center gap-2 text-sm font-medium text-foreground/80 hover:text-emerald-600 transition-colors py-1.5 px-2.5 rounded-xl hover:bg-emerald-500/10"
          >
            <MessageCircle className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>Suporte</span>
          </a>
        </div>

        <p suppressHydrationWarning className="text-[11px] text-muted-foreground/80">
          © {new Date().getFullYear()} v{APP_VERSION} Controle de Donativos • Ton Aplicativos
        </p>
      </div>
    </footer>
  );
}
