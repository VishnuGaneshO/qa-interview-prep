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

interface BugGradeResult {
  passed: boolean;
  line_accuracy: "exact" | "partial" | "missed";
  score_summary: string;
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

  const handleSubmitFix = async () => {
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
        throw new Error(data.error || "Failed to grade fix.");
      }
      setGradeResult(data as BugGradeResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Grading failed.");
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
      {/* Topic Filter + Generate */}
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

      {/* Challenge Pills */}
      <div className="flex flex-wrap gap-2">
        {filtered.map((c, idx) => (
          <button
            key={c.id}
            type="button"
            onClick={() => handleSelectChallenge(c.id)}
            className={`px-2.5 py-1 rounded text-xs border transition-colors cursor-pointer ${
              activeChallenge?.id === c.id
                ? "border-accent text-accent bg-accent/5 font-medium"
                : "border-subtle bg-surface text-secondary hover:text-primary"
            }`}
          >
            <span className="font-mono mr-1">#{idx + 1}</span>
            {c.title}
          </button>
        ))}
      </div>

      {activeChallenge && (
        <section className="bg-surface border border-subtle rounded-md p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-primary">
                {activeChallenge.title}
              </h2>
              <p className="text-xs text-secondary mt-0.5">
                Click the line number(s) containing the bug, then explain the
                root cause and fix.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span className="px-2 py-0.5 rounded border border-subtle bg-page text-secondary uppercase">
                {activeChallenge.language}
              </span>
              <span className="px-2 py-0.5 rounded border border-subtle bg-page text-secondary uppercase">
                {activeChallenge.difficulty}
              </span>
            </div>
          </div>

          {/* Clickable Line-Numbered Code Viewer */}
          <div className="rounded border border-subtle bg-page overflow-x-auto font-mono text-xs">
            {codeLines.map((line, index) => {
              const lineNum = index + 1;
              const isSelected = selectedLines.includes(lineNum);
              const isActualBug =
                gradeResult !== null &&
                activeChallenge.bug_lines.includes(lineNum);

              return (
                <button
                  key={lineNum}
                  type="button"
                  onClick={() => toggleLine(lineNum)}
                  className={`w-full text-left flex items-stretch border-b last:border-b-0 border-subtle/60 transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-accent/10"
                      : isActualBug
                      ? "bg-missed/5"
                      : "hover:bg-surface"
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
                  <span className="px-3 py-1.5 whitespace-pre text-primary">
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
              rows={3}
              placeholder="Identify why this fails in real test execution and how you would fix it..."
              className="w-full rounded border border-subtle bg-page p-3 text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
            />
          </div>

          {error && <p className="text-xs text-missed font-medium">{error}</p>}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={grading || !explanation.trim()}
              onClick={handleSubmitFix}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {grading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{grading ? "Grading..." : "Submit Fix"}</span>
            </button>
          </div>

          {/* Grading Result + Fixed Code Diff */}
          {gradeResult && (
            <div className="pt-4 border-t border-subtle space-y-4">
              <div
                className={`p-3.5 rounded border flex items-start gap-2.5 text-xs ${
                  gradeResult.passed
                    ? "border-solid/40 bg-solid/5 text-solid"
                    : "border-missed/40 bg-missed/5 text-missed"
                }`}
              >
                {gradeResult.passed ? (
                  <Check className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <X className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="font-semibold">
                    {gradeResult.score_summary}{" "}
                    <span className="font-mono uppercase ml-1">
                      (Lines: {gradeResult.line_accuracy})
                    </span>
                  </div>
                  <p className="text-primary">{gradeResult.feedback}</p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Reference Explanation (Bug lines:{" "}
                  {activeChallenge.bug_lines.join(", ")})
                </div>
                <p className="text-xs text-primary leading-relaxed">
                  {activeChallenge.explanation}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="border border-missed/30 rounded overflow-hidden">
                  <div className="px-3 py-1.5 bg-missed/5 border-b border-missed/20 font-mono text-[11px] text-missed">
                    Buggy Snippet
                  </div>
                  <pre className="p-3 bg-page font-mono text-[11px] text-primary overflow-x-auto">
                    {activeChallenge.code}
                  </pre>
                </div>
                <div className="border border-solid/30 rounded overflow-hidden">
                  <div className="px-3 py-1.5 bg-solid/5 border-b border-solid/20 font-mono text-[11px] text-solid">
                    Corrected Snippet
                  </div>
                  <pre className="p-3 bg-page font-mono text-[11px] text-primary overflow-x-auto">
                    {activeChallenge.fixed_code}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
