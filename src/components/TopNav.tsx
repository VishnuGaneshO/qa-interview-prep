"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";

const NAV_LINKS = [
  { href: "/interview", label: "Mock Interviews" },
  { href: "/questions", label: "Q&A Bank" },
  { href: "/jd-analysis", label: "JD Analysis" },
  { href: "/sandboxes", label: "Sandboxes" },
] as const;

export function TopNav() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isLanding = pathname === "/";

  return (
    <header className="sticky top-0 z-50 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-subtle">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
        {/* Left: Wordmark */}
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="text-base font-semibold tracking-tight text-primary hover:text-accent transition-colors shrink-0"
        >
          QA Prep
        </Link>

        {/* Center: Workspace Links */}
        <nav className="hidden md:flex items-center gap-2">
          {NAV_LINKS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                  isActive
                    ? "text-accent bg-accent/10"
                    : "text-secondary hover:text-primary hover:bg-surface"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Landing CTA or Mobile Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          {isLanding && (
            <Link
              href="/interview"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors"
            >
              <span>Open Workspace</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="md:hidden p-2 rounded border border-subtle bg-surface text-primary hover:bg-page transition-colors cursor-pointer"
          >
            {mobileOpen ? (
              <X className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <Menu className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-subtle bg-surface px-6 py-3 space-y-1">
          {NAV_LINKS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`block px-3 py-2 rounded text-sm font-medium transition-colors ${
                  isActive
                    ? "text-accent bg-accent/10"
                    : "text-secondary hover:text-primary hover:bg-page"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          {isLanding && (
            <div className="pt-2">
              <Link
                href="/interview"
                onClick={() => setMobileOpen(false)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors"
              >
                <span>Open Workspace</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
