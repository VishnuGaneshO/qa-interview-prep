"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  FileText,
  RefreshCw,
  Search,
} from "lucide-react";
import { AppSidebar } from "@/components/AppSidebar";
import {
  computeTopicReadiness,
  getAllConcepts,
  loadProgress,
  loadStudyAnswers,
  loadStudyBookmarks,
  saveStudyAnswer,
  toggleStudyBookmark,
} from "@/lib/storage";
import {
  TOPICS,
  TOPIC_LABELS,
  type Concept,
  type ProgressMap,
  type StudyAnswer,
  type TopicId,
} from "@/types/schema";

interface QuestionsClientProps {
  staticConcepts: Concept[];
}

const DIFFICULTY_LABEL: Record<Concept["difficulty"], string> = {
  easy: "Core",
  medium: "Intermediate",
  hard: "Advanced",
};

function renderFormattedBreakdown(text: string) {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("```") && part.endsWith("```")) {
      const inner = part
        .replace(/^```[a-zA-Z0-9_-]*\s*\n?/, "")
        .replace(/\n?```$/, "");
      return (
        <pre
          key={idx}
          className="my-2.5 p-3 rounded border border-subtle bg-page font-mono text-xs text-primary overflow-x-auto leading-relaxed"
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

export function QuestionsClient({ staticConcepts }: QuestionsClientProps) {
  const [concepts, setConcepts] = useState<Concept[]>(staticConcepts);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [cachedAnswers, setCachedAnswers] = useState<
    Record<string, StudyAnswer>
  >({});
  const [bookmarks, setBookmarks] = useState<string[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState<TopicId | "all">("all");
  const [coreOnly, setCoreOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(20);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setConcepts(getAllConcepts(staticConcepts));
      setProgress(loadProgress());
      setCachedAnswers(loadStudyAnswers());
      setBookmarks(loadStudyBookmarks());
    });
    return () => {
      cancelled = true;
    };
  }, [staticConcepts]);

  const readiness = useMemo(
    () => computeTopicReadiness(concepts, progress),
    [concepts, progress]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return concepts.filter((c) => {
      if (topicFilter !== "all" && c.topic !== topicFilter) return false;
      if (coreOnly && !c.is_core) return false;
      if (savedOnly && !bookmarks.includes(c.concept_id)) return false;
      if (q) {
        const hay = `${c.title} ${c.subtopic} ${TOPIC_LABELS[c.topic]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookmarks, concepts, coreOnly, savedOnly, searchQuery, topicFilter]);

  const visibleItems = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const fetchAnswer = async (concept: Concept) => {
    setLoadingId(concept.concept_id);
    setErrorById((prev) => {
      const copy = { ...prev };
      delete copy[concept.concept_id];
      return copy;
    });

    try {
      const res = await fetch("/api/questions/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          concept: {
            concept_id: concept.concept_id,
            topic: concept.topic,
            subtopic: concept.subtopic,
            title: concept.title,
            difficulty: concept.difficulty,
            key_points: concept.key_points,
            source: concept.source,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate study answer.");
      }

      const answer = data as StudyAnswer;
      const updated = saveStudyAnswer(concept.concept_id, answer);
      setCachedAnswers(updated);
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [concept.concept_id]:
          err instanceof Error ? err.message : "Failed to load answer.",
      }));
    } finally {
      setLoadingId(null);
    }
  };

  const handleToggleExpand = (concept: Concept) => {
    if (expandedId === concept.concept_id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(concept.concept_id);
    if (!cachedAnswers[concept.concept_id]) {
      void fetchAnswer(concept);
    }
  };

  const handleToggleBookmark = (conceptId: string) => {
    const next = toggleStudyBookmark(conceptId);
    setBookmarks(next);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-page">
      <AppSidebar readiness={readiness} />

      <main className="flex-1 px-5 py-7 md:px-10 md:py-9">
        <div className="max-w-[860px] mx-auto space-y-6">
          {/* Header */}
          <header className="pb-4 border-b border-subtle">
            <h1 className="text-xl font-semibold tracking-tight text-primary">
              Questions &amp; Answers Bank
            </h1>
            <p className="text-sm text-secondary mt-1">
              Browse QA and automation interview concepts, expand for model
              answers, and bookmark items for quick review.
            </p>
          </header>

          {/* Search & Filters */}
          <section className="bg-surface border border-subtle rounded-md p-4 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleCount(20);
                  }}
                  placeholder="Search by keyword or subtopic..."
                  className="w-full rounded border border-subtle bg-page pl-9 pr-3 py-2 text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCoreOnly((prev) => !prev);
                    setVisibleCount(20);
                  }}
                  className={`px-3 py-2 rounded text-xs font-medium border transition-colors cursor-pointer ${
                    coreOnly
                      ? "border-accent text-accent bg-accent/5"
                      : "border-subtle bg-surface text-primary hover:bg-page"
                  }`}
                >
                  Core Questions
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSavedOnly((prev) => !prev);
                    setVisibleCount(20);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-medium border transition-colors cursor-pointer ${
                    savedOnly
                      ? "border-accent text-accent bg-accent/5"
                      : "border-subtle bg-surface text-primary hover:bg-page"
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Saved</span>
                </button>
              </div>
            </div>

            {/* Topic Filter Pills */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setTopicFilter("all");
                  setVisibleCount(20);
                }}
                className={`px-3 py-1 rounded text-xs font-medium border transition-colors cursor-pointer ${
                  topicFilter === "all"
                    ? "bg-primary text-white border-primary"
                    : "bg-surface text-primary border-subtle hover:bg-page"
                }`}
              >
                All
              </button>
              {TOPICS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTopicFilter(t.id);
                    setVisibleCount(20);
                  }}
                  className={`px-3 py-1 rounded text-xs font-medium border transition-colors cursor-pointer ${
                    topicFilter === t.id
                      ? "bg-primary text-white border-primary"
                      : "bg-surface text-primary border-subtle hover:bg-page"
                  }`}
                >
                  {t.shortLabel}
                </button>
              ))}
            </div>
          </section>

          {/* Question List */}
          <section className="space-y-3">
            {visibleItems.length === 0 ? (
              <div className="bg-surface border border-subtle rounded-md p-8 text-center text-sm text-secondary">
                No matching questions found. Try clearing your filters or search
                query.
              </div>
            ) : (
              <div className="bg-surface border border-subtle rounded-md divide-y divide-subtle">
                {visibleItems.map((concept) => {
                  const isExpanded = expandedId === concept.concept_id;
                  const isBookmarked = bookmarks.includes(concept.concept_id);
                  const cached = cachedAnswers[concept.concept_id];
                  const isLoading = loadingId === concept.concept_id;
                  const errMsg = errorById[concept.concept_id];

                  return (
                    <div key={concept.concept_id}>
                      {/* Row Header */}
                      <div className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-page/40 transition-colors">
                        <button
                          type="button"
                          onClick={() => handleToggleExpand(concept)}
                          className="flex-1 min-w-0 text-left flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-primary">
                              {concept.title}
                            </div>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              <span className="font-mono text-[11px] text-secondary">
                                {TOPIC_LABELS[concept.topic]}
                              </span>
                              <span className="text-subtle">·</span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-subtle bg-page text-secondary">
                                {DIFFICULTY_LABEL[concept.difficulty]}
                              </span>
                            </div>
                          </div>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-secondary shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-secondary shrink-0" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(concept.concept_id)}
                          aria-label={
                            isBookmarked ? "Remove bookmark" : "Bookmark question"
                          }
                          className={`p-1.5 rounded border transition-colors cursor-pointer shrink-0 ${
                            isBookmarked
                              ? "border-accent/40 text-accent bg-accent/5"
                              : "border-transparent text-secondary hover:text-primary hover:bg-page"
                          }`}
                        >
                          <Bookmark
                            className="w-4 h-4"
                            strokeWidth={1.5}
                            fill={isBookmarked ? "currentColor" : "none"}
                          />
                        </button>
                      </div>

                      {/* Expanded Answer Panel */}
                      {isExpanded && (
                        <div className="px-5 pb-5 pt-3 border-t border-subtle bg-page/30 space-y-4">
                          {isLoading && !cached && (
                            <div className="space-y-3 py-2">
                              <div className="h-4 w-2/3 bg-subtle/60 rounded animate-pulse" />
                              <div className="h-20 w-full bg-subtle/40 rounded animate-pulse" />
                              <div className="h-16 w-5/6 bg-subtle/40 rounded animate-pulse" />
                            </div>
                          )}

                          {errMsg && (
                            <div className="p-3 rounded border border-missed/40 bg-surface flex items-center justify-between gap-3 text-xs text-missed">
                              <span>{errMsg}</span>
                              <button
                                type="button"
                                onClick={() => void fetchAnswer(concept)}
                                className="font-mono text-primary underline cursor-pointer shrink-0"
                              >
                                Retry
                              </button>
                            </div>
                          )}

                          {cached && (
                            <div className="space-y-4">
                              {/* Interview Question */}
                              <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
                                    Interview Question
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => void fetchAnswer(concept)}
                                    className="inline-flex items-center gap-1 font-mono text-[11px] text-secondary hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <RefreshCw
                                      className={`w-3 h-3 ${
                                        isLoading ? "animate-spin" : ""
                                      }`}
                                    />
                                    <span>
                                      {isLoading ? "Refreshing..." : "Regenerate"}
                                    </span>
                                  </button>
                                </div>
                                <p className="text-sm font-medium text-primary leading-relaxed">
                                  {cached.interview_question}
                                </p>
                              </div>

                              {/* Model Answer */}
                              <div className="p-4 rounded-md border border-subtle bg-[#F5F4F0] space-y-1.5">
                                <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                                  Model Answer
                                </div>
                                <p className="text-sm text-primary leading-relaxed whitespace-pre-line">
                                  {cached.direct_answer}
                                </p>
                              </div>

                              {/* Concept Breakdown */}
                              {cached.concept_explanation && (
                                <div className="space-y-1.5">
                                  <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                                    Concept Breakdown
                                  </div>
                                  <div className="space-y-2">
                                    {renderFormattedBreakdown(
                                      cached.concept_explanation
                                    )}
                                  </div>
                                </div>
                              )}

                              {/* Key Points */}
                              {cached.key_points.length > 0 && (
                                <div className="space-y-1.5">
                                  <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                                    Key Points
                                  </div>
                                  <ul className="space-y-1 text-xs text-primary leading-relaxed">
                                    {cached.key_points.map((pt, i) => (
                                      <li
                                        key={i}
                                        className="flex items-start gap-2"
                                      >
                                        <span className="font-mono text-accent shrink-0">
                                          •
                                        </span>
                                        <span>{pt}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {/* Subtle PDF Citation */}
                              {concept.source.page_number !== null && (
                                <div className="flex items-center gap-2 font-mono text-[11px] text-secondary pt-1">
                                  <FileText className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {concept.source.file_name} — Page{" "}
                                    {concept.source.page_number}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Load More */}
            {visibleCount < filtered.length && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 20)}
                  className="px-4 py-2 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-primary transition-colors cursor-pointer"
                >
                  Load More
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
