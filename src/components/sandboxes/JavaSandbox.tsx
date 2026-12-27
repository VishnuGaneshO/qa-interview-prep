"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Play, RotateCcw, Sparkles, X } from "lucide-react";
import type { SandboxDifficulty } from "@/components/sandboxes/SandboxesClient";
import type {
  JavaChallenge,
  JavaCodingChallenge,
  JavaCodingRunResponse,
  JavaOutputChallenge,
  JavaOutputCheckResponse,
  JavaOutputOutcome,
  JavaReviewResponse,
} from "@/lib/javaTypes";
import {
  appendGeneratedJavaChallenge,
  clearGeneratedJavaChallenges,
  loadGeneratedJavaChallenges,
} from "@/lib/storage";

interface JavaSandboxProps {
  initialChallenges: JavaChallenge[];
  genDifficulty: SandboxDifficulty;
  genTaskType: "java-coding" | "java-output";
  generateNonce: number;
  onGeneratingChange: (loading: boolean) => void;
}

type JavaTypeFilter = "all" | "coding" | "output";

const OUTCOME_LABELS: Record<JavaOutputOutcome, string> = {
  produces_output: "Produces Output",
  compile_error: "Compile Error",
  runtime_exception: "Runtime Exception",
};

export function JavaSandbox({
  initialChallenges,
  genDifficulty,
  genTaskType,
  generateNonce,
  onGeneratingChange,
}: JavaSandboxProps) {
  const lastNonceRef = useRef(0);

  const [challenges, setChallenges] =
    useState<JavaChallenge[]>(initialChallenges);
  const [generatedCount, setGeneratedCount] = useState(0);
  const [genError, setGenError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<JavaTypeFilter>("all");
  const [selectedId, setSelectedId] = useState<string>(
    initialChallenges[0]?.id ?? ""
  );

  // Coding state
  const [userCode, setUserCode] = useState<string>(
    initialChallenges[0]?.type === "coding"
      ? initialChallenges[0].starterCode
      : ""
  );
  const [runningTests, setRunningTests] = useState(false);
  const [runResult, setRunResult] = useState<JavaCodingRunResponse | null>(
    null
  );
  const [reviewing, setReviewing] = useState(false);
  const [reviewResult, setReviewResult] = useState<JavaReviewResponse | null>(
    null
  );
  const [showSolution, setShowSolution] = useState(false);

  // Predict Output state
  const [prediction, setPrediction] =
    useState<JavaOutputOutcome>("produces_output");
  const [userOutput, setUserOutput] = useState("");
  const [whyNote, setWhyNote] = useState("");
  const [checkingOutput, setCheckingOutput] = useState(false);
  const [outputResult, setOutputResult] =
    useState<JavaOutputCheckResponse | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);

  // Shared toggles & errors
  const [showHint, setShowHint] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const saved = loadGeneratedJavaChallenges();
      if (saved.length > 0) {
        const merged = [...saved, ...initialChallenges];
        setChallenges(merged);
        setGeneratedCount(saved.length);
        setSelectedId(merged[0].id);
        if (merged[0].type === "coding") {
          setUserCode(merged[0].starterCode);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialChallenges]);

  const filtered = useMemo(() => {
    if (typeFilter === "all") return challenges;
    return challenges.filter((c) => c.type === typeFilter);
  }, [challenges, typeFilter]);

  const activeChallenge = useMemo(() => {
    return (
      filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? null
    );
  }, [filtered, selectedId]);

  const selectChallenge = useCallback((ch: JavaChallenge) => {
    setSelectedId(ch.id);
    setShowHint(false);
    setActionError(null);

    if (ch.type === "coding") {
      setUserCode(ch.starterCode);
      setRunResult(null);
      setReviewResult(null);
      setShowSolution(false);
    } else {
      setPrediction("produces_output");
      setUserOutput("");
      setWhyNote("");
      setOutputResult(null);
      setShowExplanation(false);
    }
  }, []);

  const handleFilterChange = (nextFilter: JavaTypeFilter) => {
    setTypeFilter(nextFilter);
    const nextList =
      nextFilter === "all"
        ? challenges
        : challenges.filter((c) => c.type === nextFilter);
    if (nextList[0]) {
      selectChallenge(nextList[0]);
    }
  };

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
            mode: genTaskType,
            difficulty: genDifficulty,
            existingTitles: challenges.map((c) => c.title),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to generate Java task.");
        }
        if (cancelled) return;
        const created = data.challenge as JavaChallenge;
        const nextSaved = appendGeneratedJavaChallenge(created);
        const nextAll = [...nextSaved, ...initialChallenges];
        setChallenges(nextAll);
        setGeneratedCount(nextSaved.length);
        setTypeFilter(created.type);
        selectChallenge(created);
      } catch (err) {
        if (!cancelled) {
          setGenError(
            err instanceof Error ? err.message : "Failed to generate Java task."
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
    challenges,
    genDifficulty,
    genTaskType,
    generateNonce,
    initialChallenges,
    onGeneratingChange,
    selectChallenge,
  ]);

  const handleClearGenerated = () => {
    clearGeneratedJavaChallenges();
    setChallenges(initialChallenges);
    setGeneratedCount(0);
    setTypeFilter("all");
    if (initialChallenges[0]) {
      selectChallenge(initialChallenges[0]);
    }
  };

  const handleRunCoding = async (ch: JavaCodingChallenge) => {
    if (!userCode.trim()) return;
    setRunningTests(true);
    setActionError(null);
    setReviewResult(null);

    try {
      const res = await fetch("/api/sandboxes/run-java", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "coding",
          challengeId: ch.id,
          userCode,
          methodHarness: ch.mainHarness,
          tests: ch.tests,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to run Java tests.");
      }
      setRunResult(data as JavaCodingRunResponse);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Java execution failed."
      );
    } finally {
      setRunningTests(false);
    }
  };

  const handleAiReview = async (ch: JavaCodingChallenge) => {
    if (!runResult) return;
    setReviewing(true);
    setActionError(null);

    try {
      const res = await fetch("/api/sandboxes/review-java", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: ch.title,
          scenario: ch.scenario,
          userCode,
          overallVerdict: runResult.overallVerdict,
          referenceSolution: ch.referenceSolution,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to review code.");
      }
      setReviewResult(data as JavaReviewResponse);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Code review failed."
      );
    } finally {
      setReviewing(false);
    }
  };

  const handleCheckOutput = async (ch: JavaOutputChallenge) => {
    setCheckingOutput(true);
    setActionError(null);

    try {
      const res = await fetch("/api/sandboxes/run-java", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "output",
          challengeId: ch.id,
          prediction,
          userOutput,
          why: whyNote,
          actualOutcome: ch.actualOutcome,
          expectedOutput: ch.expectedOutput,
          referenceSnippet: ch.code,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to check prediction.");
      }
      setOutputResult(data as JavaOutputCheckResponse);
      setShowExplanation(true);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Prediction check failed."
      );
    } finally {
      setCheckingOutput(false);
    }
  };

  const handleEditorKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next =
        userCode.substring(0, start) + "    " + userCode.substring(end);
      setUserCode(next);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 4;
      });
    }
  };

  const editorLineNumbers = useMemo(() => {
    const count = Math.max(1, userCode.split("\n").length);
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [userCode]);

  return (
    <div className="flex-1 flex flex-col">
      {/* Mobile / Tablet Selector */}
      <div className="lg:hidden border-b border-subtle bg-page p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "All" },
              { id: "coding", label: "Coding" },
              { id: "output", label: "Predict Output" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => handleFilterChange(f.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium border cursor-pointer ${
                typeFilter === f.id
                  ? "bg-primary text-white border-primary"
                  : "bg-surface text-primary border-subtle"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {activeChallenge && (
          <div className="flex items-center gap-2">
            <select
              aria-label="Select Java challenge"
              value={activeChallenge.id}
              onChange={(e) => {
                const found = filtered.find((c) => c.id === e.target.value);
                if (found) selectChallenge(found);
              }}
              className="flex-1 min-w-0 rounded border border-subtle bg-surface px-3 py-2 text-base text-primary focus:outline-none focus:border-accent"
            >
              {filtered.map((ch, idx) => (
                <option key={ch.id} value={ch.id}>
                  {idx + 1}. {ch.title}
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
        )}
        {genError && <p className="text-xs text-missed">{genError}</p>}
      </div>

      {/* 3-Pane IDE Layout */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[21%_34%_45%] lg:divide-x divide-subtle">
        {/* Left Pane: Filters & Challenge List */}
        <aside className="hidden lg:flex flex-col justify-between bg-page p-4 lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto">
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="font-mono text-[11px] uppercase tracking-wider text-secondary px-1">
                Challenges
              </div>
              <div className="flex flex-wrap gap-1.5 px-1">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "coding", label: "Coding" },
                    { id: "output", label: "Predict Output" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleFilterChange(f.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                      typeFilter === f.id
                        ? "bg-primary text-white border-primary"
                        : "bg-surface text-primary border-subtle hover:bg-page"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {genError && (
              <p className="text-xs text-missed px-1">{genError}</p>
            )}

            <div className="space-y-1">
              {filtered.map((ch) => {
                const isActive = activeChallenge?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => selectChallenge(ch)}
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
                      {ch.title}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 font-mono text-[10px]">
                      <span className="px-1.5 py-0.5 rounded border border-subtle bg-surface text-secondary">
                        {ch.type === "coding" ? "Coding" : "Output"}
                      </span>
                      <span className="px-1.5 py-0.5 rounded border border-subtle bg-surface text-secondary">
                        {ch.difficulty}
                      </span>
                    </div>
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

        {/* Middle Pane: Brief / Snippet */}
        <section className="bg-surface p-5 sm:p-6 space-y-5 lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto border-b lg:border-b-0 border-subtle">
          {activeChallenge && activeChallenge.type === "coding" && (
            <>
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-subtle">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    {activeChallenge.category}
                  </div>
                  <h2 className="text-base font-semibold text-primary mt-0.5">
                    {activeChallenge.title}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
                  <span className="px-2 py-0.5 rounded border border-subtle bg-page text-primary">
                    Coding
                  </span>
                  <span className="px-2 py-0.5 rounded border border-subtle bg-page text-secondary">
                    {activeChallenge.difficulty}
                  </span>
                </div>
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

                <div className="space-y-2">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Sample Test Cases
                  </div>
                  <div className="space-y-2">
                    {activeChallenge.tests
                      .filter((t) => !t.hidden)
                      .map((t, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded border border-subtle bg-page font-mono text-xs space-y-1 overflow-x-auto"
                        >
                          <div>
                            <span className="text-secondary">Input: </span>
                            <span className="text-primary whitespace-pre">
                              {t.input.trim().replace(/\n/g, " | ") || "(empty)"}
                            </span>
                          </div>
                          <div>
                            <span className="text-secondary">Output: </span>
                            <span className="text-accent whitespace-pre">
                              {t.expected_output || "(empty)"}
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                {activeChallenge.constraints.length > 0 && (
                  <div className="space-y-1">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                      Constraints
                    </div>
                    <ul className="space-y-1 text-xs text-primary leading-relaxed">
                      {activeChallenge.constraints.map((c, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono text-accent">•</span>
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-1 pt-2 border-t border-subtle">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Method Signature
                  </div>
                  <pre className="p-2.5 rounded border border-subtle bg-page font-mono text-xs text-primary overflow-x-auto">
                    {activeChallenge.methodSignature}
                  </pre>
                </div>
              </div>
            </>
          )}

          {activeChallenge && activeChallenge.type === "output" && (
            <>
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-subtle">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    {activeChallenge.category}
                  </div>
                  <h2 className="text-base font-semibold text-primary mt-0.5">
                    {activeChallenge.title}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
                  <span className="px-2 py-0.5 rounded border border-subtle bg-page text-primary">
                    Output
                  </span>
                  <span className="px-2 py-0.5 rounded border border-subtle bg-page text-secondary">
                    {activeChallenge.difficulty}
                  </span>
                </div>
              </div>

              <p className="text-sm text-secondary leading-relaxed">
                Trace the code below and predict what happens when{" "}
                <code className="font-mono text-xs text-primary bg-page px-1 py-0.5 rounded border border-subtle">
                  main
                </code>{" "}
                runs.
              </p>

              <div className="rounded-md border border-subtle bg-page overflow-x-auto font-mono text-xs leading-6">
                {activeChallenge.code.split("\n").map((line, i) => (
                  <div
                    key={i}
                    className="flex items-stretch border-b last:border-b-0 border-subtle/60"
                  >
                    <span className="w-10 shrink-0 px-2.5 py-1 text-right select-none border-r border-subtle text-secondary">
                      {i + 1}
                    </span>
                    <span className="px-3.5 py-1 whitespace-pre text-primary">
                      {line || " "}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        {/* Right Pane: Editor / Prediction (top) + Results / Trace (bottom) */}
        <section className="bg-surface flex flex-col divide-y divide-subtle lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto">
          {activeChallenge && activeChallenge.type === "coding" && (
            <>
              {/* Top: Java Editor */}
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Java Editor
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowHint((p) => !p)}
                      className="font-mono text-xs text-secondary hover:text-primary cursor-pointer"
                    >
                      {showHint ? "Hide Hint" : "Show Hint"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSolution((p) => !p)}
                      className="font-mono text-xs text-accent hover:text-accent-hover cursor-pointer"
                    >
                      {showSolution ? "Hide Solution" : "Show Solution"}
                    </button>
                  </div>
                </div>

                <div className="rounded border border-subtle bg-page flex overflow-x-auto font-mono text-base sm:text-[13px] leading-6">
                  <div className="py-3 px-2.5 text-right select-none border-r border-subtle text-secondary text-xs leading-6 shrink-0">
                    {editorLineNumbers.map((n) => (
                      <div key={n}>{n}</div>
                    ))}
                  </div>
                  <textarea
                    value={userCode}
                    onChange={(e) => setUserCode(e.target.value)}
                    onKeyDown={handleEditorKeyDown}
                    rows={Math.max(11, editorLineNumbers.length)}
                    spellCheck={false}
                    className="flex-1 min-w-0 bg-transparent p-3 text-primary focus:outline-none resize-y leading-6 whitespace-pre"
                  />
                </div>

                {actionError && (
                  <p className="text-xs text-missed font-medium">
                    {actionError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={runningTests || !userCode.trim()}
                      onClick={() => void handleRunCoding(activeChallenge)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45"
                    >
                      {runningTests ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {runningTests ? "Running (OpenJDK 25)..." : "Run & Check"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserCode(activeChallenge.starterCode);
                        setRunResult(null);
                        setReviewResult(null);
                        setActionError(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-secondary hover:text-primary transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  </div>

                  {runResult && (
                    <button
                      type="button"
                      disabled={reviewing}
                      onClick={() => void handleAiReview(activeChallenge)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-accent hover:text-accent-hover transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {reviewing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {reviewing ? "Reviewing..." : "Get AI Code Review"}
                      </span>
                    </button>
                  )}
                </div>

                {showHint && (
                  <div className="p-3 rounded border border-subtle bg-page text-xs text-primary leading-relaxed">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-secondary mr-2">
                      Hint:
                    </span>
                    {activeChallenge.hint}
                  </div>
                )}

                {showSolution && (
                  <div className="p-4 rounded border border-subtle bg-page space-y-2">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                      Reference Solution
                    </div>
                    <pre className="font-mono text-xs text-primary overflow-x-auto leading-6">
                      {activeChallenge.referenceSolution}
                    </pre>
                  </div>
                )}
              </div>

              {/* Bottom: Test Results & Optional AI Review */}
              <div className="p-5 sm:p-6 space-y-4 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Test Results
                  </span>
                  {runResult && (
                    <span
                      className={`font-mono text-xs px-2.5 py-0.5 rounded border ${
                        runResult.overallVerdict === "All Checks Passed"
                          ? "border-solid/30 text-solid bg-solid/5"
                          : "border-missed/30 text-missed bg-missed/5"
                      }`}
                    >
                      {runResult.overallVerdict}
                    </span>
                  )}
                </div>

                {!runResult ? (
                  <p className="text-xs text-secondary">
                    Click Run &amp; Check to compile and run your solution on
                    OpenJDK 25.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {runResult.compileError && (
                      <pre className="p-3 rounded border border-missed/40 bg-missed/5 font-mono text-xs text-missed overflow-x-auto whitespace-pre-wrap">
                        {runResult.compileError}
                      </pre>
                    )}

                    <div className="space-y-2">
                      {runResult.tests.map((t, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded border border-subtle bg-page space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-medium text-primary">
                              {t.label}
                              {t.hidden ? " (Hidden Edge Case)" : ""}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded border ${
                                t.passed
                                  ? "border-solid/30 text-solid bg-surface"
                                  : "border-missed/30 text-missed bg-surface"
                              }`}
                            >
                              {t.passed ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <X className="w-3 h-3" />
                              )}
                              <span>{t.passed ? "PASS" : "FAIL"}</span>
                            </span>
                          </div>

                          {!t.hidden && (
                            <div className="font-mono text-[11px] space-y-0.5 text-secondary overflow-x-auto">
                              <div>
                                Input:{" "}
                                <span className="text-primary">
                                  {t.input?.trim().replace(/\n/g, " | ") ||
                                    "(empty)"}
                                </span>
                              </div>
                              <div>
                                Expected:{" "}
                                <span className="text-primary">
                                  {t.expected || "(empty)"}
                                </span>
                              </div>
                              <div>
                                Actual:{" "}
                                <span
                                  className={
                                    t.passed ? "text-solid" : "text-missed"
                                  }
                                >
                                  {t.actual || "(empty)"}
                                </span>
                              </div>
                            </div>
                          )}

                          {t.error && !runResult.compileError && (
                            <div className="font-mono text-[11px] text-missed">
                              {t.error}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {reviewResult && (
                  <div className="pt-4 border-t border-subtle space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
                        AI Code Review
                      </span>
                      {reviewResult.complexity && (
                        <span className="font-mono text-[11px] text-secondary">
                          {reviewResult.complexity}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-primary">
                      {reviewResult.summary}
                    </p>
                    {reviewResult.strengths.length > 0 && (
                      <ul className="space-y-1 text-xs text-primary">
                        {reviewResult.strengths.map((s, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-solid shrink-0 mt-0.5" />
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {reviewResult.improvements.length > 0 && (
                      <ul className="space-y-1 text-xs text-primary">
                        {reviewResult.improvements.map((imp, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="font-mono text-accent">•</span>
                            <span>{imp}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {activeChallenge && activeChallenge.type === "output" && (
            <>
              {/* Top: Your Prediction */}
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Your Prediction
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowHint((p) => !p)}
                      className="font-mono text-xs text-secondary hover:text-primary cursor-pointer"
                    >
                      {showHint ? "Hide Hint" : "Show Hint"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowExplanation((p) => !p)}
                      className="font-mono text-xs text-accent hover:text-accent-hover cursor-pointer"
                    >
                      {showExplanation ? "Hide Explanation" : "Show Explanation"}
                    </button>
                  </div>
                </div>

                {/* 3-Option Segmented Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-3 rounded border border-subtle overflow-hidden">
                  {(
                    [
                      "produces_output",
                      "compile_error",
                      "runtime_exception",
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setPrediction(opt)}
                      className={`px-3 py-2 text-xs font-medium transition-colors cursor-pointer border-b sm:border-b-0 sm:border-r last:border-b-0 last:border-r-0 border-subtle ${
                        prediction === opt
                          ? "bg-control text-primary font-semibold"
                          : "bg-surface text-secondary hover:text-primary"
                      }`}
                    >
                      {OUTCOME_LABELS[opt]}
                    </button>
                  ))}
                </div>

                {prediction === "produces_output" && (
                  <div className="space-y-1.5">
                    <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                      Expected Console Output
                    </label>
                    <textarea
                      value={userOutput}
                      onChange={(e) => setUserOutput(e.target.value)}
                      rows={3}
                      spellCheck={false}
                      placeholder="Type exact console output..."
                      className="w-full rounded border border-subtle bg-page p-3 font-mono text-base sm:text-xs text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Why? (Optional)
                  </label>
                  <input
                    type="text"
                    value={whyNote}
                    onChange={(e) => setWhyNote(e.target.value)}
                    placeholder="Briefly explain the Java rule behind your prediction..."
                    className="w-full rounded border border-subtle bg-page px-3 py-2 text-base sm:text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
                  />
                </div>

                {actionError && (
                  <p className="text-xs text-missed font-medium">
                    {actionError}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={checkingOutput}
                    onClick={() => void handleCheckOutput(activeChallenge)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45"
                  >
                    {checkingOutput && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>{checkingOutput ? "Checking..." : "Check Answer"}</span>
                  </button>
                </div>

                {showHint && (
                  <div className="p-3 rounded border border-subtle bg-page text-xs text-primary leading-relaxed">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-secondary mr-2">
                      Hint:
                    </span>
                    {activeChallenge.hint}
                  </div>
                )}
              </div>

              {/* Bottom: Execution Trace & Result */}
              <div className="p-5 sm:p-6 space-y-4 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Execution Trace &amp; Result
                  </span>
                  {outputResult && (
                    <span
                      className={`font-mono text-xs px-2.5 py-0.5 rounded border ${
                        outputResult.correct
                          ? "border-solid/30 text-solid bg-solid/5"
                          : "border-missed/30 text-missed bg-missed/5"
                      }`}
                    >
                      {outputResult.correct ? "Correct" : "Not Quite"}
                    </span>
                  )}
                </div>

                {!outputResult && !showExplanation ? (
                  <p className="text-xs text-secondary">
                    Select an outcome and click Check Answer to verify against
                    Java execution rules.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                      <div className="font-mono text-[11px] text-secondary">
                        Actual Outcome:{" "}
                        <span className="text-primary font-semibold">
                          {OUTCOME_LABELS[activeChallenge.actualOutcome]}
                        </span>
                      </div>
                      {activeChallenge.expectedOutput && (
                        <pre className="font-mono text-xs text-primary overflow-x-auto whitespace-pre-wrap">
                          {activeChallenge.expectedOutput}
                        </pre>
                      )}
                    </div>

                    {outputResult?.whyFeedback && (
                      <div className="p-3 rounded border border-accent/30 bg-accent-tint text-xs text-primary leading-relaxed">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-accent mr-2">
                          Reasoning Check:
                        </span>
                        {outputResult.whyFeedback}
                      </div>
                    )}

                    {activeChallenge.executionTrace.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                          Execution Trace
                        </div>
                        <ol className="space-y-1 text-xs text-primary leading-relaxed">
                          {activeChallenge.executionTrace.map((step, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="font-mono text-accent shrink-0">
                                {i + 1}.
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {activeChallenge.explanation && (
                      <p className="text-xs text-secondary leading-relaxed">
                        {activeChallenge.explanation}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
