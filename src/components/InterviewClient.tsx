"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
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

export function InterviewClient({ staticConcepts }: InterviewClientProps) {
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
  const [activeField, setActiveField] = useState<"initial" | "followup">(
    "initial"
  );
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

  const activeJd = savedJds.find((j) => j.id === selectedJdId) ?? null;

  const handleLaunchSession = () => {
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

  const advanceNext = (nextProgress: ProgressMap) => {
    const nextIndex = currentIndex + 1;
    if (nextIndex < queue.length) {
      setCurrentIndex(nextIndex);
      void askQuestionForConcept(
        queue[nextIndex],
        nextProgress,
        sessionConfig?.mode === "rapid",
        sessionConfig?.mode === "jd" ? sessionConfig.jdContext : null
      );
    } else {
      setPhase("complete");
    }
  };

  const handleSkipQuestion = () => {
    if (!currentConcept) return;
    stopMic();
    stopSpeaking();
    advanceNext(progress);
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
    advanceNext(updatedProgress);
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

  const topicScopeLabel =
    selectedTopics.length === 0
      ? "All Topics"
      : selectedTopics
          .map((t) => TOPICS.find((x) => x.id === t)?.shortLabel ?? t)
          .join(", ");

  const modeLabel =
    mode === "standard"
      ? "Standard Practice"
      : mode === "rapid"
      ? "Rapid 2-Min Revision"
      : "Job-Targeted";

  const difficultyLabel =
    difficulty === "mixed"
      ? "Mixed"
      : difficulty === "core"
      ? "Core"
      : "Advanced";

  // SETUP VIEW
  if (phase === "setup") {
    return (
      <div className="w-full min-h-[calc(100vh-4rem)] bg-page px-4 sm:px-6 lg:px-10 xl:px-12 py-6 sm:py-8">
        <div className="w-full space-y-6">
          <header className="pb-4 border-b border-subtle">
            <h1 className="text-xl font-semibold tracking-tight text-primary">
              Mock Interview Setup
            </h1>
            <p className="text-sm text-secondary mt-1">
              Configure your topics, difficulty, and interview mode to begin a
              focused practice session.
            </p>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Configuration Card */}
            <section className="lg:col-span-8 bg-surface border border-subtle rounded-md p-5 sm:p-6 space-y-6">
              {/* Topic Scope */}
              <div className="space-y-2.5">
                <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Topic Scope
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTopics([])}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-medium border transition-colors cursor-pointer ${
                      selectedTopics.length === 0
                        ? "bg-primary text-white border-primary"
                        : "bg-surface text-primary border-subtle hover:bg-page"
                    }`}
                  >
                    {selectedTopics.length === 0 && (
                      <Check className="w-3.5 h-3.5" strokeWidth={2} />
                    )}
                    <span>All Topics</span>
                  </button>
                  {TOPICS.map((t) => {
                    const active = selectedTopics.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleToggleTopic(t.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? "bg-primary text-white border-primary"
                            : "bg-surface text-primary border-subtle hover:bg-page"
                        }`}
                      >
                        {active && (
                          <Check className="w-3.5 h-3.5" strokeWidth={2} />
                        )}
                        <span>{t.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Session Length & Difficulty */}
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
                        className={`px-4 py-2 font-mono text-xs font-medium transition-colors cursor-pointer border-r last:border-r-0 border-subtle ${
                          count === n
                            ? "bg-control text-primary font-semibold"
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
                        className={`px-4 py-2 text-xs font-medium transition-colors cursor-pointer border-r last:border-r-0 border-subtle ${
                          difficulty === d.id
                            ? "bg-control text-primary font-semibold"
                            : "bg-surface text-secondary hover:text-primary"
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interview Mode */}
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
                        title: "Job-Targeted",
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
                            ? "border-accent bg-accent-tint"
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

              {/* Saved Job Description Selector */}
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
                      className="w-full rounded border border-subtle bg-surface px-3 py-2 text-base sm:text-sm text-primary focus:outline-none focus:border-accent"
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
            </section>

            {/* Right SESSION PREVIEW Card */}
            <aside className="lg:col-span-4 bg-surface border border-subtle rounded-md p-5 sm:p-6 space-y-5">
              <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                Session Preview
              </div>

              <div className="divide-y divide-subtle border-y border-subtle text-xs">
                <div className="py-2.5 flex items-start justify-between gap-4">
                  <span className="text-secondary shrink-0">Topics</span>
                  <span className="font-medium text-primary text-right">
                    {topicScopeLabel}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-secondary">Length</span>
                  <span className="font-mono font-medium text-primary">
                    {count} Questions
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-secondary">Difficulty</span>
                  <span className="font-medium text-primary">
                    {difficultyLabel}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-secondary">Mode</span>
                  <span className="font-medium text-primary">{modeLabel}</span>
                </div>
                {mode === "jd" && activeJd && (
                  <div className="py-2.5 flex items-start justify-between gap-4">
                    <span className="text-secondary shrink-0">Role</span>
                    <span className="font-medium text-accent text-right">
                      {activeJd.breakdown.role_title}
                    </span>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded border border-subtle bg-page space-y-1.5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                  What to Expect
                </div>
                <p className="text-xs text-primary leading-relaxed">
                  Real-world QA scenarios, optional voice input, one targeted
                  follow-up when needed, and a model answer with key takeaways.
                </p>
              </div>

              <button
                type="button"
                disabled={mode === "jd" && savedJds.length === 0}
                onClick={handleLaunchSession}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <span>Start Interview Session</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </aside>
          </div>
        </div>
      </div>
    );
  }

  // COMPLETE VIEW
  if (phase === "complete") {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-page p-4 sm:p-6 lg:p-8">
        <div className="max-w-3xl mx-auto bg-surface border border-subtle rounded-md p-6 space-y-5">
          <div>
            <h1 className="text-lg font-semibold text-primary">
              Session Complete
            </h1>
            <p className="text-sm text-secondary mt-1">
              Your practice ratings have been saved locally in your browser.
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
        </div>
      </div>
    );
  }

  // ACTIVE 3-PANE INTERVIEW SESSION
  const answeredIds = new Set(completedItems.map((c) => c.concept.concept_id));
  const activeSource = evaluation?.source_reference ?? currentConcept?.source;
  const showPdfSource =
    activeSource &&
    (activeSource.type === "user_pdf" || activeSource.page_number !== null);

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col">
      {/* Mobile / Tablet Question Switcher */}
      <div className="lg:hidden border-b border-subtle bg-page px-4 py-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleChangeSetup}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-subtle bg-surface text-xs font-medium text-primary cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Change Setup</span>
          </button>

          {ttsSupported && (
            <button
              type="button"
              onClick={handleToggleTts}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium cursor-pointer ${
                ttsEnabled
                  ? "border-accent text-accent bg-accent-tint"
                  : "border-subtle bg-surface text-secondary"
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

        <div className="flex items-center gap-2 overflow-x-auto overflow-y-hidden pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {queue.map((item, idx) => {
            const isCurrent = idx === currentIndex;
            const isDone = answeredIds.has(item.concept_id);
            return (
              <div
                key={item.concept_id}
                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded border font-mono text-xs ${
                  isCurrent
                    ? "border-accent bg-accent-tint text-accent font-semibold"
                    : isDone
                    ? "border-subtle bg-surface text-accent"
                    : "border-subtle bg-surface text-secondary"
                }`}
              >
                {isDone && <Check className="w-3 h-3" strokeWidth={2} />}
                <span>Q{idx + 1}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3-Pane Desktop Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[19%_39%_42%] lg:divide-x divide-subtle">
        {/* Left Pane: Session Questions */}
        <aside className="hidden lg:flex flex-col justify-between bg-page p-4">
          <div className="space-y-4">
            <button
              type="button"
              onClick={handleChangeSetup}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-primary transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Change Setup</span>
            </button>

            <div className="space-y-2">
              <div className="font-mono text-[11px] uppercase tracking-wider text-secondary px-1">
                Session Questions
              </div>
              <div className="space-y-1">
                {queue.map((item, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isDone = answeredIds.has(item.concept_id);
                  return (
                    <div
                      key={item.concept_id}
                      className={`px-3 py-2.5 rounded-r border-l-2 transition-colors ${
                        isCurrent
                          ? "bg-accent-tint border-accent"
                          : "border-transparent"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-xs ${
                            isCurrent
                              ? "text-accent font-semibold"
                              : "text-secondary"
                          }`}
                        >
                          Q{idx + 1}
                        </span>
                        {isDone && (
                          <Check
                            className="w-3.5 h-3.5 text-accent shrink-0"
                            strokeWidth={2}
                          />
                        )}
                      </div>
                      <div className="text-xs font-medium text-primary mt-0.5 line-clamp-2">
                        {item.title}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-subtle px-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-secondary">
              Scope
            </div>
            <div className="text-xs text-primary mt-0.5 truncate">
              {topicScopeLabel}
            </div>
          </div>
        </aside>

        {/* Middle Pane: Question & Candidate Answer */}
        <section className="bg-surface p-5 sm:p-6 lg:p-8 flex flex-col justify-between gap-6">
          {currentConcept && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="px-2 py-0.5 rounded border border-subtle bg-page text-primary">
                    {TOPIC_LABELS[currentConcept.topic]}
                  </span>
                  <span className="px-2 py-0.5 rounded border border-subtle bg-page text-secondary uppercase">
                    {currentConcept.difficulty === "easy"
                      ? "Core"
                      : currentConcept.difficulty === "medium"
                      ? "Intermediate"
                      : "Advanced"}
                  </span>
                </div>

                {ttsSupported && (
                  <button
                    type="button"
                    onClick={handleToggleTts}
                    className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition-colors cursor-pointer ${
                      ttsEnabled
                        ? "border-accent text-accent bg-accent-tint"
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

              {error && (
                <div className="p-3 rounded border border-missed/40 bg-page flex items-start gap-2 text-xs text-missed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Question Block */}
              <div className="space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                  Interviewer Question
                </div>
                {phase === "loading_question" ? (
                  <div className="flex items-center gap-2 text-sm text-secondary py-4">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Preparing scenario question...</span>
                  </div>
                ) : (
                  <h2 className="text-base sm:text-[17px] font-medium text-primary leading-relaxed whitespace-pre-wrap">
                    {question ||
                      "Could not load question. Check your API key in .env.local."}
                  </h2>
                )}
              </div>

              {/* Answer Input Area */}
              <div className="space-y-3 pt-2">
                <label className="block font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Your Answer
                </label>

                {phase === "answering" ? (
                  <>
                    <textarea
                      value={userAnswer}
                      onChange={(e) => setUserAnswer(e.target.value)}
                      rows={6}
                      placeholder="Explain your approach, trade-offs, and exact tools or methods..."
                      className="w-full rounded border border-subtle bg-page p-3.5 text-base sm:text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent leading-relaxed"
                    />
                    {isListening &&
                      activeField === "initial" &&
                      interimTranscript && (
                        <div className="font-mono text-xs text-secondary px-3 py-2 rounded bg-page border border-subtle">
                          Listening: {interimTranscript}
                        </div>
                      )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        {speechSupported && (
                          <button
                            type="button"
                            onClick={() => toggleMic("initial")}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded border text-xs font-medium transition-colors cursor-pointer ${
                              isListening && activeField === "initial"
                                ? "border-missed text-missed bg-missed/5"
                                : "border-subtle bg-surface text-primary hover:bg-page"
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
                                <span>Voice Input</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSkipQuestion}
                          className="px-3 py-2 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-secondary hover:text-primary transition-colors cursor-pointer"
                        >
                          Skip
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={!userAnswer.trim() || !question}
                        onClick={handleSubmitInitialAnswer}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <span>Submit Answer</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="p-3.5 rounded border border-subtle bg-page text-sm text-primary leading-relaxed whitespace-pre-wrap">
                    {userAnswer || "(No answer submitted)"}
                  </div>
                )}
              </div>

              {/* Follow-up Block */}
              {phase === "loading_followup" && (
                <div className="flex items-center gap-2 text-xs text-secondary pt-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Reviewing your answer for follow-up...</span>
                </div>
              )}

              {followupQuestion &&
                (phase === "followup_answering" ||
                  phase === "loading_evaluation" ||
                  phase === "evaluated") && (
                  <div className="pt-4 border-t border-subtle space-y-3">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                      Follow-up Question
                    </div>
                    <p className="text-sm font-medium text-primary leading-relaxed">
                      {followupQuestion}
                    </p>

                    {phase === "followup_answering" ? (
                      <>
                        <textarea
                          value={followupAnswer}
                          onChange={(e) => setFollowupAnswer(e.target.value)}
                          rows={4}
                          placeholder="Address the follow-up..."
                          className="w-full rounded border border-subtle bg-page p-3 text-base sm:text-sm text-primary placeholder:text-secondary focus:outline-none focus:border-accent"
                        />
                        {isListening &&
                          activeField === "followup" &&
                          interimTranscript && (
                            <div className="font-mono text-xs text-secondary px-3 py-2 rounded bg-page border border-subtle">
                              Listening: {interimTranscript}
                            </div>
                          )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {speechSupported && (
                              <button
                                type="button"
                                onClick={() => toggleMic("followup")}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium cursor-pointer ${
                                  isListening && activeField === "followup"
                                    ? "border-missed text-missed bg-missed/5"
                                    : "border-subtle bg-surface text-primary hover:bg-page"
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
                                    <span>Voice Input</span>
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={handleSubmitFollowup}
                              className="px-3 py-1.5 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-secondary hover:text-primary cursor-pointer"
                            >
                              Skip Follow-up
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={!followupAnswer.trim()}
                            onClick={handleSubmitFollowup}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium cursor-pointer disabled:opacity-45"
                          >
                            <span>Submit Follow-up</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="p-3 rounded border border-subtle bg-page text-sm text-primary whitespace-pre-wrap">
                        {followupAnswer || "(Skipped follow-up)"}
                      </div>
                    )}
                  </div>
                )}
            </div>
          )}
        </section>

        {/* Right Pane: Feedback & Explanation */}
        <section className="bg-surface p-5 sm:p-6 lg:p-8 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-subtle">
            <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
              Feedback &amp; Explanation
            </span>
            {phase === "evaluated" && evaluation && (
              <span
                className={`font-mono text-xs px-2.5 py-0.5 rounded border ${
                  evaluation.verdict === "Solid"
                    ? "text-solid border-solid/30 bg-solid/5"
                    : evaluation.verdict === "Partially Correct"
                    ? "text-shaky border-shaky/30 bg-shaky/5"
                    : "text-missed border-missed/30 bg-missed/5"
                }`}
              >
                {evaluation.verdict}
              </span>
            )}
          </div>

          {phase === "loading_evaluation" ? (
            <div className="flex items-center gap-2 text-sm text-secondary py-6">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Evaluating your answer...</span>
            </div>
          ) : phase === "evaluated" && evaluation ? (
            <div className="space-y-5">
              {/* What You Got Right / What to Improve */}
              <div className="grid grid-cols-1 gap-3">
                <div className="p-3.5 rounded border border-subtle bg-page space-y-1.5">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-solid">
                    What You Got Right
                  </div>
                  {evaluation.what_you_got_right.length > 0 ? (
                    <ul className="space-y-1 text-xs text-primary leading-relaxed">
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

                <div className="p-3.5 rounded border border-subtle bg-page space-y-1.5">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-missed">
                    What to Improve
                  </div>
                  {evaluation.what_was_missing.length > 0 ? (
                    <ul className="space-y-1 text-xs text-primary leading-relaxed">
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
                <div className="space-y-1.5">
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
                <div className="p-4 rounded-md border border-subtle bg-page space-y-2">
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
                <div className="space-y-1.5">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                    Key Takeaways
                  </div>
                  <ul className="space-y-1 text-xs text-primary leading-relaxed">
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

              {/* PDF Source Citation (no .md filenames) */}
              {showPdfSource && activeSource && (
                <div className="flex items-center gap-2 font-mono text-xs text-secondary bg-page px-3 py-2 rounded border border-subtle">
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Source: {activeSource.file_name}
                    {activeSource.page_number !== null
                      ? ` — Page ${activeSource.page_number}`
                      : ""}
                  </span>
                </div>
              )}

              {currentConcept?.freshness?.status === "outdated" &&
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

              {/* Confirm Rating & Advance */}
              <div className="pt-4 border-t border-subtle space-y-2.5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                  Rate Confidence &amp; Continue
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleConfirmRating("solid")}
                    className="px-3 py-2 rounded border border-solid/40 bg-surface hover:bg-solid/5 text-center text-xs font-semibold text-solid transition-colors cursor-pointer"
                  >
                    Solid
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmRating("shaky")}
                    className="px-3 py-2 rounded border border-shaky/40 bg-surface hover:bg-shaky/5 text-center text-xs font-semibold text-shaky transition-colors cursor-pointer"
                  >
                    Shaky
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmRating("missed")}
                    className="px-3 py-2 rounded border border-missed/40 bg-surface hover:bg-missed/5 text-center text-xs font-semibold text-missed transition-colors cursor-pointer"
                  >
                    Missed
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-primary">
                Submit your answer to view feedback
              </p>
              <p className="text-xs text-secondary max-w-xs mx-auto leading-relaxed">
                You will receive a breakdown of what you covered, missed edge
                cases, a plain-English concept explanation, and a model answer.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
