"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  FileText,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AppSidebar } from "@/components/AppSidebar";
import { selectSessionConcepts } from "@/lib/selector";
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
  type SpeechController,
} from "@/lib/speech";
import {
  computeTopicReadiness,
  getAllConcepts,
  loadProgress,
  loadSessionConfig,
  recordConceptRating,
} from "@/lib/storage";
import {
  TOPIC_LABELS,
  type Concept,
  type InterviewEvaluation,
  type ProgressMap,
  type Rating,
  type SessionConfig,
  type SyncMeta,
} from "@/types/schema";

interface InterviewClientProps {
  staticConcepts: Concept[];
  syncMeta?: SyncMeta;
}

type StepPhase =
  | "initializing"
  | "loading_question"
  | "answering"
  | "loading_followup"
  | "followup_answering"
  | "loading_evaluation"
  | "evaluated"
  | "complete";

interface CompletedItem {
  concept: Concept;
  rating: Rating;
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
        className="text-sm text-primary leading-relaxed whitespace-pre-line"
      >
        {trimmed}
      </p>
    );
  });
}

export function InterviewClient({
  staticConcepts,
  syncMeta,
}: InterviewClientProps) {
  const [concepts, setConcepts] = useState<Concept[]>(staticConcepts);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [sessionConfig, setSessionConfig] = useState<SessionConfig | null>(null);
  const [queue, setQueue] = useState<Concept[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<StepPhase>("initializing");
  const [completedItems, setCompletedItems] = useState<CompletedItem[]>([]);

  // Per-question state
  const [question, setQuestion] = useState("");
  const [scenarioTag, setScenarioTag] = useState("");
  const [userAnswer, setUserAnswer] = useState("");
  const [followupQuestion, setFollowupQuestion] = useState<string | null>(null);
  const [followupAnswer, setFollowupAnswer] = useState("");
  const [evaluation, setEvaluation] = useState<InterviewEvaluation | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Voice & TTS state
  const speechSupported = useSyncExternalStore(
    () => () => {},
    () => isSpeechRecognitionSupported(),
    () => false
  );
  const ttsSupported = useSyncExternalStore(
    () => () => {},
    () => isSpeechSynthesisSupported(),
    () => false
  );
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [activeField, setActiveField] = useState<"initial" | "followup">("initial");
  const [interimTranscript, setInterimTranscript] = useState("");
  const recognizerRef = useRef<SpeechController | null>(null);

  const readiness = useMemo(
    () => computeTopicReadiness(concepts, progress),
    [concepts, progress]
  );

  const currentConcept = queue[currentIndex] ?? null;

  const stopMic = useCallback(() => {
    recognizerRef.current?.stop();
    recognizerRef.current = null;
    setIsListening(false);
    setInterimTranscript("");
  }, []);

  const askQuestionForConcept = useCallback(
    async (concept: Concept, currentProgress: ProgressMap, isRapid: boolean) => {
      setPhase("loading_question");
      setError(null);
      setQuestion("");
      setScenarioTag("");
      setUserAnswer("");
      setFollowupQuestion(null);
      setFollowupAnswer("");
      setEvaluation(null);
      stopMic();
      stopSpeaking();

      try {
        const recentScenarios =
          currentProgress[concept.concept_id]?.recent_scenarios ?? [];
        const res = await fetch("/api/interview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "ask",
            concept,
            recentScenarios,
            isRapid,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to generate question.");
        }
        setQuestion(data.question);
        setScenarioTag(data.scenario_tag || concept.title);
        setPhase("answering");
        if (ttsEnabled) {
          speakText(data.question);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load question."
        );
        setPhase("answering");
      }
    },
    [stopMic, ttsEnabled]
  );

  const startNewSession = useCallback(() => {
    const mergedConcepts = getAllConcepts(staticConcepts);
    const loadedProgress = loadProgress();
    const config = loadSessionConfig();
    const selected = selectSessionConcepts(
      mergedConcepts,
      loadedProgress,
      config
    );

    setConcepts(mergedConcepts);
    setProgress(loadedProgress);
    setSessionConfig(config);
    setQueue(selected);
    setCurrentIndex(0);
    setCompletedItems([]);

    if (selected.length > 0) {
      void askQuestionForConcept(
        selected[0],
        loadedProgress,
        config.mode === "rapid"
      );
    } else {
      setPhase("complete");
    }
  }, [askQuestionForConcept, staticConcepts]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        startNewSession();
      }
    });

    return () => {
      cancelled = true;
      recognizerRef.current?.stop();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMic = (target: "initial" | "followup") => {
    if (isListening) {
      stopMic();
      return;
    }

    setActiveField(target);
    const controller = createSpeechRecognizer({
      onInterim: (text) => setInterimTranscript(text),
      onFinal: (text) => {
        const cleaned = text.trim();
        if (!cleaned) return;
        if (target === "initial") {
          setUserAnswer((prev) => (prev ? `${prev} ${cleaned}` : cleaned));
        } else {
          setFollowupAnswer((prev) => (prev ? `${prev} ${cleaned}` : cleaned));
        }
        setInterimTranscript("");
      },
      onError: (errCode) => {
        setError(`Voice input error: ${errCode}`);
        setIsListening(false);
      },
      onEnd: () => {
        setIsListening(false);
        setInterimTranscript("");
      },
    });

    if (!controller) {
      setError("Speech recognition is not supported in this browser.");
      return;
    }

    recognizerRef.current = controller;
    setError(null);
    setIsListening(true);
    controller.start();
  };

  const runEvaluation = async (
    concept: Concept,
    q: string,
    ans: string,
    fq: string | null,
    fa: string
  ) => {
    setPhase("loading_evaluation");
    setError(null);
    stopMic();

    try {
      const res = await fetch("/api/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "evaluate",
          concept,
          question: q,
          userAnswer: ans,
          followupQuestion: fq ?? undefined,
          followupAnswer: fa || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to evaluate answer.");
      }
      setEvaluation(data);
      setPhase("evaluated");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to evaluate answer."
      );
      setPhase(fq ? "followup_answering" : "answering");
    }
  };

  const handleSubmitInitialAnswer = async () => {
    if (!currentConcept || !userAnswer.trim()) return;
    stopMic();
    stopSpeaking();
    setPhase("loading_followup");
    setError(null);

    try {
      const res = await fetch("/api/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "followup",
          concept: currentConcept,
          question,
          userAnswer,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate follow-up.");
      }

      if (data.skip || !data.followup_question) {
        await runEvaluation(currentConcept, question, userAnswer, null, "");
      } else {
        setFollowupQuestion(data.followup_question);
        setPhase("followup_answering");
        if (ttsEnabled) {
          speakText(data.followup_question);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process answer."
      );
      setPhase("answering");
    }
  };

  const handleSubmitFollowup = async () => {
    if (!currentConcept) return;
    stopMic();
    stopSpeaking();
    await runEvaluation(
      currentConcept,
      question,
      userAnswer,
      followupQuestion,
      followupAnswer
    );
  };

  const handleConfirmRating = (rating: Rating) => {
    if (!currentConcept) return;
    const updatedProgress = recordConceptRating(
      currentConcept.concept_id,
      rating,
      scenarioTag
    );
    setProgress(updatedProgress);
    setCompletedItems((prev) => [
      ...prev,
      { concept: currentConcept, rating },
    ]);

    const nextIndex = currentIndex + 1;
    if (nextIndex < queue.length) {
      setCurrentIndex(nextIndex);
      void askQuestionForConcept(
        queue[nextIndex],
        updatedProgress,
        sessionConfig?.mode === "rapid"
      );
    } else {
      setPhase("complete");
    }
  };

  const handleToggleTts = () => {
    if (ttsEnabled) {
      stopSpeaking();
      setTtsEnabled(false);
    } else {
      setTtsEnabled(true);
      if (phase === "answering" && question) {
        speakText(question);
      } else if (phase === "followup_answering" && followupQuestion) {
        speakText(followupQuestion);
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-page">
      <AppSidebar readiness={readiness} concepts={concepts} syncMeta={syncMeta} />

      <main className="flex-1 px-5 py-7 md:px-10 md:py-9">
        <div className="max-w-[860px] mx-auto space-y-6">
          {/* Top Bar */}
          <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-subtle">
            <div className="flex items-center gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary hover:text-primary transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </Link>
              <span className="text-subtle">/</span>
              <span className="font-mono text-xs text-primary">
                {phase === "complete"
                  ? "SESSION COMPLETE"
                  : `QUESTION ${Math.min(currentIndex + 1, queue.length)} OF ${
                      queue.length
                    }`}
              </span>
              {sessionConfig && (
                <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-surface text-secondary uppercase">
                  {sessionConfig.mode}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {ttsSupported && (
                <button
                  type="button"
                  onClick={handleToggleTts}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors cursor-pointer ${
                    ttsEnabled
                      ? "border-accent text-accent bg-accent/5"
                      : "border-subtle bg-surface text-secondary hover:text-primary"
                  }`}
                >
                  {ttsEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span>{ttsEnabled ? "Voice On" : "Voice Off"}</span>
                </button>
              )}
            </div>
          </header>

          {/* Error Banner */}
          {error && (
            <div className="p-3.5 rounded border border-missed/40 bg-surface flex items-start gap-2.5 text-xs text-missed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium">{error}</p>
              </div>
            </div>
          )}

          {/* Complete Screen */}
          {phase === "complete" ? (
            <section className="bg-surface border border-subtle rounded-md p-6 space-y-5">
              <div>
                <h1 className="text-lg font-semibold text-primary">
                  Session Complete
                </h1>
                <p className="text-sm text-secondary mt-1">
                  Your ratings and cooldowns have been saved locally.
                </p>
              </div>

              <div className="divide-y divide-subtle border border-subtle rounded">
                {completedItems.map(({ concept, rating }) => {
                  const badgeColor =
                    rating === "solid"
                      ? "text-solid border-solid/30"
                      : rating === "shaky"
                      ? "text-shaky border-shaky/30"
                      : "text-missed border-missed/30";
                  return (
                    <div
                      key={concept.concept_id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-medium text-primary">
                          {concept.title}
                        </div>
                        <div className="font-mono text-[11px] text-secondary mt-0.5">
                          {TOPIC_LABELS[concept.topic]} / {concept.subtopic}
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[11px] uppercase px-2 py-0.5 rounded border ${badgeColor}`}
                      >
                        {rating}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={startNewSession}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Start Another Session</span>
                </button>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded border border-subtle bg-surface hover:bg-page text-sm font-medium text-primary transition-colors"
                >
                  <span>Return to Dashboard</span>
                </Link>
              </div>
            </section>
          ) : (
            currentConcept && (
              <div className="space-y-5">
                {/* Concept Metadata Strip */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-surface text-primary">
                    {TOPIC_LABELS[currentConcept.topic]}
                  </span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-surface text-secondary">
                    {currentConcept.subtopic}
                  </span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-surface text-secondary uppercase">
                    {currentConcept.difficulty}
                  </span>
                  {currentConcept.is_core && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-accent/40 bg-accent/5 text-accent">
                      CORE
                    </span>
                  )}
                </div>

                {/* Interviewer Transcript Block */}
                <section className="bg-surface border border-subtle rounded-md p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-accent font-medium">
                      Interviewer
                    </span>
                    <span className="font-mono text-[11px] text-secondary">
                      {currentConcept.title}
                    </span>
                  </div>

                  {phase === "loading_question" ? (
                    <div className="flex items-center gap-2 text-sm text-secondary py-3">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Generating real-world scenario question...</span>
                    </div>
                  ) : (
                    <p className="text-[15px] leading-relaxed text-primary whitespace-pre-wrap">
                      {question || "Could not load question. Check your API key in .env.local."}
                    </p>
                  )}

                  {currentConcept.freshness?.status === "outdated" &&
                    currentConcept.freshness.conflict_note && (
                      <div className="mt-2 px-3 py-2.5 rounded border border-[#B45309] bg-[#FFFBEB] flex items-start gap-2 text-xs">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0 mt-0.5" />
                        <div>
                          <div className="font-mono text-[11px] font-semibold text-[#B45309]">
                            Outdated Note Detected
                          </div>
                          <p className="text-primary mt-0.5">
                            {currentConcept.freshness.conflict_note}
                          </p>
                        </div>
                      </div>
                    )}
                </section>

                {/* Candidate Initial Answer Block */}
                {(phase === "answering" ||
                  phase === "loading_followup" ||
                  phase === "followup_answering" ||
                  phase === "loading_evaluation" ||
                  phase === "evaluated") && (
                  <section className="bg-surface border border-subtle rounded-md p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-secondary font-medium">
                        Candidate
                      </span>
                      {phase === "answering" && speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMic("initial")}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition-colors cursor-pointer ${
                            isListening && activeField === "initial"
                              ? "border-missed text-missed bg-missed/5"
                              : "border-subtle bg-page text-primary hover:bg-surface"
                          }`}
                        >
                          {isListening && activeField === "initial" ? (
                            <>
                              <MicOff className="w-3.5 h-3.5" />
                              <span>Stop Mic</span>
                            </>
                          ) : (
                            <>
                              <Mic className="w-3.5 h-3.5" />
                              <span>Speak Answer</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {phase === "answering" ? (
                      <>
                        <textarea
                          value={userAnswer}
                          onChange={(e) => setUserAnswer(e.target.value)}
                          rows={5}
                          placeholder="Explain your approach, trade-offs, and exact tools or methods..."
                          className="w-full rounded border border-subtle bg-page p-3 text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
                        />
                        {isListening &&
                          activeField === "initial" &&
                          interimTranscript && (
                            <div className="font-mono text-xs text-secondary px-2 py-1.5 rounded bg-page border border-subtle">
                              Listening: {interimTranscript}
                            </div>
                          )}
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono text-[11px] text-secondary">
                            {speechSupported
                              ? "Voice or text input supported"
                              : "Text input mode (Web Speech API unavailable)"}
                          </span>
                          <button
                            type="button"
                            disabled={!userAnswer.trim() || !question}
                            onClick={handleSubmitInitialAnswer}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Submit Answer</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="text-sm leading-relaxed text-primary whitespace-pre-wrap">
                        {userAnswer}
                      </p>
                    )}
                  </section>
                )}

                {/* Loading Follow-up */}
                {phase === "loading_followup" && (
                  <div className="bg-surface border border-subtle rounded-md p-4 flex items-center gap-2 text-sm text-secondary">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Reviewing your answer for follow-up...</span>
                  </div>
                )}

                {/* Follow-up Block */}
                {followupQuestion &&
                  (phase === "followup_answering" ||
                    phase === "loading_evaluation" ||
                    phase === "evaluated") && (
                    <section className="bg-surface border border-subtle rounded-md p-5 space-y-4">
                      <div className="space-y-1.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-accent font-medium">
                          Interviewer Follow-up
                        </span>
                        <p className="text-[15px] leading-relaxed text-primary whitespace-pre-wrap">
                          {followupQuestion}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-subtle space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-secondary font-medium">
                            Candidate Follow-up
                          </span>
                          {phase === "followup_answering" &&
                            speechSupported && (
                              <button
                                type="button"
                                onClick={() => toggleMic("followup")}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition-colors cursor-pointer ${
                                  isListening &&
                                  activeField === "followup"
                                    ? "border-missed text-missed bg-missed/5"
                                    : "border-subtle bg-page text-primary hover:bg-surface"
                                }`}
                              >
                                {isListening && activeField === "followup" ? (
                                  <>
                                    <MicOff className="w-3.5 h-3.5" />
                                    <span>Stop Mic</span>
                                  </>
                                ) : (
                                  <>
                                    <Mic className="w-3.5 h-3.5" />
                                    <span>Speak Follow-up</span>
                                  </>
                                )}
                              </button>
                            )}
                        </div>

                        {phase === "followup_answering" ? (
                          <>
                            <textarea
                              value={followupAnswer}
                              onChange={(e) => setFollowupAnswer(e.target.value)}
                              rows={3}
                              placeholder="Address the follow-up question..."
                              className="w-full rounded border border-subtle bg-page p-3 text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
                            />
                            {isListening &&
                              activeField === "followup" &&
                              interimTranscript && (
                                <div className="font-mono text-xs text-secondary px-2 py-1.5 rounded bg-page border border-subtle">
                                  Listening: {interimTranscript}
                                </div>
                              )}
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={handleSubmitFollowup}
                                className="px-3 py-1.5 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-secondary hover:text-primary transition-colors cursor-pointer"
                              >
                                Skip to Evaluation
                              </button>
                              <button
                                type="button"
                                disabled={!followupAnswer.trim()}
                                onClick={handleSubmitFollowup}
                                className="inline-flex items-center gap-2 px-4 py-1.5 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Submit Follow-up</span>
                              </button>
                            </div>
                          </>
                        ) : (
                          <p className="text-sm leading-relaxed text-primary whitespace-pre-wrap">
                            {followupAnswer || "(Skipped follow-up)"}
                          </p>
                        )}
                      </div>
                    </section>
                  )}

                {/* Loading Evaluation */}
                {phase === "loading_evaluation" && (
                  <div className="bg-surface border border-subtle rounded-md p-4 flex items-center gap-2 text-sm text-secondary">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Evaluating against key points...</span>
                  </div>
                )}

                {/* Evaluation & Self-Rating Block */}
                {phase === "evaluated" && evaluation && (
                  <section className="bg-surface border border-subtle rounded-md p-5 space-y-5">
                    {/* Assessment Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-subtle">
                      <div>
                        <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                          Assessment Summary
                        </span>
                        <h2 className="text-base font-semibold text-primary mt-0.5">
                          {currentConcept.title}
                        </h2>
                      </div>
                      <span
                        className={`font-mono text-xs px-2.5 py-1 rounded border self-start sm:self-auto ${
                          evaluation.verdict === "Solid"
                            ? "text-solid border-solid/30 bg-solid/5"
                            : evaluation.verdict === "Partially Correct"
                            ? "text-shaky border-shaky/30 bg-shaky/5"
                            : "text-missed border-missed/30 bg-missed/5"
                        }`}
                      >
                        {evaluation.verdict}
                      </span>
                    </div>

                    {/* What you got right / What to improve */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                        <div className="font-mono text-[11px] uppercase tracking-wider text-solid">
                          What You Got Right
                        </div>
                        {evaluation.what_you_got_right.length > 0 ? (
                          <ul className="space-y-1.5 text-xs text-primary leading-relaxed">
                            {evaluation.what_you_got_right.map((pt, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <Check className="w-3.5 h-3.5 text-solid shrink-0 mt-0.5" />
                                <span>{pt}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-secondary">
                            No core points clearly demonstrated in this attempt.
                          </p>
                        )}
                      </div>

                      <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                        <div className="font-mono text-[11px] uppercase tracking-wider text-missed">
                          What to Improve
                        </div>
                        {evaluation.what_was_missing.length > 0 ? (
                          <ul className="space-y-1.5 text-xs text-primary leading-relaxed">
                            {evaluation.what_was_missing.map((pt, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <span className="font-mono text-missed shrink-0">
                                  -
                                </span>
                                <span>{pt}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-secondary">
                            All core points covered.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Concept Explained */}
                    {evaluation.concept_explanation && (
                      <div className="space-y-2">
                        <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                          Concept Explained
                        </div>
                        <div className="text-sm text-primary leading-[1.7] whitespace-pre-line">
                          {evaluation.concept_explanation}
                        </div>
                      </div>
                    )}

                    {/* Model Answer */}
                    {evaluation.model_answer && (
                      <div className="p-4 rounded-md border border-subtle bg-[#F5F4F0] space-y-2">
                        <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                          Model Answer
                        </div>
                        <div className="space-y-2">
                          {renderFormattedText(evaluation.model_answer)}
                        </div>
                      </div>
                    )}

                    {/* Key Takeaways */}
                    {evaluation.key_takeaways.length > 0 && (
                      <div className="space-y-2">
                        <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                          Key Takeaways
                        </div>
                        <ul className="space-y-1.5 text-xs text-primary leading-relaxed">
                          {evaluation.key_takeaways.map((tk, i) => (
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

                    {/* Source Reference & Outdated Callout */}
                    <div className="space-y-2">
                      {(evaluation.source_reference ?? currentConcept.source)
                        .type === "user_pdf" ||
                      (evaluation.source_reference ?? currentConcept.source)
                        .page_number !== null ? (
                        <div className="flex items-center gap-2 font-mono text-xs text-secondary bg-page px-3 py-2 rounded border border-subtle">
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Source:{" "}
                            {
                              (
                                evaluation.source_reference ??
                                currentConcept.source
                              ).file_name
                            }
                            {(
                              evaluation.source_reference ??
                              currentConcept.source
                            ).page_number !== null
                              ? ` — Page ${
                                  (
                                    evaluation.source_reference ??
                                    currentConcept.source
                                  ).page_number
                                }`
                              : ""}
                          </span>
                        </div>
                      ) : null}

                      {currentConcept.freshness?.status === "outdated" &&
                        currentConcept.freshness.conflict_note && (
                          <div className="px-3 py-2.5 rounded border border-[#B45309] bg-[#FFFBEB] flex items-start gap-2 text-xs">
                            <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0 mt-0.5" />
                            <div>
                              <div className="font-mono text-[11px] font-semibold text-[#B45309]">
                                Outdated Note Detected
                              </div>
                              <p className="text-primary mt-0.5">
                                {currentConcept.freshness.conflict_note}
                              </p>
                            </div>
                          </div>
                        )}
                    </div>

                    {/* Self-Rating Confirmation */}
                    <div className="pt-3 border-t border-subtle space-y-2.5">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                        Confirm Self-Rating to Update Cooldown
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleConfirmRating("solid")}
                          className="px-3.5 py-2.5 rounded border border-solid/40 bg-surface hover:bg-solid/5 text-left transition-colors cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-solid">
                            Solid
                          </div>
                          <div className="font-mono text-[11px] text-secondary mt-0.5">
                            7-day cooldown
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmRating("shaky")}
                          className="px-3.5 py-2.5 rounded border border-shaky/40 bg-surface hover:bg-shaky/5 text-left transition-colors cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-shaky">
                            Shaky
                          </div>
                          <div className="font-mono text-[11px] text-secondary mt-0.5">
                            24-hour cooldown
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmRating("missed")}
                          className="px-3.5 py-2.5 rounded border border-missed/40 bg-surface hover:bg-missed/5 text-left transition-colors cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-missed">
                            Missed
                          </div>
                          <div className="font-mono text-[11px] text-secondary mt-0.5">
                            Review immediately
                          </div>
                        </button>
                      </div>
                    </div>
                  </section>
                )}
              </div>
            )
          )}
        </div>
      </main>
    </div>
  );
}
