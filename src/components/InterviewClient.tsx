"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  FileText,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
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
  getAllConcepts,
  loadJdAnalyses,
  loadProgress,
  loadSessionConfig,
  recordConceptRating,
  saveSessionConfig,
} from "@/lib/storage";
import {
  TOPICS,
  TOPIC_LABELS,
  type Concept,
  type InterviewEvaluation,
  type InterviewJdContext,
  type ProgressMap,
  type Rating,
  type SavedJdAnalysis,
  type SessionConfig,
  type SessionDifficulty,
  type SessionMode,
  type SyncMeta,
  type TopicId,
} from "@/types/schema";

interface InterviewClientProps {
  staticConcepts: Concept[];
  syncMeta?: SyncMeta;
}

type StepPhase =
  | "setup"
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
}: InterviewClientProps) {
  const [concepts, setConcepts] = useState<Concept[]>(staticConcepts);
  const [progress, setProgress] = useState<ProgressMap>({});

  // Setup state
  const [selectedTopics, setSelectedTopics] = useState<TopicId[]>([]);
  const [count, setCount] = useState<3 | 5 | 10>(5);
  const [difficulty, setDifficulty] = useState<SessionDifficulty>("mixed");
  const [mode, setMode] = useState<SessionMode>("standard");
  const [savedJds, setSavedJds] = useState<SavedJdAnalysis[]>([]);
  const [selectedJdId, setSelectedJdId] = useState<string>("");

  const [sessionConfig, setSessionConfig] = useState<SessionConfig | null>(null);
  const [queue, setQueue] = useState<Concept[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<StepPhase>("setup");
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

  const currentConcept = queue[currentIndex] ?? null;

  const stopMic = useCallback(() => {
    recognizerRef.current?.stop();
    recognizerRef.current = null;
    setIsListening(false);
    setInterimTranscript("");
  }, []);

  const askQuestionForConcept = useCallback(
    async (
      concept: Concept,
      currentProgress: ProgressMap,
      isRapid: boolean,
      jdContext?: InterviewJdContext | null
    ) => {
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
            jdContext: jdContext ?? null,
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

  const startSessionWithConfig = useCallback(
    (config: SessionConfig) => {
      const mergedConcepts = getAllConcepts(staticConcepts);
      const loadedProgress = loadProgress();
      const selected = selectSessionConcepts(
        mergedConcepts,
        loadedProgress,
        config
      );

      saveSessionConfig(config);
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
          config.mode === "rapid",
          config.mode === "jd" ? config.jdContext : null
        );
      } else {
        setPhase("complete");
      }
    },
    [askQuestionForConcept, staticConcepts]
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const savedConfig = loadSessionConfig();
      const jds = loadJdAnalyses();
      setConcepts(getAllConcepts(staticConcepts));
      setProgress(loadProgress());
      setSelectedTopics(savedConfig.selectedTopics ?? []);
      setCount(savedConfig.count);
      setDifficulty(savedConfig.difficulty ?? "mixed");
      setMode(savedConfig.mode);
      setSavedJds(jds);
      setSelectedJdId(savedConfig.selectedJdId || jds[0]?.id || "");
    });

    return () => {
      cancelled = true;
      recognizerRef.current?.stop();
      stopSpeaking();
    };
  }, [staticConcepts]);

  const handleToggleTopic = (topicId: TopicId) => {
    setSelectedTopics((prev) =>
      prev.includes(topicId)
        ? prev.filter((t) => t !== topicId)
        : [...prev, topicId]
    );
  };

  const handleLaunchSession = () => {
    const activeJd = savedJds.find((j) => j.id === selectedJdId) ?? null;
    const config: SessionConfig = {
      selectedTopics,
      difficulty,
      count,
      mode,
      selectedJdId: mode === "jd" ? activeJd?.id ?? null : null,
      jdContext:
        mode === "jd" && activeJd
          ? {
              role_title: activeJd.breakdown.role_title,
              seniority_level: activeJd.breakdown.seniority_level,
              core_skills: activeJd.breakdown.core_skills,
              tools_and_stack: activeJd.breakdown.tools_and_stack,
              focus_areas: activeJd.breakdown.focus_areas,
            }
          : null,
    };
    startSessionWithConfig(config);
  };

  const handleChangeSetup = () => {
    stopMic();
    stopSpeaking();
    setError(null);
    setPhase("setup");
  };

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
        sessionConfig?.mode === "rapid",
        sessionConfig?.mode === "jd" ? sessionConfig.jdContext : null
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
    <div className="min-h-[calc(100vh-4rem)] bg-page">
      <main className="max-w-[860px] mx-auto px-6 py-8 md:py-10 space-y-6">
        {phase === "setup" ? (
          <div className="space-y-6">
            <header className="pb-4 border-b border-subtle">
              <h1 className="text-xl font-semibold tracking-tight text-primary">
                Mock Interview Setup
              </h1>
              <p className="text-sm text-secondary mt-1">
                Choose your topics, difficulty, and interview mode to begin a
                focused practice round.
              </p>
            </header>

            <section className="bg-surface border border-subtle rounded-md p-6 space-y-6">
              {/* 1. Topic Scope (Multi-Select) */}
              <div className="space-y-2.5">
                <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Topic Scope (Multi-Select)
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTopics([])}
                    className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                      selectedTopics.length === 0
                        ? "bg-primary text-white border-primary"
                        : "bg-surface text-primary border-subtle hover:bg-page"
                    }`}
                  >
                    All Topics
                  </button>
                  {TOPICS.map((t) => {
                    const active = selectedTopics.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleToggleTopic(t.id)}
                        className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? "bg-primary text-white border-primary"
                            : "bg-surface text-primary border-subtle hover:bg-page"
                        }`}
                      >
                        {t.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Session Length & Difficulty (Side by Side) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-subtle">
                <div className="space-y-2">
                  <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Session Length
                  </label>
                  <div className="inline-flex rounded border border-subtle overflow-hidden">
                    {([3, 5, 10] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setCount(n)}
                        className={`px-4 py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer border-r last:border-r-0 border-subtle ${
                          count === n
                            ? "bg-page text-primary font-semibold"
                            : "bg-surface text-secondary hover:text-primary"
                        }`}
                      >
                        {n} Qs
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Difficulty
                  </label>
                  <div className="inline-flex rounded border border-subtle overflow-hidden">
                    {(
                      [
                        { id: "mixed", label: "Mixed" },
                        { id: "core", label: "Core" },
                        { id: "advanced", label: "Advanced" },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDifficulty(d.id)}
                        className={`px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer border-r last:border-r-0 border-subtle ${
                          difficulty === d.id
                            ? "bg-page text-primary font-semibold"
                            : "bg-surface text-secondary hover:text-primary"
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3. Interview Mode */}
              <div className="space-y-2.5 pt-4 border-t border-subtle">
                <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Interview Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      {
                        id: "standard",
                        title: "Standard Practice",
                        desc: "Balanced scenario questions with follow-ups and coaching.",
                      },
                      {
                        id: "rapid",
                        title: "Rapid 2-Min Revision",
                        desc: "Crisp core questions for fast interview recall.",
                      },
                      {
                        id: "jd",
                        title: "JD-Targeted",
                        desc: "Questions tailored to a saved job description.",
                      },
                    ] as const
                  ).map((m) => {
                    const active = mode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMode(m.id)}
                        className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? "border-accent bg-accent/5"
                            : "border-subtle bg-surface hover:bg-page"
                        }`}
                      >
                        <div
                          className={`text-xs font-semibold ${
                            active ? "text-accent" : "text-primary"
                          }`}
                        >
                          {m.title}
                        </div>
                        <p className="text-[11px] text-secondary mt-1 leading-relaxed">
                          {m.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Saved Job Description Selector */}
              {mode === "jd" && (
                <div className="p-4 rounded border border-subtle bg-page space-y-2">
                  <label
                    htmlFor="saved-jd-select"
                    className="block font-mono text-[11px] uppercase tracking-wider text-secondary"
                  >
                    Saved Job Description
                  </label>
                  {savedJds.length > 0 ? (
                    <select
                      id="saved-jd-select"
                      value={selectedJdId}
                      onChange={(e) => setSelectedJdId(e.target.value)}
                      className="w-full rounded border border-subtle bg-surface px-3 py-2 text-sm text-primary focus:outline-none focus:border-accent"
                    >
                      {savedJds.map((jd) => (
                        <option key={jd.id} value={jd.id}>
                          {jd.label} ({jd.created_at.slice(0, 10)})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-xs text-secondary">
                      No saved job descriptions found yet.{" "}
                      <Link
                        href="/jd-analysis"
                        className="text-accent hover:text-accent-hover underline"
                      >
                        Analyze a JD first
                      </Link>{" "}
                      to tailor your mock interview.
                    </p>
                  )}
                </div>
              )}

              {/* Footer Row */}
              <div className="pt-4 border-t border-subtle flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-secondary">
                  {selectedTopics.length === 0
                    ? "All topics selected."
                    : `${selectedTopics.length} topic(s) selected.`}{" "}
                  Voice and text answers supported.
                </span>
                <button
                  type="button"
                  disabled={mode === "jd" && savedJds.length === 0}
                  onClick={handleLaunchSession}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>Start Interview Session</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </section>
          </div>
        ) : (
          <>
            {/* Active Session Top Bar */}
            <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-subtle">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleChangeSetup}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary hover:text-primary transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Change Setup</span>
                </button>
                <span className="text-subtle">/</span>
                <span className="font-mono text-xs text-primary">
                  {phase === "complete"
                    ? "SESSION COMPLETE"
                    : `QUESTION ${Math.min(
                        currentIndex + 1,
                        queue.length
                      )} OF ${queue.length}`}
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
                    onClick={handleLaunchSession}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Start Another Session</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleChangeSetup}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded border border-subtle bg-surface hover:bg-page text-sm font-medium text-primary transition-colors cursor-pointer"
                  >
                    <span>Change Setup</span>
                  </button>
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
          </>
        )}
      </main>
    </div>
  );
}
