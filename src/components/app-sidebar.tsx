
"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import { signOut } from "firebase/auth";
import { useAuth, useUser, useFirestore, useFirebaseApp } from "@/firebase";
import { 
  LayoutDashboard, 
  TrendingUp, 
  Settings, 
  LogOut, 
  ChevronRight,
  AlertTriangle,
  User as UserIcon,
  Globe,
  Calculator,
  Landmark
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  useSidebar,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { ProfileModal } from "./profile-modal";
import { SidebarJwDonateSection } from "./sidebar-jw-donate";
import { useTeamMembership, getStoredLinkedSecretary, getPendingInvite } from "@/lib/team-store";
import { useUserSettings } from "@/lib/settings-store";
import { getStoredRole } from "@/lib/role-store";
import { unregisterDevicePushToken } from "@/lib/fcm-client";

export function AppSidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const auth = useAuth();
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const { user } = useUser();
  const { isHelper, effectiveUserId, loading: teamLoading } = useTeamMembership(user?.uid);
  const { settings } = useUserSettings(effectiveUserId || user?.uid);
  const { setOpenMobile } = useSidebar();
  
  const storedSecretary = user?.uid ? getStoredLinkedSecretary(user.uid) : null;
  const storedRole = user?.uid ? getStoredRole(user.uid) : 'secretary';
  const pendingInvite = getPendingInvite();
  const isDefiniteHelper = isHelper || 
    storedRole === 'accounts_servant' || 
    Boolean(storedSecretary && storedSecretary !== user?.uid) || 
    Boolean(pendingInvite && pendingInvite !== user?.uid);

  const roleLabel = isDefiniteHelper 
    ? "Servo de Contas" 
    : (settings?.workMode === 'team' ? "Secretário • Equipe" : "Secretário");
  
  const [showExitConfirm, setShowExitConfirm] = React.useState(false);
  const [showProfileModal, setShowProfileModal] = React.useState(false);
  const [pendingUrl, setPendingUrl] = React.useState<string | null>(null);

  const handleLogout = async () => {
    if (typeof window !== 'undefined' && (window as any).__SETTINGS_DIRTY__ && pathname === "/settings") {
      setPendingUrl("/login-after-logout");
      setOpenMobile(false);
      setShowExitConfirm(true);
      return;
    }
    
    await unregisterDevicePushToken(firebaseApp, firestore, user?.uid).catch(() => {});
    await signOut(auth);
    setOpenMobile(false);
    router.push("/login");
  };

  const handleNavigation = (url: string) => {
    if (pathname === url) {
      setOpenMobile(false);
      return;
    }

    if (url === "/settings" && isDefiniteHelper) {
      setOpenMobile(false);
      return;
    }

    if (typeof window !== 'undefined' && (window as any).__SETTINGS_DIRTY__ && pathname === "/settings") {
      setPendingUrl(url);
      setOpenMobile(false);
      setShowExitConfirm(true);
      return;
    }

    router.push(url);
    setOpenMobile(false);
  };

  const confirmNavigation = async () => {
    if (!pendingUrl) return;

    if (typeof window !== 'undefined') {
      (window as any).__SETTINGS_DIRTY__ = false;
    }

    if (pendingUrl === "/login-after-logout") {
      await unregisterDevicePushToken(firebaseApp, firestore, user?.uid).catch(() => {});
      await signOut(auth);
      router.push("/login");
    } else {
      router.push(pendingUrl);
    }

    setPendingUrl(null);
    setShowExitConfirm(false);
  };

  if (!user || pathname === "/login" || pathname === "/register" || pathname === "/forgot-password") {
    return null;
  }

  const showSettings = !isDefiniteHelper && !teamLoading;

  const navItems = [
    {
      title: "Painel Geral",
      url: "/",
      icon: LayoutDashboard,
    },
    {
      title: "donate.jw.org",
      url: "/jw-donate",
      icon: Globe,
    },
    {
      title: "Transferências Eletrônicas",
      url: "/electronic-transfers",
      icon: Landmark,
    },
    {
      title: "Resumo Anual",
      url: "/annual",
      icon: TrendingUp,
    },
    {
      title: "Saldo Limite",
      url: "/limit-balance",
      icon: Calculator,
    },
    ...(showSettings ? [{
      title: "Configurações",
      url: "/settings",
      icon: Settings,
    }] : []),
  ];

  return (
    <>
      <Sidebar className="border-r border-primary/10 shadow-xl bg-white opacity-100">
        <SidebarContent className="bg-white pt-16">
          <SidebarGroup>
            <SidebarGroupLabel className="px-6 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60 mb-2">
              Navegação Principal
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="px-3">
                {navItems.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton 
                      onClick={() => handleNavigation(item.url)}
                      isActive={pathname === item.url}
                      className={`
                        py-6 px-4 rounded-xl transition-all duration-200
                        ${pathname === item.url 
                          ? "bg-primary text-white shadow-lg shadow-primary/20 font-bold" 
                          : "hover:bg-primary/5 text-muted-foreground hover:text-primary"}
                      `}
                    >
                      <item.icon className={`h-5 w-5 shrink-0 ${pathname === item.url ? "text-white" : ""}`} />
                      <span className="text-base leading-tight text-left">{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="p-6 bg-white border-t">
          <div className="space-y-4">
            <div 
              onClick={() => setShowProfileModal(true)}
              className="flex items-center gap-3 p-2 rounded-xl border border-primary/5 bg-muted/30 cursor-pointer hover:bg-muted/50 transition-colors group/avatar"
            >
              <Avatar className="h-10 w-10 border-2 border-white shadow-sm transition-transform group-hover/avatar:scale-105">
                <AvatarImage src={user.photoURL || ""} />
                <AvatarFallback className="bg-primary/10 text-primary font-bold">
                  {user.displayName?.charAt(0) || user.email?.charAt(0)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0 overflow-hidden">
                <p className="text-sm font-bold text-primary truncate leading-none mb-1">
                  {user.displayName || "Usuário"}
                </p>
                <div className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                  <UserIcon className="h-2.5 w-2.5" />
                  <span>Perfil</span>
                  <span>•</span>
                  <span className="text-primary font-extrabold">{roleLabel}</span>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground opacity-30 group-hover/avatar:opacity-100 transition-opacity" />
            </div>
            
            <button 
              onClick={handleLogout}
              className="w-full flex items-center justify-between p-3 rounded-xl text-destructive hover:bg-destructive/10 transition-colors font-bold group"
            >
              <div className="flex items-center gap-3">
                <LogOut className="h-5 w-5" />
                <span>Sair do sistema</span>
              </div>
              <ChevronRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-all transform group-hover:translate-x-1" />
            </button>
          </div>
        </SidebarFooter>
      </Sidebar>

      <ProfileModal 
        user={user} 
        open={showProfileModal} 
        onOpenChange={setShowProfileModal} 
      />

      <AlertDialog open={showExitConfirm} onOpenChange={setShowExitConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Alterações não salvas
            </AlertDialogTitle>
            <AlertDialogDescription>
              Você fez alterações nas configurações que ainda não foram salvas. Se sair agora, as mudanças serão perdidas. Deseja sair mesmo assim?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingUrl(null)}>Permanecer e Salvar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmNavigation}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Sair sem salvar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
