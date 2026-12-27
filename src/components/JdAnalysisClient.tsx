"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileSearch,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  deleteJdAnalysis,
  loadJdAnalyses,
  saveJdAnalysis,
} from "@/lib/storage";
import type {
  Concept,
  JdBreakdown,
  JdQaItem,
  SavedJdAnalysis,
} from "@/types/schema";

interface JdAnalysisClientProps {
  staticConcepts: Concept[];
}

function renderFormattedText(text: string) {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("```") && part.endsWith("```")) {
      const inner = part
        .replace(/^```[a-zA-Z0-9_-]*\s*\n?/, "")
        .replace(/\n?```$/, "");
      return (
        <pre
          key={idx}
          className="my-2.5 p-3 rounded border border-subtle bg-surface font-mono text-xs text-primary overflow-x-auto leading-relaxed"
        >
          {inner}
        </pre>
      );
    }
    const trimmed = part.trim();
    if (!trimmed) return null;
    return (
      <p
        key={idx}
        className="text-sm text-primary leading-[1.7] whitespace-pre-line"
      >
        {trimmed}
      </p>
    );
  });
}

export function JdAnalysisClient({
  staticConcepts: _staticConcepts,
}: JdAnalysisClientProps) {
  void _staticConcepts;
  const [history, setHistory] = useState<SavedJdAnalysis[]>([]);

  // Form state
  const [showForm, setShowForm] = useState(true);
  const [roleLabel, setRoleLabel] = useState("");
  const [jdText, setJdText] = useState("");
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Active result state
  const [activeId, setActiveId] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<JdBreakdown | null>(null);
  const [questions, setQuestions] = useState<JdQaItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [expandedIndices, setExpandedIndices] = useState<number[]>([]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const saved = loadJdAnalyses();
      setHistory(saved);
      if (saved[0]) {
        setActiveId(saved[0].id);
        setBreakdown(saved[0].breakdown);
        setQuestions(saved[0].questions);
        setRoleLabel(saved[0].label);
        setShowForm(false);
        setExpandedIndices(saved[0].questions.length > 0 ? [0] : []);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(questions.map((q) => q.category)));
    return ["All", ...unique];
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    if (categoryFilter === "All") {
      return questions.map((q, idx) => ({ item: q, originalIndex: idx }));
    }
    return questions
      .map((q, idx) => ({ item: q, originalIndex: idx }))
      .filter(({ item }) => item.category === categoryFilter);
  }, [categoryFilter, questions]);

  const allFilteredExpanded =
    filteredQuestions.length > 0 &&
    filteredQuestions.every(({ originalIndex }) =>
      expandedIndices.includes(originalIndex)
    );

  const handleToggleExpandAll = () => {
    if (allFilteredExpanded) {
      const visibleSet = new Set(
        filteredQuestions.map((x) => x.originalIndex)
      );
      setExpandedIndices((prev) => prev.filter((i) => !visibleSet.has(i)));
    } else {
      const next = new Set(expandedIndices);
      for (const { originalIndex } of filteredQuestions) {
        next.add(originalIndex);
      }
      setExpandedIndices(Array.from(next));
    }
  };

  const handleToggleIndex = (idx: number) => {
    setExpandedIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleNewAnalysis = () => {
    setActiveId(null);
    setRoleLabel("");
    setJdText("");
    setError(null);
    setShowForm(true);
  };

  const handleAnalyze = async () => {
    setError(null);
    if (jdText.trim().length < 30) {
      setError("Please paste at least 30 characters from a job description.");
      return;
    }

    const clampedCount = Math.min(
      20,
      Math.max(3, Math.round(questionCount) || 5)
    );
    setQuestionCount(clampedCount);
    setLoading(true);

    try {
      const res = await fetch("/api/jd-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jdText,
          questionCount: clampedCount,
          roleLabel: roleLabel.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to analyze job description.");
      }

      const nextBreakdown = data.breakdown as JdBreakdown;
      const nextQuestions = (data.questions ?? []) as JdQaItem[];
      const id = `jd-${Date.now().toString(36)}`;
      const label =
        roleLabel.trim() ||
        `${nextBreakdown.role_title} (${nextBreakdown.seniority_level})`;

      const savedItem: SavedJdAnalysis = {
        id,
        label,
        created_at: new Date().toISOString(),
        question_count: nextQuestions.length,
        breakdown: nextBreakdown,
        questions: nextQuestions,
      };

      const updatedHistory = saveJdAnalysis(savedItem);
      setHistory(updatedHistory);
      setActiveId(id);
      setBreakdown(nextBreakdown);
      setQuestions(nextQuestions);
      setShowForm(false);
      setCategoryFilter("All");
      setExpandedIndices(nextQuestions.length > 0 ? [0] : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to analyze job description."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLoadHistory = (item: SavedJdAnalysis) => {
    setActiveId(item.id);
    setBreakdown(item.breakdown);
    setQuestions(item.questions);
    setRoleLabel(item.label);
    setShowForm(false);
    setCategoryFilter("All");
    setExpandedIndices(item.questions.length > 0 ? [0] : []);
    setError(null);
  };

  const handleDeleteHistory = (id: string) => {
    const next = deleteJdAnalysis(id);
    setHistory(next);
    if (activeId === id) {
      if (next[0]) {
        handleLoadHistory(next[0]);
      } else {
        setActiveId(null);
        setBreakdown(null);
        setQuestions([]);
        setShowForm(true);
      }
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] grid grid-cols-1 lg:grid-cols-[20%_31%_49%] lg:divide-x divide-subtle">
      {/* Left Pane: + Analyze New JD & Saved Analyses */}
      <aside className="bg-page p-4 space-y-5 border-b lg:border-b-0 border-subtle">
        <button
          type="button"
          onClick={handleNewAnalysis}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>Analyze New Job</span>
        </button>

        <div className="space-y-2">
          <div className="font-mono text-[11px] uppercase tracking-wider text-secondary px-1">
            Saved Analyses
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-secondary px-1 leading-relaxed">
              Analyzed job descriptions will appear here for quick switching.
            </p>
          ) : (
            <div className="space-y-1">
              {history.map((item) => {
                const isActive = activeId === item.id && !showForm;
                return (
                  <div
                    key={item.id}
                    className={`group flex items-start justify-between gap-2 px-3 py-2.5 rounded-r border-l-2 transition-colors ${
                      isActive
                        ? "bg-accent-tint border-accent"
                        : "border-transparent hover:bg-surface"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadHistory(item)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div
                        className={`text-xs font-medium truncate ${
                          isActive ? "text-accent" : "text-primary"
                        }`}
                      >
                        {item.label}
                      </div>
                      <div className="font-mono text-[11px] text-secondary mt-0.5 truncate">
                        {item.breakdown.seniority_level} ·{" "}
                        {item.created_at.slice(0, 10)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteHistory(item.id)}
                      aria-label="Delete saved job analysis"
                      className="p-1 rounded text-secondary hover:text-missed transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Middle Pane: Input Form OR Role Breakdown */}
      <section className="bg-surface p-5 sm:p-6 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto border-b lg:border-b-0 border-subtle">
        {showForm || !breakdown ? (
          <div className="space-y-4">
            <div className="pb-3 border-b border-subtle flex items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                  New Analysis
                </div>
                <h1 className="text-base font-semibold text-primary mt-0.5">
                  Paste Job Description
                </h1>
              </div>
              {breakdown && (
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="font-mono text-xs text-secondary hover:text-primary cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary mb-1.5">
                Session Label (Optional)
              </label>
              <input
                type="text"
                value={roleLabel}
                onChange={(e) => setRoleLabel(e.target.value)}
                placeholder="e.g., Senior QA Engineer - Acme Corp"
                className="w-full rounded border border-subtle bg-page px-3 py-2 text-base sm:text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary mb-1.5">
                Job Description
              </label>
              <textarea
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                rows={9}
                placeholder="Paste responsibilities, required tools, and qualifications..."
                className="w-full rounded border border-subtle bg-page p-3 text-base sm:text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent leading-relaxed"
              />
            </div>

            <div className="space-y-2">
              <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                Questions to Generate (3–20)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {[5, 10, 15].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQuestionCount(preset)}
                    className={`px-3 py-1.5 rounded font-mono text-xs border transition-colors cursor-pointer ${
                      questionCount === preset
                        ? "bg-control text-primary font-semibold border-subtle"
                        : "bg-surface text-secondary border-subtle hover:bg-page"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
                <input
                  type="number"
                  min={3}
                  max={20}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-20 rounded border border-subtle bg-page px-2.5 py-1.5 font-mono text-base sm:text-xs text-primary focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            {error && <p className="text-xs text-missed font-medium">{error}</p>}

            <button
              type="button"
              disabled={loading}
              onClick={handleAnalyze}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSearch className="w-4 h-4" strokeWidth={1.5} />
              )}
              <span>
                {loading
                  ? "Analyzing & Generating..."
                  : "Analyze JD & Generate Q&As"}
              </span>
            </button>

            {loading && (
              <p className="font-mono text-[11px] text-secondary leading-relaxed">
                Generating tailored Q&amp;As. Larger counts take a few extra
                seconds.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="pb-3 border-b border-subtle flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                  Role Breakdown
                </div>
                <h1 className="text-lg font-semibold text-primary mt-0.5">
                  {breakdown.role_title}
                </h1>
              </div>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-page text-secondary shrink-0">
                {breakdown.seniority_level}
              </span>
            </div>

            {breakdown.summary && (
              <p className="text-sm text-primary leading-relaxed">
                {breakdown.summary}
              </p>
            )}

            {(breakdown.core_skills.length > 0 ||
              breakdown.tools_and_stack.length > 0) && (
              <div className="space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Core Skills &amp; Stack
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ...breakdown.core_skills,
                    ...breakdown.tools_and_stack,
                  ].map((item, idx) => (
                    <span
                      key={`${item}-${idx}`}
                      className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-page text-primary"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {breakdown.focus_areas.length > 0 && (
              <div className="pt-3 border-t border-subtle space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Priority Focus Areas
                </div>
                <ol className="space-y-1.5 text-xs text-primary leading-relaxed">
                  {breakdown.focus_areas.map((area, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="font-mono text-accent shrink-0">
                        {i + 1}.
                      </span>
                      <span>{area}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="pt-3 border-t border-subtle">
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="font-mono text-xs text-accent hover:text-accent-hover cursor-pointer"
              >
                Edit or Re-run Analysis
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Right Pane: Targeted Q&As */}
      <section className="bg-surface p-5 sm:p-6 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-subtle">
          <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
            Targeted Q&amp;As
          </span>
          {questions.length > 0 && (
            <button
              type="button"
              onClick={handleToggleExpandAll}
              className="font-mono text-xs text-accent hover:text-accent-hover cursor-pointer"
            >
              {allFilteredExpanded ? "Collapse All" : "Expand All"}
            </button>
          )}
        </div>

        {questions.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <p className="text-sm font-medium text-primary">
              No job analysis loaded
            </p>
            <p className="text-xs text-secondary max-w-sm mx-auto leading-relaxed">
              Paste a job description on the left or select a saved analysis to
              review targeted interview questions and model answers.
            </p>
          </div>
        ) : (
          <>
            {/* Category Pills */}
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1 rounded text-xs font-medium border transition-colors cursor-pointer ${
                    categoryFilter === cat
                      ? "bg-primary text-white border-primary"
                      : "bg-surface text-primary border-subtle hover:bg-page"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Expandable Q&A List */}
            <div className="border border-subtle rounded-md divide-y divide-subtle">
              {filteredQuestions.map(({ item, originalIndex }) => {
                const isExpanded = expandedIndices.includes(originalIndex);
                return (
                  <div key={originalIndex}>
                    <button
                      type="button"
                      onClick={() => handleToggleIndex(originalIndex)}
                      className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-page/50 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[11px] text-secondary">
                            Q{originalIndex + 1}
                          </span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-subtle bg-page text-accent">
                            {item.category}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-primary leading-snug">
                          {item.question}
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-secondary shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-secondary shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="px-5 pb-5 pt-3 border-t border-subtle bg-page/40 space-y-4">
                        {item.why_asked && (
                          <div className="space-y-1">
                            <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                              Why This Matters for This JD
                            </div>
                            <p className="text-xs text-primary leading-relaxed">
                              {item.why_asked}
                            </p>
                          </div>
                        )}

                        {item.model_answer && (
                          <div className="p-4 rounded-md border border-subtle bg-page space-y-1.5">
                            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                              Model Answer
                            </div>
                            <div className="space-y-2">
                              {renderFormattedText(item.model_answer)}
                            </div>
                          </div>
                        )}

                        {item.concept_explanation && (
                          <div className="space-y-1.5">
                            <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                              Concept Explained
                            </div>
                            <div className="space-y-2">
                              {renderFormattedText(item.concept_explanation)}
                            </div>
                          </div>
                        )}

                        {item.key_takeaways.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                              Key Takeaways
                            </div>
                            <ul className="space-y-1 text-xs text-primary leading-relaxed">
                              {item.key_takeaways.map((tk, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="font-mono text-accent shrink-0">
                                    •
                                  </span>
                                  <span>{tk}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
