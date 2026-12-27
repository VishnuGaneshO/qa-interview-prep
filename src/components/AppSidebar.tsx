"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  FileSearch,
  LayoutDashboard,
  Mic,
  RotateCcw,
  Terminal,
} from "lucide-react";

interface AppSidebarProps {
  onResetProgress?: () => void;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/interview", label: "Mock Interviews", icon: Mic },
  { href: "/questions", label: "Q&A Bank", icon: BookOpen },
  { href: "/jd-analysis", label: "JD Analysis", icon: FileSearch },
  { href: "/sandboxes", label: "Sandboxes", icon: Terminal },
] as const;

export function AppSidebar({ onResetProgress }: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="w-full md:w-[240px] md:min-h-screen shrink-0 border-b md:border-b-0 md:border-r border-subtle bg-surface flex flex-col justify-between">
      <div>
        {/* Brand Header */}
        <div className="px-5 py-4 border-b border-subtle">
          <Link
            href="/"
            className="text-sm font-semibold tracking-tight text-primary hover:text-accent transition-colors"
          >
            QA Prep
          </Link>
        </div>

        {/* Primary Navigation */}
        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const isActive = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-page text-primary border border-subtle"
                    : "text-secondary hover:text-primary hover:bg-page/60 border border-transparent"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer */}
      {onResetProgress && (
        <div className="p-4 border-t border-subtle">
          <button
            type="button"
            onClick={onResetProgress}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-subtle text-xs text-secondary hover:text-primary hover:bg-page transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Reset Progress</span>
          </button>
        </div>
      )}
    </aside>
  );
}
