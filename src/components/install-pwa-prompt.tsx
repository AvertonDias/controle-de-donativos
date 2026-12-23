'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Share, PlusSquare, Download } from "lucide-react";
import Image from "next/image";
import { useUser } from '@/firebase';

export function InstallPwaPrompt() {
  const [isOpen, setIsOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isIos, setIsIos] = useState(false);
  const { user } = useUser();

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches 
      || (window.navigator as any).standalone === true;

    if (isStandalone) return;

    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(userAgent));

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let hasBeenShownThisSession: string | null = null;
    try {
      hasBeenShownThisSession = sessionStorage.getItem('pwa-prompt-shown-session');
    } catch {
      return;
    }
    if (hasBeenShownThisSession || !user || (!deferredPrompt && !isIos)) return;

    const checkTourCompleted = () => {
      let tourCompleted: string | null = null;
      try {
        tourCompleted = localStorage.getItem('donativos_quick_tour_completed_v2');
      } catch {
        return true;
      }
      if (tourCompleted) {
        setTimeout(() => {
          setIsOpen(true);
          try {
            sessionStorage.setItem('pwa-prompt-shown-session', 'true');
          } catch {
            // Ignora indisponibilidade de sessionStorage
          }
        }, 1500);
        return true;
      }
      return false;
    };

    if (checkTourCompleted()) return;

    const interval = setInterval(() => {
      if (checkTourCompleted()) {
        clearInterval(interval);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [user, deferredPrompt, isIos]);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setIsOpen(false);
    }
  };

  const dismissPrompt = () => {
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-[425px] p-0 overflow-hidden rounded-2xl">
        <DialogHeader className="sr-only">
          <DialogTitle>Instalar Controle de Donativos</DialogTitle>
          <DialogDescription>
            Obtenha a melhor experiência instalando o aplicativo diretamente no seu dispositivo.
          </DialogDescription>
        </DialogHeader>
        
        <div className="bg-primary p-8 flex flex-col items-center text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16" />
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-white/10 rounded-full -ml-12 -mb-12" />
          
          <div className="relative h-24 w-24 overflow-hidden rounded-3xl shadow-2xl border-4 border-white/20 mb-4 bg-white p-2">
            <div className="relative w-full h-full rounded-2xl overflow-hidden">
              <Image 
                src="/Icon.png" 
                alt="App Icon" 
                fill 
                sizes="96px"
                className="object-cover"
                priority
              />
            </div>
          </div>
          <h2 className="text-2xl font-headline font-bold mb-1 text-center">Instalar Aplicativo</h2>
          <p className="text-white/80 text-center text-sm font-medium">Controle de Donativos</p>
        </div>

        <div className="p-6">
          <p className="text-sm text-muted-foreground mb-6 leading-relaxed text-center">
            Instale para ter acesso rápido e uma experiência fluida como um aplicativo nativo.
          </p>

          {isIos ? (
            <div className="space-y-3 bg-blue-50 p-4 rounded-xl border border-blue-100">
              <p className="font-bold text-xs text-blue-800 uppercase tracking-widest">Instruções para iPhone/iPad:</p>
              <div className="flex items-start gap-3">
                <div className="bg-white p-2 rounded-lg shadow-sm">
                  <Share className="h-4 w-4 text-blue-500" />
                </div>
                <p className="text-xs text-blue-700">1. Toque no ícone de compartilhar na barra inferior do Safari.</p>
              </div>
              <div className="flex items-start gap-3">
                <div className="bg-white p-2 rounded-lg shadow-sm">
                  <PlusSquare className="h-4 w-4 text-blue-500" />
                </div>
                <p className="text-xs text-blue-700">2. Escolha "Adicionar à Tela de Início".</p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <Button 
                onClick={handleInstallClick} 
                className="w-full bg-primary hover:bg-accent py-6 text-lg font-bold shadow-lg shadow-primary/20 transition-all active:scale-95"
                disabled={!deferredPrompt}
              >
                <Download className="mr-2 h-5 w-5" />
                {deferredPrompt ? "Instalar Agora" : "Aguardando sistema..."}
              </Button>
            </div>
          )}

          <div className="mt-6 flex justify-center">
            <button 
              onClick={dismissPrompt} 
              className="text-sm font-bold text-muted-foreground hover:text-primary transition-colors"
            >
              Depois eu instalo
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}