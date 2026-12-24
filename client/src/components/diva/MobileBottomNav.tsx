import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import type { WorkspaceId } from "@/pages/homeUi";
import { BarChart3, Bell, MapPin, Menu, ShieldAlert } from "lucide-react";

interface MobileBottomNavProps {
  activeWorkspace: WorkspaceId;
  notificationsCount?: number;
  tone?: "light" | "dark";
  onSelectWorkspace: (workspace: WorkspaceId) => void;
  onOpenMore: () => void;
}

/**
 * Native-style mobile bottom navigation dock (visible below lg breakpoint).
 * Leaves the desktop sidebar & top header unchanged.
 */
export function MobileBottomNav({
  activeWorkspace,
  notificationsCount = 0,
  tone = "light",
  onSelectWorkspace,
  onOpenMore,
}: MobileBottomNavProps) {
  const { tr } = useLanguage();
  const isDark = tone === "dark";

  const tabs: Array<{ id: WorkspaceId; label: string; icon: typeof BarChart3; badge?: number }> = [
    { id: "dashboard", label: "Home", icon: BarChart3 },
    { id: "map", label: "Map", icon: MapPin },
    { id: "notifications", label: "Alerts", icon: Bell, badge: notificationsCount },
    { id: "risk", label: "Risk", icon: ShieldAlert },
  ];

  const isMoreActive =
    activeWorkspace === "capacity" ||
    activeWorkspace === "relocation" ||
    activeWorkspace === "dataset" ||
    activeWorkspace === "replay" ||
    activeWorkspace === "whatif" ||
    activeWorkspace === "cases" ||
    activeWorkspace === "reports";

  return (
    <nav
      aria-label={tr("Mobile navigation")}
      data-testid="mobile-bottom-nav"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t px-1 pt-1.5 pb-safe backdrop-blur-xl lg:hidden",
        isDark
          ? "border-[#1d3946] bg-[#06141d]/95 text-[#9fb7be] shadow-[0_-8px_24px_rgba(0,0,0,0.45)]"
          : "border-[#dbe6e9] bg-white/95 text-[#526b79] shadow-[0_-8px_24px_rgba(20,52,70,0.08)]"
      )}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeWorkspace === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectWorkspace(tab.id)}
            className={cn(
              "relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition-colors",
              active
                ? isDark
                  ? "text-[#38bdf8]"
                  : "text-[#14657c]"
                : isDark
                ? "text-[#8ea8b0] hover:text-white"
                : "text-[#637c88] hover:text-[#15384f]"
            )}
          >
            <span
              className={cn(
                "relative flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                active && (isDark ? "bg-[#0e3244]" : "bg-[#e3f3f6]")
              )}
            >
              <Icon className="h-[18px] w-[18px]" />
              {tab.badge && tab.badge > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 min-w-[16px] rounded-full bg-[#e11d48] px-1 text-center text-[9px] font-extrabold leading-4 text-white">
                  {tab.badge > 99 ? "99+" : tab.badge}
                </span>
              ) : null}
            </span>
            <span className="truncate max-w-full px-1">{tr(tab.label)}</span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={onOpenMore}
        className={cn(
          "relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition-colors",
          isMoreActive
            ? isDark
              ? "text-[#38bdf8]"
              : "text-[#14657c]"
            : isDark
            ? "text-[#8ea8b0] hover:text-white"
            : "text-[#637c88] hover:text-[#15384f]"
        )}
      >
        <span
          className={cn(
            "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
            isMoreActive && (isDark ? "bg-[#0e3244]" : "bg-[#e3f3f6]")
          )}
        >
          <Menu className="h-[18px] w-[18px]" />
        </span>
        <span>{tr("More")}</span>
      </button>
    </nav>
  );
}
