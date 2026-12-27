"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { AppSidebar } from "@/components/AppSidebar";
import {
  appendDynamicConcepts,
  clearProgress,
  computeTopicReadiness,
  getAllConcepts,
  loadJdState,
  loadProgress,
  loadSessionConfig,
  saveJdState,
  saveSessionConfig,
} from "@/lib/storage";
import {
  TOPICS,
  TOPIC_LABELS,
  type Concept,
  type JdWeights,
  type ProgressMap,
  type SessionConfig,
  type SessionMode,
  type SyncMeta,
  type TopicId,
} from "@/types/schema";

interface DashboardClientProps {
  staticConcepts: Concept[];
  syncMeta?: SyncMeta;
}

export function DashboardClient({
  staticConcepts,
  syncMeta,
}: DashboardClientProps) {
  const router = useRouter();
  const [concepts, setConcepts] = useState<Concept[]>(staticConcepts);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [topicFilter, setTopicFilter] = useState<TopicId | "all">("all");
  const [count, setCount] = useState<3 | 5 | 10>(5);
  const [mode, setMode] = useState<SessionMode>("standard");
  const [refillingTopic, setRefillingTopic] = useState<TopicId | null>(null);
  const [refillError, setRefillError] = useState<string | null>(null);

  // JD Drawer state
  const [jdOpen, setJdOpen] = useState(false);
  const [jdText, setJdText] = useState("");
  const [jdWeights, setJdWeights] = useState<JdWeights | null>(null);
  const [jdSummary, setJdSummary] = useState<string | null>(null);
  const [jdSkills, setJdSkills] = useState<string[]>([]);
  const [jdLoading, setJdLoading] = useState(false);
  const [jdError, setJdError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setConcepts(getAllConcepts(staticConcepts));
      setProgress(loadProgress());
      const savedSession = loadSessionConfig();
      setTopicFilter(savedSession.topicFilter);
      setCount(savedSession.count);
      setMode(savedSession.mode);

      const savedJd = loadJdState();
      if (savedJd.weights) {
        setJdWeights(savedJd.weights);
        setJdSummary(savedJd.summary);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [staticConcepts]);

  const readiness = useMemo(
    () => computeTopicReadiness(concepts, progress),
    [concepts, progress]
  );

  const filteredConcepts = useMemo(() => {
    if (topicFilter === "all") return concepts;
    return concepts.filter((c) => c.topic === topicFilter);
  }, [concepts, topicFilter]);

  const handleResetProgress = () => {
    clearProgress();
    setProgress({});
  };

  const handleRefillTopic = async (topic: TopicId) => {
    if (refillingTopic) return;
    setRefillingTopic(topic);
    setRefillError(null);

    try {
      const existingTitles = concepts
        .filter((c) => c.topic === topic)
        .map((c) => c.title);

      const res = await fetch("/api/refill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, existingTitles, count: 5 }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to refill concepts.");
      }

      if (Array.isArray(data.concepts) && data.concepts.length > 0) {
        appendDynamicConcepts(data.concepts as Concept[]);
        setConcepts(getAllConcepts(staticConcepts));
      }
    } catch (err) {
      setRefillError(
        err instanceof Error ? err.message : "Failed to refill topic."
      );
    } finally {
      setRefillingTopic(null);
    }
  };

  const handleAnalyzeJd = async () => {
    setJdError(null);
    if (jdText.trim().length < 20) {
      setJdError("Paste at least 20 characters from a job description.");
      return;
    }

    setJdLoading(true);
    try {
      const res = await fetch("/api/parse-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jdText }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to analyze job description.");
      }

      setJdWeights(data.weights);
      setJdSummary(data.summary);
      setJdSkills(data.extracted_skills || []);
      saveJdState(data.weights, data.summary);
      setMode("jd");
      setTopicFilter("all");
    } catch (err) {
      setJdError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setJdLoading(false);
    }
  };

  const handleClearJd = () => {
    setJdWeights(null);
    setJdSummary(null);
    setJdSkills([]);
    saveJdState(null, null);
    if (mode === "jd") {
      setMode("standard");
    }
  };

  const handleStartSession = (overrideMode?: SessionMode) => {
    const activeMode = overrideMode ?? mode;
    const config: SessionConfig = {
      topicFilter: activeMode === "jd" ? "all" : topicFilter,
      count,
      mode: activeMode,
      jdWeights: activeMode === "jd" ? jdWeights : null,
      jdSummary: activeMode === "jd" ? jdSummary : null,
    };
    saveSessionConfig(config);
    router.push("/interview");
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-page">
      <AppSidebar
        readiness={readiness}
        concepts={concepts}
        syncMeta={syncMeta}
        selectedTopic={topicFilter}
        onSelectTopic={(t) => setTopicFilter(t)}
        onRefillTopic={handleRefillTopic}
        refillingTopic={refillingTopic}
        onResetProgress={handleResetProgress}
      />

      <main className="flex-1 px-5 py-7 md:px-10 md:py-9">
        <div className="max-w-[860px] mx-auto space-y-6">
          {/* Header */}
          <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-4 border-b border-subtle">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-primary">
                Practice Session
              </h1>
              <p className="text-sm text-secondary mt-1">
                Configure a 40/40/20 spaced-repetition mock interview or target a
                job description.
              </p>
            </div>
            <div className="font-mono text-xs text-secondary">
              {concepts.length} concepts indexed
            </div>
          </header>

          {/* Session Controls Card */}
          <section className="bg-surface border border-subtle rounded-md p-5 space-y-5">
            {/* Topic Selector */}
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary mb-2.5">
                Topic Scope
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setTopicFilter("all")}
                  className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                    topicFilter === "all"
                      ? "bg-primary text-white border-primary"
                      : "bg-surface text-primary border-subtle hover:bg-page"
                  }`}
                >
                  All Topics ({concepts.length})
                </button>
                {TOPICS.map((t) => {
                  const r = readiness[t.id];
                  const active = topicFilter === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTopicFilter(t.id)}
                      className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer flex items-center gap-2 ${
                        active
                          ? "bg-primary text-white border-primary"
                          : "bg-surface text-primary border-subtle hover:bg-page"
                      }`}
                    >
                      <span>{t.shortLabel}</span>
                      <span
                        className={`font-mono text-[11px] ${
                          active ? "text-white/80" : "text-secondary"
                        }`}
                      >
                        {r.unseen}u/{r.solid}s
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Length & Mode Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-subtle">
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary mb-2">
                  Session Length
                </label>
                <div className="inline-flex rounded border border-subtle overflow-hidden">
                  {([3, 5, 10] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCount(n)}
                      className={`px-4 py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer border-r last:border-r-0 border-subtle ${
                        count === n
                          ? "bg-page text-primary font-semibold"
                          : "bg-surface text-secondary hover:text-primary"
                      }`}
                    >
                      {n} Qs
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary mb-2">
                  Interview Mode
                </label>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "standard", label: "Standard 40/40/20" },
                      { id: "rapid", label: "Rapid 2-Min Revision" },
                      { id: "jd", label: "JD-Targeted" },
                    ] as const
                  ).map((m) => {
                    const disabled = m.id === "jd" && !jdWeights;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setMode(m.id)}
                        className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                          disabled
                            ? "opacity-45 cursor-not-allowed border-subtle text-secondary bg-page"
                            : "cursor-pointer"
                        } ${
                          mode === m.id && !disabled
                            ? "border-accent text-accent bg-accent/5"
                            : !disabled
                            ? "border-subtle text-primary bg-surface hover:bg-page"
                            : ""
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Active JD Summary Pill Bar */}
            {jdWeights && (
              <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                      Active JD Profile
                    </div>
                    {jdSummary && (
                      <p className="text-xs text-primary mt-0.5">{jdSummary}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleClearJd}
                    className="text-secondary hover:text-primary p-1 cursor-pointer"
                    title="Clear JD profile"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.entries(jdWeights) as [TopicId, number][]).map(
                    ([topicId, weight]) => (
                      <span
                        key={topicId}
                        className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-surface text-primary"
                      >
                        {topicId} {weight}%
                      </span>
                    )
                  )}
                </div>
              </div>
            )}

            {/* Start Button */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono text-xs text-secondary">
                {mode === "standard" &&
                  "Selection: 40% unseen, 40% core due, 20% weak spots."}
                {mode === "rapid" &&
                  "Selection: Concise core concepts for fast recall."}
                {mode === "jd" &&
                  "Selection: Weighted proportionally to extracted JD topics."}
              </div>
              <button
                type="button"
                onClick={() => handleStartSession()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors cursor-pointer"
              >
                <span>Start Interview Session</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>

          {/* JD Paste Drawer */}
          <section className="bg-surface border border-subtle rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() => setJdOpen((prev) => !prev)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-page/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-accent" />
                <div>
                  <div className="text-sm font-medium text-primary">
                    Job Description Targeting
                  </div>
                  <div className="text-xs text-secondary">
                    Paste a QA / SDET job description to extract topic weights
                  </div>
                </div>
              </div>
              {jdOpen ? (
                <ChevronUp className="w-4 h-4 text-secondary" />
              ) : (
                <ChevronDown className="w-4 h-4 text-secondary" />
              )}
            </button>

            {jdOpen && (
              <div className="px-5 pb-5 pt-2 border-t border-subtle space-y-3">
                <textarea
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  rows={5}
                  placeholder="Paste the job description responsibilities and requirements here..."
                  className="w-full rounded border border-subtle bg-page p-3 text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
                />

                {jdError && (
                  <p className="text-xs text-missed font-medium">{jdError}</p>
                )}

                {jdSkills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {jdSkills.map((skill) => (
                      <span
                        key={skill}
                        className="font-mono text-[11px] px-2 py-0.5 rounded bg-page border border-subtle text-secondary"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={jdLoading}
                    onClick={handleAnalyzeJd}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-primary transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {jdLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{jdLoading ? "Analyzing..." : "Analyze JD"}</span>
                  </button>
                  {jdWeights && (
                    <button
                      type="button"
                      onClick={() => handleStartSession("jd")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer"
                    >
                      <span>Start Targeted Session</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Concept Bank List */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Concept Bank ({filteredConcepts.length})
                </h2>
                {topicFilter !== "all" &&
                  readiness[topicFilter].unseen < 5 && (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-shaky">
                        Low pool ({readiness[topicFilter].unseen} unseen)
                      </span>
                      <button
                        type="button"
                        disabled={refillingTopic !== null}
                        onClick={() => handleRefillTopic(topicFilter)}
                        className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-surface hover:bg-page text-accent hover:text-accent-hover transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {refillingTopic === topicFilter ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Plus className="w-3 h-3" />
                        )}
                        <span>
                          {refillingTopic === topicFilter
                            ? "Refilling..."
                            : "Refill +5"}
                        </span>
                      </button>
                    </div>
                  )}
              </div>
              <span className="font-mono text-[11px] text-secondary">
                {topicFilter === "all"
                  ? "All Topics"
                  : TOPIC_LABELS[topicFilter]}
              </span>
            </div>

            {refillError && (
              <p className="text-xs text-missed font-medium">{refillError}</p>
            )}

            <div className="bg-surface border border-subtle rounded-md divide-y divide-subtle">
              {filteredConcepts.map((c) => {
                const p = progress[c.concept_id];
                const ratingLabel = p ? p.last_rating.toUpperCase() : "UNSEEN";
                const ratingColor = !p
                  ? "text-secondary border-subtle"
                  : p.last_rating === "solid"
                  ? "text-solid border-solid/30"
                  : p.last_rating === "shaky"
                  ? "text-shaky border-shaky/30"
                  : "text-missed border-missed/30";
                const isOutdated = c.freshness?.status === "outdated";

                return (
                  <div key={c.concept_id} className="px-4 py-3 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium text-primary">
                            {c.title}
                          </span>
                          {c.is_core && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-subtle bg-page text-primary">
                              CORE
                            </span>
                          )}
                          {c.source.type === "web_trend" && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-accent/30 bg-accent/5 text-accent">
                              WEB TREND
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1 font-mono text-[11px] text-secondary flex-wrap">
                          <span>{TOPIC_LABELS[c.topic]}</span>
                          <span>/</span>
                          <span>{c.subtopic}</span>
                          <span>/</span>
                          <span>{c.difficulty}</span>
                          <span>/</span>
                          <span className="inline-flex items-center gap-1">
                            <FileText className="w-3 h-3" />
                            {c.source.file_name}
                            {c.source.page_number !== null
                              ? ` p.${c.source.page_number}`
                              : ""}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {p && (
                          <span className="font-mono text-[11px] text-secondary">
                            {p.times_asked}x
                          </span>
                        )}
                        <span
                          className={`font-mono text-[10px] px-2 py-0.5 rounded border ${ratingColor}`}
                        >
                          {ratingLabel}
                        </span>
                      </div>
                    </div>

                    {isOutdated && c.freshness.conflict_note && (
                      <div className="px-3 py-2 rounded border border-[#B45309] bg-[#FFFBEB] flex items-start gap-2 text-xs">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0 mt-0.5" />
                        <div>
                          <span className="font-mono text-[11px] font-semibold text-[#B45309]">
                            Outdated Note Detected:
                          </span>{" "}
                          <span className="text-primary">
                            {c.freshness.conflict_note}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
