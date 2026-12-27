"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, Pause, Play, RotateCcw, Send } from "lucide-react";
import type { SandboxDifficulty } from "@/components/sandboxes/SandboxesClient";
import {
  appendGeneratedManualDrill,
  clearGeneratedSandboxes,
  loadGeneratedSandboxes,
} from "@/lib/storage";
import type { ManualDrill } from "@/types/schema";

interface ManualDrillsTabProps {
  drills: ManualDrill[];
  genDifficulty: SandboxDifficulty;
  generateNonce: number;
  onGeneratingChange: (loading: boolean) => void;
}

interface ManualGradeResult {
  verdict: "Solid" | "Partially Correct" | "Needs Work";
  summary: string;
  well_covered: string[];
  missed_edge_cases: Array<{ category: string; example_case: string }>;
  coaching_note: string;
}

const DIFFICULTY_LABEL: Record<ManualDrill["difficulty"], string> = {
  easy: "Core",
  medium: "Intermediate",
  hard: "Advanced",
};

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ManualDrillsTab({
  drills,
  genDifficulty,
  generateNonce,
  onGeneratingChange,
}: ManualDrillsTabProps) {
  const lastNonceRef = useRef(0);
  const [drillList, setDrillList] = useState<ManualDrill[]>(drills);
  const [generatedCount, setGeneratedCount] = useState(0);
  const [genError, setGenError] = useState<string | null>(null);

  const [drillIdx, setDrillIdx] = useState(0);
  const activeDrill = drillList[drillIdx] ?? drillList[0];

  const [secondsLeft, setSecondsLeft] = useState(
    activeDrill?.time_limit_seconds ?? 120
  );
  const [running, setRunning] = useState(false);
  const [response, setResponse] = useState("");
  const [grading, setGrading] = useState(false);
  const [gradeResult, setGradeResult] = useState<ManualGradeResult | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const saved = loadGeneratedSandboxes();
      if (saved.manual.length > 0) {
        setDrillList([...saved.manual, ...drills]);
        setGeneratedCount(saved.manual.length);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [drills]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const handleSelectDrill = useCallback(
    (idx: number, list: ManualDrill[] = drillList) => {
      setDrillIdx(idx);
      setRunning(false);
      setSecondsLeft(list[idx]?.time_limit_seconds ?? 120);
      setResponse("");
      setGradeResult(null);
      setError(null);
    },
    [drillList]
  );

  useEffect(() => {
    if (generateNonce === 0 || generateNonce === lastNonceRef.current) return;
    lastNonceRef.current = generateNonce;

    let cancelled = false;
    async function runGen() {
      onGeneratingChange(true);
      setGenError(null);
      try {
        const res = await fetch("/api/sandboxes/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "manual",
            difficulty: genDifficulty,
            existingTitles: drillList.map((d) => d.title),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to generate manual drill.");
        }
        if (cancelled) return;
        const created = data.drill as ManualDrill;
        const nextGenerated = appendGeneratedManualDrill(created);
        const nextList = [...nextGenerated, ...drills];
        setDrillList(nextList);
        setGeneratedCount(nextGenerated.length);
        handleSelectDrill(0, nextList);
      } catch (err) {
        if (!cancelled) {
          setGenError(
            err instanceof Error ? err.message : "Failed to generate drill."
          );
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
  }, [
    drillList,
    drills,
    genDifficulty,
    generateNonce,
    handleSelectDrill,
    onGeneratingChange,
  ]);

  const handleClearGenerated = () => {
    clearGeneratedSandboxes("manual");
    setDrillList(drills);
    setGeneratedCount(0);
    handleSelectDrill(0, drills);
  };

  const handleResetTimer = () => {
    setRunning(false);
    setSecondsLeft(activeDrill?.time_limit_seconds ?? 120);
  };

  const handleGrade = async () => {
    if (!activeDrill || !response.trim()) return;
    setRunning(false);
    setGrading(true);
    setError(null);

    try {
      const res = await fetch("/api/evaluate-sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "grade_manual",
          drill: activeDrill,
          userResponse: response,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to grade drill.");
      }
      setGradeResult(data as ManualGradeResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Grading failed.");
    } finally {
      setGrading(false);
    }
  };

  if (!activeDrill) return null;

  const isLowTime = secondsLeft > 0 && secondsLeft <= 20;
  const isExpired = secondsLeft === 0;

  return (
    <div className="flex-1 flex flex-col">
      {/* Mobile / Tablet Compact Selector */}
      <div className="lg:hidden border-b border-subtle bg-page p-4 space-y-2">
        <div className="flex items-center gap-2">
          <select
            aria-label="Select manual drill"
            value={drillIdx}
            onChange={(e) => handleSelectDrill(Number(e.target.value))}
            className="flex-1 min-w-0 rounded border border-subtle bg-surface px-3 py-2 text-base text-primary focus:outline-none focus:border-accent"
          >
            {drillList.map((d, idx) => (
              <option key={d.id} value={idx}>
                {idx + 1}. {d.title}
              </option>
            ))}
          </select>
          {generatedCount > 0 && (
            <button
              type="button"
              onClick={handleClearGenerated}
              className="font-mono text-xs text-secondary hover:text-primary px-2 py-1.5 cursor-pointer shrink-0"
            >
              Clear
            </button>
          )}
        </div>
        {genError && <p className="text-xs text-missed">{genError}</p>}
      </div>

      {/* 3-Pane IDE Layout */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[20%_35%_45%] lg:divide-x divide-subtle">
        {/* Left Pane: Challenges List */}
        <aside className="hidden lg:flex flex-col justify-between bg-page p-4 lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto">
          <div className="space-y-2">
            <div className="font-mono text-[11px] uppercase tracking-wider text-secondary px-1">
              Challenges
            </div>
            {genError && (
              <p className="text-xs text-missed px-1">{genError}</p>
            )}
            <div className="space-y-1">
              {drillList.map((d, idx) => {
                const isActive = idx === drillIdx;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleSelectDrill(idx)}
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
                      {d.title}
                    </div>
                    <span className="inline-block mt-1 font-mono text-[10px] px-1.5 py-0.5 rounded border border-subtle bg-surface text-secondary">
                      {DIFFICULTY_LABEL[d.difficulty]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {generatedCount > 0 && (
            <div className="pt-4 border-t border-subtle px-1">
              <button
                type="button"
                onClick={handleClearGenerated}
                className="font-mono text-xs text-secondary hover:text-primary cursor-pointer"
              >
                Clear Generated
              </button>
            </div>
          )}
        </aside>

        {/* Middle Pane: Brief + Optional Manual Timer */}
        <section className="bg-surface p-5 sm:p-6 space-y-5 lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto border-b lg:border-b-0 border-subtle">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-subtle">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                {activeDrill.category}
              </div>
              <h2 className="text-base font-semibold text-primary mt-0.5">
                {activeDrill.title}
              </h2>
            </div>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-page text-secondary shrink-0">
              {DIFFICULTY_LABEL[activeDrill.difficulty]}
            </span>
          </div>

          <div className="space-y-4">
            <div className="space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                Scenario
              </div>
              <p className="text-sm text-primary leading-relaxed">
                {activeDrill.scenario}
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                Your Task
              </div>
              <ul className="space-y-1 text-sm text-primary leading-relaxed">
                {activeDrill.tasks.map((task, i) => (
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
                {activeDrill.expected_result}
              </p>
            </div>
          </div>

          {/* Optional Manual Timer */}
          <div className="pt-4 border-t border-subtle space-y-2">
            <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
              Optional Practice Timer
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`font-mono text-xs font-medium px-2.5 py-1.5 rounded border ${
                  isExpired
                    ? "border-missed/40 text-missed bg-missed/5"
                    : isLowTime
                    ? "border-shaky/40 text-shaky bg-shaky/5"
                    : "border-subtle text-primary bg-page"
                }`}
              >
                {formatSeconds(secondsLeft)}
              </span>
              <button
                type="button"
                onClick={() => setRunning((prev) => !prev)}
                disabled={isExpired}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-primary cursor-pointer disabled:opacity-45"
              >
                {running ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Start Timer</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleResetTimer}
                className="p-1.5 rounded border border-subtle bg-surface hover:bg-page text-secondary hover:text-primary cursor-pointer"
                title="Reset timer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Right Pane: Writing Area (top) + Coverage Feedback (bottom) */}
        <section className="bg-surface flex flex-col divide-y divide-subtle lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto">
          <div className="p-5 sm:p-6 space-y-4">
            <div className="space-y-2">
              <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                Your Test Cases &amp; Edge Cases
              </label>
              <textarea
                value={response}
                onChange={(e) => setResponse(e.target.value)}
                rows={8}
                placeholder="- Happy path: ...&#10;- Boundary values: ...&#10;- Negative / invalid inputs: ...&#10;- Concurrency, state, or security checks: ..."
                className="w-full rounded border border-subtle bg-page p-3.5 text-base sm:text-sm leading-relaxed text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
              />
            </div>

            {error && <p className="text-xs text-missed font-medium">{error}</p>}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={grading || !response.trim()}
                onClick={handleGrade}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {grading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{grading ? "Checking..." : "Check Coverage"}</span>
              </button>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4 flex-1">
            {!gradeResult ? (
              <p className="text-xs text-secondary">
                Submit your test cases to see Well Covered and Missed Edge Cases
                feedback here.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-primary">
                    {gradeResult.summary}
                  </p>
                  <span
                    className={`font-mono text-xs px-2.5 py-0.5 rounded border shrink-0 ${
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
                      Well Covered
                    </div>
                    {gradeResult.well_covered.length > 0 ? (
                      <ul className="space-y-1 text-xs text-primary leading-relaxed">
                        {gradeResult.well_covered.map((s, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-solid shrink-0 mt-0.5" />
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-secondary">
                        No key scenarios clearly covered.
                      </p>
                    )}
                  </div>

                  <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-missed">
                      Missed Edge Cases
                    </div>
                    {gradeResult.missed_edge_cases.length > 0 ? (
                      <ul className="space-y-2 text-xs text-primary leading-relaxed">
                        {gradeResult.missed_edge_cases.map((item, i) => (
                          <li key={i} className="space-y-0.5">
                            <span className="inline-block font-mono text-[10px] px-1.5 py-0.5 rounded border border-missed/30 text-missed bg-surface">
                              {item.category}
                            </span>
                            <div>{item.example_case}</div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-secondary">
                        All expected edge cases covered.
                      </p>
                    )}
                  </div>
                </div>

                {gradeResult.coaching_note && (
                  <p className="text-xs text-secondary leading-relaxed">
                    {gradeResult.coaching_note}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
