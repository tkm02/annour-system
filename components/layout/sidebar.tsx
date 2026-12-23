"use client";

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/auth-context";
import { activeHref, groupBySection } from "@/lib/nav-ui";
import { navigationFor, type IconName, type NavItem } from "@/lib/navigation";
import { roleLabel } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { useEffect, useRef } from "react";
import {
  CalendarCheck,
  Award,
  BadgeCheck,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FlaskConical,
  GraduationCap,
  Heart,
  KeyRound,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Stethoscope,
  Pill,
  Store,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV_ICONS: Record<IconName, LucideIcon> = {
  dashboard: LayoutDashboard,
  users: Users,
  badge: BadgeCheck,
  certificate: Award,
  message: MessageSquare,
  settings: Settings,
  access: KeyRound,
  finance: BarChart3,
  health: Heart,
  science: FlaskConical,
  assign: ClipboardList,
  file: FileText,
  wallet: Wallet,
  "trending-up": TrendingUp,
  "trending-down": TrendingDown,
  report: FileText,
  teacher: GraduationCap,
  visitor: UserCheck,
  stethoscope: Stethoscope,
  pill: Pill,
  census: ClipboardCheck,
  store: Store,
  attendance: CalendarCheck,
};

interface SidebarProps {
  /** Barre réduite aux icônes (bureau) */
  collapsed: boolean;
  onToggleCollapsed: () => void;
  /** Tiroir ouvert (< 1024 px) */
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

function NavLink({ item, isActive, collapsed, onNavigate }: {
  item: NavItem;
  isActive: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = NAV_ICONS[item.icon];
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex h-[42px] items-center gap-3 rounded-xl text-[13.5px] transition-colors",
        collapsed ? "justify-center px-0" : "px-3",
        isActive
          ? "bg-nav-active font-bold text-nav-active-foreground"
          : "font-medium text-sidebar-foreground hover:bg-primary/[0.06] hover:text-foreground"
      )}
    >
      {/* Entrée active : icône légèrement remplie (pas de variante pleine dans lucide, décision du 2026-12-17) */}
      <Icon
        className="h-[19px] w-[19px] shrink-0"
        strokeWidth={isActive ? 2 : 1.8}
        fill={isActive ? "currentColor" : "none"}
        fillOpacity={isActive ? 0.18 : undefined}
        aria-hidden="true"
      />
      <span className={cn("min-w-0 flex-1 truncate", collapsed && "sr-only")}>{item.name}</span>
      {/* Repère de marque de l'entrée active (décor : aria-current porte l'information) */}
      {isActive && !collapsed && <span className="size-2 shrink-0 rounded-full bg-brand" aria-hidden="true" />}
    </Link>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.name}</TooltipContent>
    </Tooltip>
  );
}

function SidebarBody({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname() ?? "";
  const { user } = useAuth();
  const items = navigationFor(user?.role);
  const active = activeHref(items, pathname);
  const sections = groupBySection(items);
  const nav = useRef<HTMLElement>(null);

  // La coquille est remontée à chaque page : l'entrée active est ramenée dans la partie visible du menu
  useEffect(() => {
    const zone = nav.current;
    const actif = zone?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!zone || !actif) return;
    const z = zone.getBoundingClientRect();
    const a = actif.getBoundingClientRect();
    if (a.top < z.top || a.bottom > z.bottom) zone.scrollTop += a.top - z.top - (z.height - a.height) / 2;
  }, [active]);

  return (
    <nav ref={nav} className="flex-1 overflow-y-auto px-3 pt-1.5 pb-2" aria-label="Navigation principale">
      {sections.map((section, index) => (
        <div key={section.title} className={cn(index > 0 && (collapsed ? "mt-5" : "mt-4"))}>
          {/* Titres sur le fond de la coque : --muted-foreground (6,85:1), --subtle-foreground n'y suffit pas */}
          {!collapsed && (
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              {section.title}
            </p>
          )}
          <ul role="list" className="flex flex-col gap-0.5" aria-label={collapsed ? section.title : undefined}>
            {section.items.map((item) => (
              <li key={item.href}>
                <NavLink item={item} isActive={item.href === active} collapsed={collapsed} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function RoleFooter({ collapsed }: { collapsed: boolean }) {
  const { user } = useAuth();
  if (!user || collapsed) return null;
  return (
    <div className="rounded-xl bg-card px-3 py-2 shadow-soft">
      <p className="text-xs text-muted-foreground">Connecté en tant que</p>
      <p className="text-sm font-semibold text-foreground">{roleLabel(user.role)}</p>
    </div>
  );
}

export default function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, setMobileOpen }: SidebarProps) {
  const close = () => setMobileOpen(false);

  return (
    <>
      {/* Bureau (≥ 1024 px) : barre fixe, dépliée ou réduite aux icônes */}
      <aside
        className={cn(
          // Sous la barre du haut (72 px) ; le logo est dans la barre, aligné sur les entrées du menu
          "hidden lg:fixed lg:top-[4.5rem] lg:bottom-0 lg:left-0 lg:z-30 lg:flex lg:flex-col bg-sidebar transition-[width] duration-200",
          collapsed ? "lg:w-[5.25rem]" : "lg:w-[16.75rem]"
        )}
      >
        <SidebarBody collapsed={collapsed} />
        {/* Le rôle est affiché dans la barre du haut, sous le nom (bureau) */}
        <div className="px-3 pt-2.5 pb-2">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Déplier le menu" : "Réduire le menu"}
            aria-expanded={!collapsed}
            className={cn(
              "flex h-[34px] w-full items-center gap-2 rounded-[10px] text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-primary/[0.06] hover:text-foreground",
              collapsed ? "justify-center" : "px-3"
            )}
          >
            {collapsed
              ? <ChevronRight className="h-4 w-4" aria-hidden="true" />
              : <ChevronLeft className="h-4 w-4" aria-hidden="true" />}
            {!collapsed && <span>Réduire le menu</span>}
          </button>
        </div>
      </aside>

      {/* Mobile et tablette (< 1024 px) : tiroir modal (focus piégé, Échap, retour du focus) */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 max-w-[85vw] gap-0 bg-sidebar p-0 sm:max-w-72 lg:hidden">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Navigation principale du back-office</SheetDescription>
          <div className="h-4 shrink-0" aria-hidden="true" />
          <SidebarBody collapsed={false} onNavigate={close} />
          <div className="px-3 pt-2 pb-4">
            <RoleFooter collapsed={false} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
