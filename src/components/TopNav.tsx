"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Terminal, X } from "lucide-react";

const NAV_LINKS = [
  { href: "/interview", label: "Mock Interviews" },
  { href: "/questions", label: "Question Bank" },
  { href: "/jd-analysis", label: "Job Analysis" },
  { href: "/sandboxes", label: "Sandboxes" },
] as const;

export function TopNav() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-subtle">
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 h-16 flex items-center justify-between gap-6">
        {/* Left: Teal Terminal Icon + Wordmark */}
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-primary hover:text-accent transition-colors shrink-0"
        >
          <Terminal className="w-4 h-4 text-accent" strokeWidth={1.75} />
          <span>Quality Workbench</span>
        </Link>

        {/* Right-aligned Desktop Links */}
        <nav className="hidden md:flex items-center gap-7 h-full ml-auto">
          {NAV_LINKS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors -mb-px ${
                  isActive
                    ? "text-accent border-accent"
                    : "text-secondary border-transparent hover:text-primary"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Mobile Hamburger Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={
            mobileOpen ? "Close navigation menu" : "Open navigation menu"
          }
          className="md:hidden p-2 rounded border border-subtle bg-surface text-primary hover:bg-page transition-colors cursor-pointer"
        >
          {mobileOpen ? (
            <X className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <Menu className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-subtle bg-surface px-4 py-3 space-y-1">
          {NAV_LINKS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`block px-3 py-2.5 rounded text-sm font-medium transition-colors ${
                  isActive
                    ? "text-accent bg-accent-tint border-l-2 border-accent"
                    : "text-secondary hover:text-primary hover:bg-page"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
