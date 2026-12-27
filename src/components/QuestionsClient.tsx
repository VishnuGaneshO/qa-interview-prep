"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  FileText,
  RefreshCw,
  Search,
} from "lucide-react";
import {
  getAllConcepts,
  loadStudyAnswers,
  loadStudyBookmarks,
  saveStudyAnswer,
  toggleStudyBookmark,
} from "@/lib/storage";
import {
  TOPICS,
  TOPIC_LABELS,
  type Concept,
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

const TOPIC_NAV_LABELS: Record<TopicId, string> = {
  selenium_java: "Selenium Java",
  playwright_js: "Playwright JS",
  postman_api: "Postman API",
  rest_assured: "Rest Assured",
  jmeter: "JMeter",
  sql_basics: "SQL",
  manual_testing: "Manual QA",
};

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

export function QuestionsClient({ staticConcepts }: QuestionsClientProps) {
  const [concepts, setConcepts] = useState<Concept[]>(staticConcepts);
  const [cachedAnswers, setCachedAnswers] = useState<
    Record<string, StudyAnswer>
  >({});
  const [bookmarks, setBookmarks] = useState<string[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState<TopicId | "all">("all");
  const [coreOnly, setCoreOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);

  const [selectedId, setSelectedId] = useState<string>(
    staticConcepts[0]?.concept_id ?? ""
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const merged = getAllConcepts(staticConcepts);
      const answers = loadStudyAnswers();
      setConcepts(merged);
      setCachedAnswers(answers);
      setBookmarks(loadStudyBookmarks());
      if (merged[0] && !answers[merged[0].concept_id]) {
        void fetchAnswer(merged[0]);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staticConcepts]);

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

  const activeConcept = useMemo(() => {
    return (
      filtered.find((c) => c.concept_id === selectedId) ?? filtered[0] ?? null
    );
  }, [filtered, selectedId]);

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

  const handleSelectConcept = (concept: Concept) => {
    setSelectedId(concept.concept_id);
    setMobileDetailOpen(true);
    if (!cachedAnswers[concept.concept_id]) {
      void fetchAnswer(concept);
    }
  };

  const handleToggleBookmark = (conceptId: string) => {
    const next = toggleStudyBookmark(conceptId);
    setBookmarks(next);
  };

  const activeAnswer = activeConcept
    ? cachedAnswers[activeConcept.concept_id]
    : undefined;
  const activeLoading = activeConcept
    ? loadingId === activeConcept.concept_id
    : false;
  const activeError = activeConcept
    ? errorById[activeConcept.concept_id]
    : undefined;
  const activeBookmarked = activeConcept
    ? bookmarks.includes(activeConcept.concept_id)
    : false;

  const showPdfSource =
    activeConcept &&
    (activeConcept.source.type === "user_pdf" ||
      activeConcept.source.page_number !== null);

  return (
    <div className="min-h-[calc(100vh-4rem)] grid grid-cols-1 lg:grid-cols-[18%_29%_53%] lg:divide-x divide-subtle">
      {/* Left Pane: Search, Topics & Toggles */}
      <aside
        className={`bg-page p-4 space-y-5 border-b lg:border-b-0 border-subtle ${
          mobileDetailOpen ? "hidden lg:block" : "block"
        }`}
      >
        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions..."
            className="w-full rounded border border-subtle bg-surface pl-9 pr-3 py-2 text-base sm:text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
          />
        </div>

        {/* Topics List */}
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-secondary px-1">
            Topics
          </div>
          <div className="flex flex-wrap lg:flex-col gap-1">
            <button
              type="button"
              onClick={() => setTopicFilter("all")}
              className={`text-left px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                topicFilter === "all"
                  ? "bg-accent-tint text-accent lg:border-l-2 lg:border-accent"
                  : "text-secondary hover:text-primary hover:bg-surface"
              }`}
            >
              All Topics
            </button>
            {TOPICS.map((t) => {
              const active = topicFilter === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTopicFilter(t.id)}
                  className={`text-left px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-accent-tint text-accent lg:border-l-2 lg:border-accent"
                      : "text-secondary hover:text-primary hover:bg-surface"
                  }`}
                >
                  {TOPIC_NAV_LABELS[t.id]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quiet Toggles */}
        <div className="pt-3 border-t border-subtle flex lg:flex-col gap-2">
          <button
            type="button"
            onClick={() => setCoreOnly((prev) => !prev)}
            className={`px-3 py-1.5 rounded border text-xs font-medium text-left transition-colors cursor-pointer ${
              coreOnly
                ? "border-accent text-accent bg-accent-tint"
                : "border-subtle bg-surface text-secondary hover:text-primary"
            }`}
          >
            Core Questions
          </button>
          <button
            type="button"
            onClick={() => setSavedOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium text-left transition-colors cursor-pointer ${
              savedOnly
                ? "border-accent text-accent bg-accent-tint"
                : "border-subtle bg-surface text-secondary hover:text-primary"
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Saved</span>
          </button>
        </div>
      </aside>

      {/* Middle Pane: Scrollable Question List */}
      <section
        className={`bg-surface lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto divide-y divide-subtle ${
          mobileDetailOpen ? "hidden lg:block" : "block"
        }`}
      >
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-secondary">
            No matching questions found.
          </div>
        ) : (
          filtered.map((concept) => {
            const isActive = activeConcept?.concept_id === concept.concept_id;
            const isBookmarked = bookmarks.includes(concept.concept_id);

            return (
              <div
                key={concept.concept_id}
                className={`px-4 py-3.5 flex items-start justify-between gap-2 transition-colors border-l-2 ${
                  isActive
                    ? "bg-page border-accent"
                    : "border-transparent hover:bg-page/50"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectConcept(concept)}
                  className="flex-1 min-w-0 text-left cursor-pointer space-y-1"
                >
                  <div className="text-sm font-medium text-primary leading-snug">
                    {concept.title}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] text-secondary">
                      {TOPIC_NAV_LABELS[concept.topic]}
                    </span>
                    <span className="text-subtle">·</span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-subtle bg-page text-secondary">
                      {DIFFICULTY_LABEL[concept.difficulty]}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleBookmark(concept.concept_id)}
                  aria-label={
                    isBookmarked ? "Remove bookmark" : "Bookmark question"
                  }
                  className={`p-1 rounded transition-colors cursor-pointer shrink-0 ${
                    isBookmarked
                      ? "text-accent"
                      : "text-secondary hover:text-primary"
                  }`}
                >
                  <Bookmark
                    className="w-3.5 h-3.5"
                    strokeWidth={1.5}
                    fill={isBookmarked ? "currentColor" : "none"}
                  />
                </button>
              </div>
            );
          })
        )}
      </section>

      {/* Right Pane: Reading View */}
      <section
        className={`bg-surface p-5 sm:p-6 lg:p-8 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto ${
          mobileDetailOpen ? "block" : "hidden lg:block"
        }`}
      >
        {activeConcept ? (
          <div className="space-y-6">
            {/* Mobile Back Button */}
            <button
              type="button"
              onClick={() => setMobileDetailOpen(false)}
              className="lg:hidden inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Questions</span>
            </button>

            {/* Header */}
            <div className="pb-4 border-b border-subtle flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                  {TOPIC_LABELS[activeConcept.topic]} · {activeConcept.subtopic}
                </div>
                <h1 className="text-lg sm:text-xl font-semibold text-primary">
                  {activeConcept.title}
                </h1>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={activeLoading}
                  onClick={() => void fetchAnswer(activeConcept)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-secondary hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      activeLoading ? "animate-spin" : ""
                    }`}
                  />
                  <span>{activeLoading ? "Refreshing..." : "Regenerate"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleBookmark(activeConcept.concept_id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors cursor-pointer ${
                    activeBookmarked
                      ? "border-accent text-accent bg-accent-tint"
                      : "border-subtle bg-surface text-secondary hover:text-primary"
                  }`}
                >
                  <Bookmark
                    className="w-3.5 h-3.5"
                    strokeWidth={1.5}
                    fill={activeBookmarked ? "currentColor" : "none"}
                  />
                  <span>{activeBookmarked ? "Saved" : "Bookmark"}</span>
                </button>
              </div>
            </div>

            {/* Loading Skeleton */}
            {activeLoading && !activeAnswer && (
              <div className="space-y-4 py-2">
                <div className="h-5 w-3/4 bg-control rounded animate-pulse" />
                <div className="h-28 w-full bg-page rounded animate-pulse" />
                <div className="h-24 w-5/6 bg-page rounded animate-pulse" />
              </div>
            )}

            {/* Error State */}
            {activeError && (
              <div className="p-3.5 rounded border border-missed/40 bg-page flex items-center justify-between gap-3 text-xs text-missed">
                <span>{activeError}</span>
                <button
                  type="button"
                  onClick={() => void fetchAnswer(activeConcept)}
                  className="font-mono text-primary underline cursor-pointer shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Cached / Loaded Answer */}
            {activeAnswer && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                    Interview Question
                  </div>
                  <p className="text-base font-medium text-primary leading-relaxed">
                    {activeAnswer.interview_question}
                  </p>
                </div>

                <div className="p-4 rounded-md border border-subtle bg-page space-y-2">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                    Model Answer
                  </div>
                  <div className="space-y-2">
                    {renderFormattedText(activeAnswer.direct_answer)}
                  </div>
                </div>

                {activeAnswer.concept_explanation && (
                  <div className="space-y-2">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                      Concept Breakdown
                    </div>
                    <div className="space-y-2">
                      {renderFormattedText(activeAnswer.concept_explanation)}
                    </div>
                  </div>
                )}

                {activeAnswer.key_points.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                      Key Takeaways
                    </div>
                    <ul className="space-y-1.5 text-sm text-primary leading-relaxed">
                      {activeAnswer.key_points.map((pt, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono text-accent shrink-0">
                            •
                          </span>
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Genuine PDF source citation only (no .md filenames) */}
                {showPdfSource && (
                  <div className="flex items-center gap-2 font-mono text-xs text-secondary bg-page px-3 py-2 rounded border border-subtle">
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {activeConcept.source.file_name}
                      {activeConcept.source.page_number !== null
                        ? ` — Page ${activeConcept.source.page_number}`
                        : ""}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="py-12 text-center text-sm text-secondary">
            Select a question from the list to view its model answer and
            breakdown.
          </div>
        )}
      </section>
    </div>
  );
}
