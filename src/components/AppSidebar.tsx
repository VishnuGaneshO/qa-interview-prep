"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Loader2, Mic, Plus, RotateCcw, Terminal } from "lucide-react";
import {
  TOPICS,
  type Concept,
  type SyncMeta,
  type TopicId,
  type TopicReadiness,
} from "@/types/schema";

interface AppSidebarProps {
  readiness: Record<TopicId, TopicReadiness>;
  concepts?: Concept[];
  syncMeta?: SyncMeta;
  selectedTopic?: TopicId | "all";
  onSelectTopic?: (topic: TopicId | "all") => void;
  onRefillTopic?: (topic: TopicId) => void;
  refillingTopic?: TopicId | null;
  onResetProgress?: () => void;
}

export function AppSidebar({
  readiness,
  concepts = [],
  syncMeta,
  selectedTopic = "all",
  onSelectTopic,
  onRefillTopic,
  refillingTopic = null,
  onResetProgress,
}: AppSidebarProps) {
  const pathname = usePathname();

  const totals = Object.values(readiness).reduce(
    (acc, r) => {
      acc.total += r.total;
      acc.solid += r.solid;
      acc.shaky += r.shaky;
      acc.missed += r.missed;
      acc.unseen += r.unseen;
      return acc;
    },
    { total: 0, solid: 0, shaky: 0, missed: 0, unseen: 0 }
  );

  const webTrendCount = concepts.filter(
    (c) => c.source.type === "web_trend"
  ).length;
  const userPdfCount = concepts.filter(
    (c) => c.source.type === "user_pdf"
  ).length;

  const formattedSyncDate = syncMeta?.last_synced_at
    ? syncMeta.last_synced_at.slice(0, 10)
    : null;

  return (
    <aside className="w-full md:w-[240px] md:min-h-screen shrink-0 border-b md:border-b-0 md:border-r border-subtle bg-surface flex flex-col justify-between">
      <div>
        {/* Brand Header */}
        <div className="px-5 py-4 border-b border-subtle flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold tracking-tight text-primary">
              QA Interview Prep
            </div>
            <div className="font-mono text-[11px] text-secondary mt-0.5">
              40/40/20 ENGINE
            </div>
          </div>
          <span className="font-mono text-[11px] px-1.5 py-0.5 border border-subtle text-secondary rounded">
            {totals.solid}/{totals.total}
          </span>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1 border-b border-subtle">
          <Link
            href="/"
            className={`flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium transition-colors ${
              pathname === "/"
                ? "bg-page text-primary border border-subtle"
                : "text-secondary hover:text-primary hover:bg-page/60 border border-transparent"
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span>Dashboard</span>
          </Link>
          <Link
            href="/interview"
            className={`flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium transition-colors ${
              pathname === "/interview"
                ? "bg-page text-primary border border-subtle"
                : "text-secondary hover:text-primary hover:bg-page/60 border border-transparent"
            }`}
          >
            <Mic className="w-4 h-4 shrink-0" />
            <span>Mock Interview</span>
          </Link>
          <Link
            href="/sandboxes"
            className={`flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium transition-colors ${
              pathname === "/sandboxes"
                ? "bg-page text-primary border border-subtle"
                : "text-secondary hover:text-primary hover:bg-page/60 border border-transparent"
            }`}
          >
            <Terminal className="w-4 h-4 shrink-0" />
            <span>Sandboxes</span>
          </Link>
        </nav>

        {/* Topic Readiness */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
              Topic Readiness
            </span>
            {onSelectTopic && selectedTopic !== "all" && (
              <button
                type="button"
                onClick={() => onSelectTopic("all")}
                className="font-mono text-[11px] text-accent hover:text-accent-hover cursor-pointer"
              >
                All
              </button>
            )}
          </div>

          <div className="space-y-2">
            {TOPICS.map((topic) => {
              const stats = readiness[topic.id];
              const isSelected = selectedTopic === topic.id;
              const isLowPool = stats.unseen < 5;
              const isRefilling = refillingTopic === topic.id;

              return (
                <div
                  key={topic.id}
                  className={`rounded border transition-colors ${
                    isSelected
                      ? "bg-page border-accent"
                      : "bg-surface border-transparent hover:border-subtle hover:bg-page/50"
                  }`}
                >
                  <button
                    type="button"
                    disabled={!onSelectTopic}
                    onClick={() => onSelectTopic?.(topic.id)}
                    className={`w-full text-left px-2.5 pt-2 pb-1.5 ${
                      onSelectTopic ? "cursor-pointer" : "cursor-default"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-primary truncate pr-2">
                        {topic.shortLabel}
                      </span>
                      <span className="font-mono text-[11px] text-secondary shrink-0">
                        {stats.total}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 font-mono text-[10px]">
                      <span className="text-solid" title="Solid">
                        S:{stats.solid}
                      </span>
                      <span className="text-shaky" title="Shaky">
                        K:{stats.shaky}
                      </span>
                      <span className="text-missed" title="Missed">
                        M:{stats.missed}
                      </span>
                      <span className="text-secondary ml-auto" title="Unseen">
                        U:{stats.unseen}
                      </span>
                    </div>
                  </button>

                  {isLowPool && (
                    <div className="px-2.5 pb-2 pt-0.5 flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-shaky">
                        Low pool
                      </span>
                      {onRefillTopic && (
                        <button
                          type="button"
                          disabled={isRefilling || refillingTopic !== null}
                          onClick={() => onRefillTopic(topic.id)}
                          className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded border border-subtle bg-surface hover:bg-page text-accent hover:text-accent-hover transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isRefilling ? (
                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                          ) : (
                            <Plus className="w-2.5 h-2.5" />
                          )}
                          <span>{isRefilling ? "Adding..." : "Refill +5"}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer Stats / Sync Status / Reset */}
      <div className="p-4 border-t border-subtle space-y-2.5">
        <div className="flex items-center justify-between font-mono text-[11px] text-secondary">
          <span>Unseen: {totals.unseen}</span>
          <span>Due/Weak: {totals.shaky + totals.missed}</span>
        </div>

        <div className="pt-2 border-t border-subtle space-y-1 font-mono text-[10px] text-secondary">
          <div>
            Last trend sync:{" "}
            <span className="text-primary">
              {formattedSyncDate ?? "Not synced yet"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>web_trend: {webTrendCount}</span>
            <span>user_pdf: {userPdfCount}</span>
          </div>
        </div>

        {onResetProgress && (
          <button
            type="button"
            onClick={onResetProgress}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-subtle text-xs text-secondary hover:text-primary hover:bg-page transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Progress</span>
          </button>
        )}
      </div>
    </aside>
  );
}
