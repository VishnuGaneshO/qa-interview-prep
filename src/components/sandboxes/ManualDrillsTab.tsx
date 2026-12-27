"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Pause, Play, RotateCcw, Send } from "lucide-react";
import type { ManualDrill } from "@/types/schema";

interface ManualDrillsTabProps {
  drills: ManualDrill[];
}

interface ManualGradeResult {
  readiness_score: number;
  summary: string;
  covered_scenarios: string[];
  missed_edge_cases: string[];
  coaching_note: string;
}

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ManualDrillsTab({ drills }: ManualDrillsTabProps) {
  const [drillIdx, setDrillIdx] = useState(0);
  const activeDrill = drills[drillIdx];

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

  const handleSelectDrill = (idx: number) => {
    setDrillIdx(idx);
    setRunning(false);
    setSecondsLeft(drills[idx]?.time_limit_seconds ?? 120);
    setResponse("");
    setGradeResult(null);
    setError(null);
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

    const timeSpent = Math.max(
      0,
      activeDrill.time_limit_seconds - secondsLeft
    );

    try {
      const res = await fetch("/api/evaluate-sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "grade_manual",
          drill: activeDrill,
          userResponse: response,
          timeSpentSeconds: timeSpent,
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
    <div className="space-y-5">
      {/* Drill Selector */}
      <div className="flex flex-wrap gap-2">
        {drills.map((d, idx) => (
          <button
            key={d.id}
            type="button"
            onClick={() => handleSelectDrill(idx)}
            className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
              idx === drillIdx
                ? "bg-primary text-white border-primary"
                : "bg-surface text-primary border-subtle hover:bg-page"
            }`}
          >
            <span className="font-mono mr-1.5">#{idx + 1}</span>
            {d.title}
          </button>
        ))}
      </div>

      {/* Scenario + Timer Card */}
      <section className="bg-surface border border-subtle rounded-md p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-subtle">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
                {activeDrill.category}
              </span>
              <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded border border-subtle bg-page text-secondary">
                {activeDrill.difficulty}
              </span>
            </div>
            <h2 className="text-base font-semibold text-primary mt-1">
              {activeDrill.title}
            </h2>
          </div>

          {/* 2-Minute Countdown */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span
              className={`font-mono text-base font-semibold px-3 py-1 rounded border ${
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
              className="p-2 rounded border border-subtle bg-surface hover:bg-page text-primary cursor-pointer disabled:opacity-45"
              title={running ? "Pause timer" : "Start timer"}
            >
              {running ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleResetTimer}
              className="p-2 rounded border border-subtle bg-surface hover:bg-page text-secondary hover:text-primary cursor-pointer"
              title="Reset timer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <p className="text-sm text-primary leading-relaxed">
          {activeDrill.scenario}
        </p>

        <div className="space-y-2">
          <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
            Test Cases, Edge Cases & Triage Notes
          </label>
          <textarea
            value={response}
            onChange={(e) => setResponse(e.target.value)}
            onFocus={() => {
              if (!running && secondsLeft === activeDrill.time_limit_seconds) {
                setRunning(true);
              }
            }}
            rows={7}
            placeholder="- Boundary values: ...&#10;- Negative / invalid paths: ...&#10;- Concurrency / state checks: ..."
            className="w-full rounded border border-subtle bg-page p-3 font-mono text-xs leading-relaxed text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
          />
        </div>

        {error && <p className="text-xs text-missed font-medium">{error}</p>}

        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-secondary">
            {isExpired
              ? "Time up — submit your notes for grading."
              : "Timer starts automatically when you focus the editor."}
          </span>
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
            <span>{grading ? "Grading..." : "Grade My Drill"}</span>
          </button>
        </div>

        {/* Evaluation Output */}
        {gradeResult && (
          <div className="pt-4 border-t border-subtle space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Drill Assessment
                </span>
                <p className="text-sm font-semibold text-primary mt-0.5">
                  {gradeResult.summary}
                </p>
              </div>
              <span
                className={`font-mono text-sm font-semibold px-3 py-1 rounded border ${
                  gradeResult.readiness_score >= 75
                    ? "border-solid/40 text-solid bg-solid/5"
                    : gradeResult.readiness_score >= 50
                    ? "border-shaky/40 text-shaky bg-shaky/5"
                    : "border-missed/40 text-missed bg-missed/5"
                }`}
              >
                {gradeResult.readiness_score}/100
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-solid">
                  Covered Scenarios
                </div>
                {gradeResult.covered_scenarios.length > 0 ? (
                  <ul className="space-y-1.5 text-xs text-primary">
                    {gradeResult.covered_scenarios.map((s, i) => (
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
                  <ul className="space-y-1.5 text-xs text-primary">
                    {gradeResult.missed_edge_cases.map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-missed shrink-0">
                          -
                        </span>
                        <span>{s}</span>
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
      </section>
    </div>
  );
}
