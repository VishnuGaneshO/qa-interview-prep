"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  FileSearch,
  LayoutDashboard,
  Loader2,
  Mic,
  Plus,
  RotateCcw,
  Terminal,
} from "lucide-react";
import {
  TOPICS,
  type Concept,
  type SyncMeta,
  type TopicId,
  type TopicReadiness,
} from "@/types/schema";

const TOPIC_FOCUS_AREA: Record<TopicId, string> = {
  selenium_java: "Waits, POM & WebDriver",
  playwright_js: "Locators & Network",
  postman_api: "Collections & Newman",
  rest_assured: "Specs, POJOs & Schema",
  jmeter: "Load & Correlation",
  sql_basics: "JOINs & Data Checks",
  manual_testing: "Test Design & Triage",
};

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
  selectedTopic = "all",
  onSelectTopic,
  onRefillTopic,
  refillingTopic = null,
  onResetProgress,
}: AppSidebarProps) {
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

        {/* Navigation */}
        <nav className="p-3 space-y-1 border-b border-subtle">
          <Link
            href="/dashboard"
            className={`flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium transition-colors ${
              pathname === "/dashboard"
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
          <Link
            href="/questions"
            className={`flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium transition-colors ${
              pathname === "/questions"
                ? "bg-page text-primary border border-subtle"
                : "text-secondary hover:text-primary hover:bg-page/60 border border-transparent"
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>Q&amp;A Bank</span>
          </Link>
          <Link
            href="/jd-analysis"
            className={`flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium transition-colors ${
              pathname === "/jd-analysis"
                ? "bg-page text-primary border border-subtle"
                : "text-secondary hover:text-primary hover:bg-page/60 border border-transparent"
            }`}
          >
            <FileSearch className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>JD Analysis</span>
          </Link>
        </nav>

        {/* Topics */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
              Topics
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

          <div className="space-y-1.5">
            {TOPICS.map((topic) => {
              const stats = readiness[topic.id];
              const isSelected = selectedTopic === topic.id;
              const needsFresh = stats.unseen < 5;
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
                    className={`w-full text-left px-2.5 py-2 ${
                      onSelectTopic ? "cursor-pointer" : "cursor-default"
                    }`}
                  >
                    <div className="text-xs font-medium text-primary truncate">
                      {topic.shortLabel}
                    </div>
                    <div className="text-[11px] text-secondary mt-0.5 truncate">
                      {TOPIC_FOCUS_AREA[topic.id]}
                    </div>
                  </button>

                  {needsFresh && onRefillTopic && (
                    <div className="px-2.5 pb-2">
                      <button
                        type="button"
                        disabled={isRefilling || refillingTopic !== null}
                        onClick={() => onRefillTopic(topic.id)}
                        className="w-full inline-flex items-center justify-center gap-1 text-[11px] px-2 py-1 rounded border border-subtle bg-surface hover:bg-page text-accent hover:text-accent-hover transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isRefilling ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Plus className="w-3 h-3" />
                        )}
                        <span>
                          {isRefilling ? "Loading..." : "Load Fresh Questions"}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer */}
      {onResetProgress && (
        <div className="p-4 border-t border-subtle">
          <button
            type="button"
            onClick={onResetProgress}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-subtle text-xs text-secondary hover:text-primary hover:bg-page transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Progress</span>
          </button>
        </div>
      )}
    </aside>
  );
}
