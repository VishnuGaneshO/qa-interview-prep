"use client";

import { useMemo, useState } from "react";
import { Check, Loader2, Plus, Send, X } from "lucide-react";
import type { BugChallenge, BugTopicId } from "@/types/schema";

interface SpotBugTabProps {
  initialChallenges: BugChallenge[];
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

export function SpotBugTab({ initialChallenges }: SpotBugTabProps) {
  const [challenges, setChallenges] =
    useState<BugChallenge[]>(initialChallenges);
  const [topicFilter, setTopicFilter] = useState<BugTopicId | "all">("all");
  const [selectedId, setSelectedId] = useState<string>(
    initialChallenges[0]?.id ?? ""
  );
  const [selectedLines, setSelectedLines] = useState<number[]>([]);
  const [explanation, setExplanation] = useState("");
  const [grading, setGrading] = useState(false);
  const [generating, setGenerating] = useState(false);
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

  const handleGenerateChallenge = async () => {
    const targetTopic: BugTopicId =
      topicFilter === "all" ? "playwright_js" : topicFilter;
    setGenerating(true);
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
      const created = data.challenge as BugChallenge;
      setChallenges((prev) => [created, ...prev]);
      setTopicFilter(created.topic);
      handleSelectChallenge(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter & Generate */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {TOPIC_FILTERS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleTopicChange(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                topicFilter === t.id
                  ? "bg-primary text-white border-primary"
                  : "bg-surface text-primary border-subtle hover:bg-page"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGenerateChallenge}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-accent hover:text-accent-hover transition-colors cursor-pointer disabled:opacity-50"
        >
          {generating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Plus className="w-3.5 h-3.5" />
          )}
          <span>
            {generating ? "Generating..." : "Generate New Challenge"}
          </span>
        </button>
      </div>

      {/* Compact Challenge Picker */}
      {activeChallenge && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface border border-subtle rounded-md p-3.5">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <label
              htmlFor="bug-challenge-select"
              className="font-mono text-[11px] uppercase tracking-wider text-secondary shrink-0"
            >
              Challenge
            </label>
            <select
              id="bug-challenge-select"
              value={activeChallenge.id}
              onChange={(e) => handleSelectChallenge(e.target.value)}
              className="flex-1 min-w-0 rounded border border-subtle bg-page px-3 py-1.5 text-sm font-medium text-primary focus:outline-none focus:border-accent"
            >
              {filtered.map((c, idx) => (
                <option key={c.id} value={c.id}>
                  {idx + 1}. {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-page text-secondary uppercase">
              {activeChallenge.language}
            </span>
            <span className="font-mono text-[11px] px-2.5 py-0.5 rounded border border-subtle bg-page text-secondary">
              {DIFFICULTY_LABEL[activeChallenge.difficulty]}
            </span>
          </div>
        </div>
      )}

      {activeChallenge && (
        <>
          {/* Standardized 3-Block Challenge Brief */}
          <section className="bg-surface border border-subtle rounded-md p-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                  Scenario
                </div>
                <p className="text-xs text-primary leading-relaxed">
                  {activeChallenge.scenario}
                </p>
              </div>

              <div className="space-y-1">
                <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Your Task
                </div>
                <ul className="space-y-1 text-xs text-primary leading-relaxed">
                  {activeChallenge.tasks.map((task, i) => (
                    <li key={i} className="flex items-start gap-1.5">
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
                <p className="text-xs text-primary leading-relaxed">
                  {activeChallenge.expected_result}
                </p>
              </div>
            </div>
          </section>

          {/* Code Viewer & Explanation */}
          <section className="bg-surface border border-subtle rounded-md p-5 space-y-4">
            <div className="rounded-md border border-subtle bg-[#F5F4F0] overflow-x-auto font-mono text-xs leading-6">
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
                        ? "bg-accent/10"
                        : isActualBug
                        ? "bg-missed/5"
                        : "hover:bg-surface/60"
                    }`}
                  >
                    <span
                      className={`w-11 shrink-0 px-3 py-1.5 text-right select-none border-r border-subtle ${
                        isSelected
                          ? "text-accent font-semibold"
                          : isActualBug
                          ? "text-missed font-semibold"
                          : "text-secondary"
                      }`}
                    >
                      {lineNum}
                    </span>
                    <span className="px-4 py-1.5 whitespace-pre text-primary">
                      {line || " "}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between font-mono text-[11px] text-secondary">
              <span>
                Selected lines:{" "}
                {selectedLines.length > 0 ? selectedLines.join(", ") : "None"}
              </span>
              {selectedLines.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedLines([])}
                  className="text-secondary hover:text-primary cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>

            <div className="space-y-2">
              <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                Explain the bug and how to fix it
              </label>
              <textarea
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                rows={4}
                placeholder="Describe why this code fails and how you would fix it..."
                className="w-full rounded border border-subtle bg-page p-3 text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
              />
            </div>

            {error && <p className="text-xs text-missed font-medium">{error}</p>}

            <div className="flex flex-wrap items-center justify-between gap-3">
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

            {hintOpen && (
              <div className="p-3 rounded border border-subtle bg-page text-xs text-primary leading-relaxed">
                <span className="font-mono text-[11px] uppercase tracking-wider text-secondary mr-2">
                  Hint:
                </span>
                {activeChallenge.hint}
              </div>
            )}

            {/* AI Feedback */}
            {gradeResult && (
              <div className="pt-4 border-t border-subtle space-y-4">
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-solid">
                      What You Caught
                    </div>
                    {gradeResult.what_you_caught.length > 0 ? (
                      <ul className="space-y-1.5 text-xs text-primary leading-relaxed">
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

                  <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-missed">
                      What You Missed
                    </div>
                    {gradeResult.what_you_missed.length > 0 ? (
                      <ul className="space-y-1.5 text-xs text-primary leading-relaxed">
                        {gradeResult.what_you_missed.map((item, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <X className="w-3.5 h-3.5 text-missed shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-secondary">
                        Nothing missed.
                      </p>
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

            {/* Reference Fix */}
            {revealFixOpen && (
              <div className="pt-4 border-t border-subtle space-y-3">
                <div className="space-y-1">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                    Root Cause &amp; Fix (Lines{" "}
                    {activeChallenge.bug_lines.join(", ")})
                  </div>
                  <p className="text-xs text-primary leading-relaxed">
                    {activeChallenge.explanation}
                  </p>
                </div>

                <div className="rounded border border-subtle bg-[#F5F4F0] overflow-hidden">
                  <div className="px-3.5 py-1.5 border-b border-subtle font-mono text-[11px] text-solid">
                    Corrected Code
                  </div>
                  <pre className="p-4 font-mono text-xs text-primary overflow-x-auto leading-6">
                    {activeChallenge.fixed_code}
                  </pre>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
