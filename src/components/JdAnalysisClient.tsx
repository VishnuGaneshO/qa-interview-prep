"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileSearch,
  Loader2,
  Trash2,
} from "lucide-react";
import { AppSidebar } from "@/components/AppSidebar";
import {
  computeTopicReadiness,
  deleteJdAnalysis,
  getAllConcepts,
  loadJdAnalyses,
  loadProgress,
  saveJdAnalysis,
} from "@/lib/storage";
import type {
  Concept,
  JdBreakdown,
  JdQaItem,
  ProgressMap,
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

export function JdAnalysisClient({ staticConcepts }: JdAnalysisClientProps) {
  const [concepts, setConcepts] = useState<Concept[]>(staticConcepts);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [history, setHistory] = useState<SavedJdAnalysis[]>([]);

  // Form state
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
      setConcepts(getAllConcepts(staticConcepts));
      setProgress(loadProgress());
      setHistory(loadJdAnalyses());
    });
    return () => {
      cancelled = true;
    };
  }, [staticConcepts]);

  const readiness = useMemo(
    () => computeTopicReadiness(concepts, progress),
    [concepts, progress]
  );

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

  const handleAnalyze = async () => {
    setError(null);
    if (jdText.trim().length < 30) {
      setError("Please paste at least 30 characters from a job description.");
      return;
    }

    const clampedCount = Math.min(20, Math.max(3, Math.round(questionCount) || 5));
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
    setCategoryFilter("All");
    setExpandedIndices(item.questions.length > 0 ? [0] : []);
    setError(null);
  };

  const handleDeleteHistory = (id: string) => {
    const next = deleteJdAnalysis(id);
    setHistory(next);
    if (activeId === id) {
      setActiveId(null);
      setBreakdown(null);
      setQuestions([]);
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-page">
      <AppSidebar readiness={readiness} />

      <main className="flex-1 px-5 py-7 md:px-10 md:py-9">
        <div className="max-w-[860px] mx-auto space-y-6">
          {/* Header */}
          <header className="pb-4 border-b border-subtle">
            <h1 className="text-xl font-semibold tracking-tight text-primary">
              JD Analysis &amp; Targeted Prep
            </h1>
            <p className="text-sm text-secondary mt-1">
              Paste a QA or SDET job description to extract key focus areas and
              generate a custom set of interview Q&amp;As.
            </p>
          </header>

          {/* Input Panel */}
          <section className="bg-surface border border-subtle rounded-md p-5 space-y-4">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary mb-1.5">
                Session Label (Optional)
              </label>
              <input
                type="text"
                value={roleLabel}
                onChange={(e) => setRoleLabel(e.target.value)}
                placeholder="e.g., Senior QA Engineer - Acme Corp"
                className="w-full rounded border border-subtle bg-page px-3 py-2 text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary mb-1.5">
                Job Description
              </label>
              <textarea
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                rows={7}
                placeholder="Paste the full job description responsibilities, required tools, and qualifications here..."
                className="w-full rounded border border-subtle bg-page p-3 text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary mb-2">
                  Number of Questions (3–20)
                </label>
                <div className="flex items-center gap-2">
                  {[5, 10, 15].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQuestionCount(preset)}
                      className={`px-3 py-1.5 rounded font-mono text-xs border transition-colors cursor-pointer ${
                        questionCount === preset
                          ? "bg-primary text-white border-primary"
                          : "bg-surface text-primary border-subtle hover:bg-page"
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
                    className="w-20 rounded border border-subtle bg-page px-2.5 py-1.5 font-mono text-xs text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleAnalyze}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileSearch className="w-4 h-4" strokeWidth={1.5} />
                )}
                <span>
                  {loading
                    ? "Analyzing JD & Generating..."
                    : "Analyze JD & Generate Q&As"}
                </span>
              </button>
            </div>

            {loading && (
              <p className="font-mono text-xs text-secondary">
                Generating {questionCount} tailored Q&amp;As. Larger counts
                (15–20) take a few extra seconds across batches.
              </p>
            )}

            {error && <p className="text-xs text-missed font-medium">{error}</p>}
          </section>

          {/* Results: Role Breakdown + Targeted Q&As */}
          {breakdown && (
            <div className="space-y-6">
              {/* Role Breakdown Card */}
              <section className="bg-surface border border-subtle rounded-md p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-subtle">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
                      Role Breakdown
                    </span>
                    <h2 className="text-lg font-semibold text-primary mt-0.5">
                      {breakdown.role_title}
                    </h2>
                  </div>
                  <span className="font-mono text-xs px-2.5 py-1 rounded border border-subtle bg-page text-primary">
                    {breakdown.seniority_level}
                  </span>
                </div>

                {breakdown.summary && (
                  <p className="text-sm text-primary leading-relaxed">
                    {breakdown.summary}
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {breakdown.core_skills.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                        Core Skills
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {breakdown.core_skills.map((skill) => (
                          <span
                            key={skill}
                            className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-page text-primary"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {breakdown.tools_and_stack.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                        Tools &amp; Stack
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {breakdown.tools_and_stack.map((tool) => (
                          <span
                            key={tool}
                            className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-page text-secondary"
                          >
                            {tool}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {breakdown.focus_areas.length > 0 && (
                  <div className="pt-2 border-t border-subtle space-y-2">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                      Prioritized Focus Areas
                    </div>
                    <ul className="space-y-1 text-xs text-primary leading-relaxed">
                      {breakdown.focus_areas.map((area, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono text-accent shrink-0">
                            •
                          </span>
                          <span>{area}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              {/* Targeted Q&As Section */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Targeted Questions &amp; Answers ({filteredQuestions.length})
                  </h2>
                  <button
                    type="button"
                    onClick={handleToggleExpandAll}
                    className="font-mono text-xs text-accent hover:text-accent-hover cursor-pointer"
                  >
                    {allFilteredExpanded ? "Collapse All" : "Expand All"}
                  </button>
                </div>

                {/* Category Filter Pills */}
                <div className="flex flex-wrap gap-2">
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

                {/* Q&A Accordion List */}
                <div className="bg-surface border border-subtle rounded-md divide-y divide-subtle">
                  {filteredQuestions.map(({ item, originalIndex }) => {
                    const isExpanded = expandedIndices.includes(originalIndex);
                    return (
                      <div key={originalIndex}>
                        <button
                          type="button"
                          onClick={() => handleToggleIndex(originalIndex)}
                          className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-page/40 transition-colors cursor-pointer"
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
                          <div className="px-5 pb-5 pt-3 border-t border-subtle bg-page/30 space-y-4">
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
                              <div className="p-4 rounded-md border border-subtle bg-[#F5F4F0] space-y-1.5">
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
                                  {renderFormattedText(
                                    item.concept_explanation
                                  )}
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
                                    <li
                                      key={i}
                                      className="flex items-start gap-2"
                                    >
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
              </section>
            </div>
          )}

          {/* Saved JD Prep History */}
          {history.length > 0 && (
            <section className="space-y-3 pt-2">
              <h2 className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                Saved JD Prep History
              </h2>
              <div className="bg-surface border border-subtle rounded-md divide-y divide-subtle">
                {history.map((item) => {
                  const isActive = activeId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`px-4 py-3 flex items-center justify-between gap-3 ${
                        isActive ? "bg-page/60" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadHistory(item)}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="text-sm font-medium text-primary truncate">
                          {item.label}
                        </div>
                        <div className="font-mono text-[11px] text-secondary mt-0.5">
                          {item.created_at.slice(0, 10)} · {item.question_count}{" "}
                          questions
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHistory(item.id)}
                        aria-label="Delete saved JD analysis"
                        className="p-1.5 rounded text-secondary hover:text-missed hover:bg-page transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
