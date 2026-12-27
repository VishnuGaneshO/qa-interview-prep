"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Send, X } from "lucide-react";
import type { BugChallenge, BugTopicId } from "@/types/schema";

interface SpotBugTabProps {
  initialChallenges: BugChallenge[];
  generateNonce: number;
  onGeneratingChange: (loading: boolean) => void;
}

const TOPIC_FILTERS: Array<{ id: BugTopicId | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "selenium_java", label: "Selenium Java" },
  { id: "playwright_js", label: "Playwright JS" },
  { id: "rest_assured", label: "Rest Assured" },
  { id: "jmeter", label: "JMeter" },
];

const DIFFICULTY_LABEL: Record<BugChallenge["difficulty"], string> = {
  easy: "Core",
  medium: "Intermediate",
  hard: "Advanced",
};

interface BugGradeResult {
  passed: boolean;
  verdict: "Solid" | "Partially Correct" | "Needs Work";
  what_you_caught: string[];
  what_you_missed: string[];
  feedback: string;
}

export function SpotBugTab({
  initialChallenges,
  generateNonce,
  onGeneratingChange,
}: SpotBugTabProps) {
  const lastNonceRef = useRef(0);
  const [challenges, setChallenges] =
    useState<BugChallenge[]>(initialChallenges);
  const [topicFilter, setTopicFilter] = useState<BugTopicId | "all">("all");
  const [selectedId, setSelectedId] = useState<string>(
    initialChallenges[0]?.id ?? ""
  );
  const [selectedLines, setSelectedLines] = useState<number[]>([]);
  const [explanation, setExplanation] = useState("");
  const [grading, setGrading] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [revealFixOpen, setRevealFixOpen] = useState(false);
  const [gradeResult, setGradeResult] = useState<BugGradeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (topicFilter === "all") return challenges;
    return challenges.filter((c) => c.topic === topicFilter);
  }, [challenges, topicFilter]);

  const activeChallenge = useMemo(() => {
    return (
      filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? null
    );
  }, [filtered, selectedId]);

  const codeLines = useMemo(() => {
    return activeChallenge ? activeChallenge.code.split("\n") : [];
  }, [activeChallenge]);

  const handleSelectChallenge = (id: string) => {
    setSelectedId(id);
    setSelectedLines([]);
    setExplanation("");
    setGradeResult(null);
    setHintOpen(false);
    setRevealFixOpen(false);
    setError(null);
  };

  const handleTopicChange = (topic: BugTopicId | "all") => {
    setTopicFilter(topic);
    const nextList =
      topic === "all"
        ? challenges
        : challenges.filter((c) => c.topic === topic);
    if (nextList[0]) {
      handleSelectChallenge(nextList[0].id);
    }
  };

  useEffect(() => {
    if (generateNonce === 0 || generateNonce === lastNonceRef.current) return;
    lastNonceRef.current = generateNonce;

    let cancelled = false;
    async function runGen() {
      const targetTopic: BugTopicId =
        topicFilter === "all" ? "playwright_js" : topicFilter;
      onGeneratingChange(true);
      setError(null);
      try {
        const res = await fetch("/api/evaluate-sandbox", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "generate_bug",
            topic: targetTopic,
            existingTitles: challenges.map((c) => c.title),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to generate challenge.");
        }
        if (cancelled) return;
        const created = data.challenge as BugChallenge;
        setChallenges((prev) => [created, ...prev]);
        setTopicFilter(created.topic);
        handleSelectChallenge(created.id);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Generation failed.");
        }
      } finally {
        if (!cancelled) {
          onGeneratingChange(false);
        }
      }
    }

    void runGen();
    return () => {
      cancelled = true;
    };
  }, [challenges, generateNonce, onGeneratingChange, topicFilter]);

  const toggleLine = (lineNumber: number) => {
    setSelectedLines((prev) =>
      prev.includes(lineNumber)
        ? prev.filter((l) => l !== lineNumber)
        : [...prev, lineNumber].sort((a, b) => a - b)
    );
  };

  const handleCheckAnswer = async () => {
    if (!activeChallenge || !explanation.trim()) return;
    setGrading(true);
    setError(null);

    try {
      const res = await fetch("/api/evaluate-sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "grade_bug",
          challenge: activeChallenge,
          selectedLines,
          userExplanation: explanation,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to evaluate fix.");
      }
      setGradeResult(data as BugGradeResult);
      setRevealFixOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed.");
    } finally {
      setGrading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* Mobile / Tablet Compact Controls */}
      <div className="lg:hidden border-b border-subtle bg-page p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {TOPIC_FILTERS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleTopicChange(t.id)}
              className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer ${
                topicFilter === t.id
                  ? "bg-primary text-white border-primary"
                  : "bg-surface text-primary border-subtle"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {activeChallenge && (
          <select
            aria-label="Select bug challenge"
            value={activeChallenge.id}
            onChange={(e) => handleSelectChallenge(e.target.value)}
            className="w-full rounded border border-subtle bg-surface px-3 py-2 text-base text-primary focus:outline-none focus:border-accent"
          >
            {filtered.map((c, idx) => (
              <option key={c.id} value={c.id}>
                {idx + 1}. {c.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* 3-Pane IDE Layout */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[20%_35%_45%] lg:divide-x divide-subtle">
        {/* Left Pane: Topic Filters + Challenges List */}
        <aside className="hidden lg:flex flex-col bg-page p-4 space-y-4 lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto">
          <div className="flex flex-wrap gap-1.5">
            {TOPIC_FILTERS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTopicChange(t.id)}
                className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                  topicFilter === t.id
                    ? "bg-primary text-white border-primary"
                    : "bg-surface text-primary border-subtle hover:bg-page"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-secondary px-1">
              Challenges
            </div>
            <div className="space-y-1">
              {filtered.map((c) => {
                const isActive = activeChallenge?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectChallenge(c.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-r border-l-2 transition-colors cursor-pointer ${
                      isActive
                        ? "bg-accent-tint border-accent"
                        : "border-transparent hover:bg-surface"
                    }`}
                  >
                    <div
                      className={`text-xs font-medium leading-snug ${
                        isActive ? "text-accent" : "text-primary"
                      }`}
                    >
                      {c.title}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 font-mono text-[10px]">
                      <span className="px-1.5 py-0.5 rounded border border-subtle bg-surface text-secondary uppercase">
                        {c.language}
                      </span>
                      <span className="px-1.5 py-0.5 rounded border border-subtle bg-surface text-secondary">
                        {DIFFICULTY_LABEL[c.difficulty]}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Middle Pane: Brief + Code Snippet */}
        <section className="bg-surface p-5 sm:p-6 space-y-5 lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto border-b lg:border-b-0 border-subtle">
          {activeChallenge && (
            <>
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-subtle">
                <h2 className="text-base font-semibold text-primary">
                  {activeChallenge.title}
                </h2>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-page text-secondary shrink-0">
                  {DIFFICULTY_LABEL[activeChallenge.difficulty]}
                </span>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                    Scenario
                  </div>
                  <p className="text-sm text-primary leading-relaxed">
                    {activeChallenge.scenario}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Your Task
                  </div>
                  <ul className="space-y-1 text-sm text-primary leading-relaxed">
                    {activeChallenge.tasks.map((task, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-accent">•</span>
                        <span>{task}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Expected Result
                  </div>
                  <p className="text-sm text-primary leading-relaxed">
                    {activeChallenge.expected_result}
                  </p>
                </div>
              </div>

              {/* Line-Numbered Code Block */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-secondary">
                  <span>Click line numbers to flag the bug</span>
                  <span>
                    Selected:{" "}
                    {selectedLines.length > 0
                      ? selectedLines.join(", ")
                      : "None"}
                  </span>
                </div>

                <div className="rounded-md border border-subtle bg-page overflow-x-auto font-mono text-xs leading-6">
                  {codeLines.map((line, index) => {
                    const lineNum = index + 1;
                    const isSelected = selectedLines.includes(lineNum);
                    const isActualBug =
                      (gradeResult !== null || revealFixOpen) &&
                      activeChallenge.bug_lines.includes(lineNum);

                    return (
                      <button
                        key={lineNum}
                        type="button"
                        onClick={() => toggleLine(lineNum)}
                        className={`w-full text-left flex items-stretch border-b last:border-b-0 border-subtle/70 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-accent-tint"
                            : isActualBug
                            ? "bg-missed/5"
                            : "hover:bg-surface/60"
                        }`}
                      >
                        <span
                          className={`w-10 shrink-0 px-2.5 py-1.5 text-right select-none border-r border-subtle ${
                            isSelected
                              ? "text-accent font-semibold"
                              : isActualBug
                              ? "text-missed font-semibold"
                              : "text-secondary"
                          }`}
                        >
                          {lineNum}
                        </span>
                        <span className="px-3.5 py-1.5 whitespace-pre text-primary">
                          {line || " "}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </section>

        {/* Right Pane: Answer Editor (top) + AI Feedback / Fix (bottom) */}
        <section className="bg-surface flex flex-col divide-y divide-subtle lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto">
          <div className="p-5 sm:p-6 space-y-4">
            <div className="space-y-2">
              <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                Explain the bug and how to fix it
              </label>
              <textarea
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                rows={6}
                placeholder="Describe why this code fails and how you would fix it..."
                className="w-full rounded border border-subtle bg-page p-3.5 text-base sm:text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent leading-relaxed"
              />
            </div>

            {error && <p className="text-xs text-missed font-medium">{error}</p>}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setHintOpen((prev) => !prev)}
                  className="font-mono text-xs text-secondary hover:text-primary cursor-pointer"
                >
                  {hintOpen ? "Hide Hint" : "Show Hint"}
                </button>
                <button
                  type="button"
                  onClick={() => setRevealFixOpen((prev) => !prev)}
                  className="font-mono text-xs text-accent hover:text-accent-hover cursor-pointer"
                >
                  {revealFixOpen ? "Hide Fix" : "Reveal Fix"}
                </button>
              </div>

              <button
                type="button"
                disabled={grading || !explanation.trim()}
                onClick={handleCheckAnswer}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {grading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{grading ? "Checking..." : "Check My Answer"}</span>
              </button>
            </div>

            {hintOpen && activeChallenge && (
              <div className="p-3 rounded border border-subtle bg-page text-xs text-primary leading-relaxed">
                <span className="font-mono text-[11px] uppercase tracking-wider text-secondary mr-2">
                  Hint:
                </span>
                {activeChallenge.hint}
              </div>
            )}
          </div>

          {/* Feedback & Corrected Snippet */}
          <div className="p-5 sm:p-6 space-y-4 flex-1">
            {!gradeResult && !revealFixOpen && (
              <p className="text-xs text-secondary">
                Submit your explanation to get structured feedback and view the
                corrected code.
              </p>
            )}

            {gradeResult && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Feedback
                  </span>
                  <span
                    className={`font-mono text-xs px-2.5 py-0.5 rounded border ${
                      gradeResult.verdict === "Solid"
                        ? "border-solid/30 text-solid bg-solid/5"
                        : gradeResult.verdict === "Partially Correct"
                        ? "border-shaky/30 text-shaky bg-shaky/5"
                        : "border-missed/30 text-missed bg-missed/5"
                    }`}
                  >
                    {gradeResult.verdict}
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="p-3.5 rounded border border-subtle bg-page space-y-1.5">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-solid">
                      What You Caught
                    </div>
                    {gradeResult.what_you_caught.length > 0 ? (
                      <ul className="space-y-1 text-xs text-primary leading-relaxed">
                        {gradeResult.what_you_caught.map((item, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-solid shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-secondary">
                        Root cause not yet identified.
                      </p>
                    )}
                  </div>

                  <div className="p-3.5 rounded border border-subtle bg-page space-y-1.5">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-missed">
                      What You Missed
                    </div>
                    {gradeResult.what_you_missed.length > 0 ? (
                      <ul className="space-y-1 text-xs text-primary leading-relaxed">
                        {gradeResult.what_you_missed.map((item, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <X className="w-3.5 h-3.5 text-missed shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-secondary">Nothing missed.</p>
                    )}
                  </div>
                </div>

                {gradeResult.feedback && (
                  <p className="text-xs text-primary leading-relaxed">
                    {gradeResult.feedback}
                  </p>
                )}
              </div>
            )}

            {revealFixOpen && activeChallenge && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                    Root Cause &amp; Fix (Lines{" "}
                    {activeChallenge.bug_lines.join(", ")})
                  </div>
                  <p className="text-xs text-primary leading-relaxed">
                    {activeChallenge.explanation}
                  </p>
                </div>

                <div className="rounded border border-subtle bg-page overflow-hidden">
                  <div className="px-3.5 py-1.5 border-b border-subtle font-mono text-[11px] text-solid">
                    Corrected Code
                  </div>
                  <pre className="p-4 font-mono text-xs text-primary overflow-x-auto leading-6">
                    {activeChallenge.fixed_code}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
