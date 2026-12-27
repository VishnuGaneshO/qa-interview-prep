import type { JavaChallenge } from "@/lib/javaTypes";
import type {
  Concept,
  ConceptProgress,
  JdWeights,
  ManualDrill,
  ProgressMap,
  Rating,
  SavedJdAnalysis,
  SessionConfig,
  SqlChallenge,
  StudyAnswer,
  TopicId,
  TopicReadiness,
} from "@/types/schema";
import { TOPICS } from "@/types/schema";

export const PROGRESS_STORAGE_KEY = "qa_prep_progress_v1";
export const SESSION_STORAGE_KEY = "qa_prep_session_v1";
export const JD_STORAGE_KEY = "qa_prep_jd_v1";
export const DYNAMIC_CONCEPTS_STORAGE_KEY = "qa_prep_dynamic_concepts_v1";
export const STUDY_ANSWERS_STORAGE_KEY = "qa_study_answers_v1";
export const STUDY_BOOKMARKS_STORAGE_KEY = "qa_study_bookmarks_v1";
export const JD_ANALYSES_STORAGE_KEY = "qa_jd_analyses_v1";
export const GENERATED_SANDBOXES_STORAGE_KEY = "qa_generated_sandboxes_v1";
export const JAVA_GENERATED_STORAGE_KEY = "qw_java_generated_v1";

const COOLDOWN_HOURS: Record<Rating, number> = {
  solid: 24 * 7, // 7 days
  shaky: 24, // 1 day
  missed: 0, // immediate review eligible
};

export function loadProgress(): ProgressMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function saveProgress(progress: ProgressMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordConceptRating(
  conceptId: string,
  rating: Rating,
  scenarioSummary?: string
): ProgressMap {
  const progress = loadProgress();
  const existing = progress[conceptId];
  const now = new Date();
  const cooldownMs = COOLDOWN_HOURS[rating] * 60 * 60 * 1000;
  const cooldownUntil = new Date(now.getTime() + cooldownMs).toISOString();

  const scenarios = existing?.recent_scenarios ? [...existing.recent_scenarios] : [];
  if (scenarioSummary && scenarioSummary.trim()) {
    const trimmed = scenarioSummary.trim();
    if (!scenarios.includes(trimmed)) {
      scenarios.push(trimmed);
    }
  }

  const updated: ConceptProgress = {
    times_asked: (existing?.times_asked ?? 0) + 1,
    last_rating: rating,
    last_asked_at: now.toISOString(),
    cooldown_until: cooldownUntil,
    recent_scenarios: scenarios.slice(-5),
  };

  const nextProgress: ProgressMap = {
    ...progress,
    [conceptId]: updated,
  };
  saveProgress(nextProgress);
  return nextProgress;
}

export function clearProgress(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
}

export function loadDynamicConcepts(): Concept[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DYNAMIC_CONCEPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Concept[]) : [];
  } catch {
    return [];
  }
}

export function saveDynamicConcepts(concepts: Concept[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DYNAMIC_CONCEPTS_STORAGE_KEY,
      JSON.stringify(concepts)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function appendDynamicConcepts(newConcepts: Concept[]): Concept[] {
  const existing = loadDynamicConcepts();
  const byId = new Map<string, Concept>(
    existing.map((c) => [c.concept_id, c])
  );
  const seenTitles = new Set(
    existing.map((c) => c.title.toLowerCase().trim())
  );

  for (const c of newConcepts) {
    const normTitle = c.title.toLowerCase().trim();
    if (!byId.has(c.concept_id) && !seenTitles.has(normTitle)) {
      byId.set(c.concept_id, c);
      seenTitles.add(normTitle);
    }
  }

  const merged = Array.from(byId.values());
  saveDynamicConcepts(merged);
  return merged;
}

export function getAllConcepts(staticConcepts: Concept[]): Concept[] {
  const dynamic = loadDynamicConcepts();
  if (dynamic.length === 0) return staticConcepts;

  const byId = new Map<string, Concept>();
  for (const c of staticConcepts) {
    byId.set(c.concept_id, c);
  }
  for (const c of dynamic) {
    if (!byId.has(c.concept_id)) {
      byId.set(c.concept_id, c);
    }
  }
  return Array.from(byId.values());
}

export function loadStudyAnswers(): Record<string, StudyAnswer> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STUDY_ANSWERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, StudyAnswer>)
      : {};
  } catch {
    return {};
  }
}

export function saveStudyAnswer(
  conceptId: string,
  answer: StudyAnswer
): Record<string, StudyAnswer> {
  const existing = loadStudyAnswers();
  const next = { ...existing, [conceptId]: answer };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        STUDY_ANSWERS_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function loadStudyBookmarks(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STUDY_BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function toggleStudyBookmark(conceptId: string): string[] {
  const current = loadStudyBookmarks();
  const next = current.includes(conceptId)
    ? current.filter((id) => id !== conceptId)
    : [...current, conceptId];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        STUDY_BOOKMARKS_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function loadJdAnalyses(): SavedJdAnalysis[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(JD_ANALYSES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedJdAnalysis[]) : [];
  } catch {
    return [];
  }
}

export function saveJdAnalysis(item: SavedJdAnalysis): SavedJdAnalysis[] {
  const current = loadJdAnalyses().filter((x) => x.id !== item.id);
  const next = [item, ...current].slice(0, 20);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        JD_ANALYSES_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function deleteJdAnalysis(id: string): SavedJdAnalysis[] {
  const next = loadJdAnalyses().filter((x) => x.id !== id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        JD_ANALYSES_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export interface GeneratedSandboxesState {
  sql: SqlChallenge[];
  manual: ManualDrill[];
}

export function loadGeneratedSandboxes(): GeneratedSandboxesState {
  if (typeof window === "undefined") return { sql: [], manual: [] };
  try {
    const raw = window.localStorage.getItem(GENERATED_SANDBOXES_STORAGE_KEY);
    if (!raw) return { sql: [], manual: [] };
    const parsed = JSON.parse(raw) as Partial<GeneratedSandboxesState>;
    return {
      sql: Array.isArray(parsed.sql) ? parsed.sql : [],
      manual: Array.isArray(parsed.manual) ? parsed.manual : [],
    };
  } catch {
    return { sql: [], manual: [] };
  }
}

function saveGeneratedSandboxes(state: GeneratedSandboxesState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      GENERATED_SANDBOXES_STORAGE_KEY,
      JSON.stringify(state)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function appendGeneratedSqlChallenge(
  challenge: SqlChallenge
): SqlChallenge[] {
  const current = loadGeneratedSandboxes();
  const nextSql = [
    challenge,
    ...current.sql.filter((c) => c.id !== challenge.id),
  ];
  saveGeneratedSandboxes({ ...current, sql: nextSql });
  return nextSql;
}

export function appendGeneratedManualDrill(
  drill: ManualDrill
): ManualDrill[] {
  const current = loadGeneratedSandboxes();
  const nextManual = [
    drill,
    ...current.manual.filter((d) => d.id !== drill.id),
  ];
  saveGeneratedSandboxes({ ...current, manual: nextManual });
  return nextManual;
}

export function clearGeneratedSandboxes(mode?: "sql" | "manual"): void {
  if (typeof window === "undefined") return;
  if (!mode) {
    window.localStorage.removeItem(GENERATED_SANDBOXES_STORAGE_KEY);
    return;
  }
  const current = loadGeneratedSandboxes();
  saveGeneratedSandboxes({
    sql: mode === "sql" ? [] : current.sql,
    manual: mode === "manual" ? [] : current.manual,
  });
}

export function loadGeneratedJavaChallenges(): JavaChallenge[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(JAVA_GENERATED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as JavaChallenge[]) : [];
  } catch {
    return [];
  }
}

export function appendGeneratedJavaChallenge(
  challenge: JavaChallenge
): JavaChallenge[] {
  const current = loadGeneratedJavaChallenges();
  const next = [challenge, ...current.filter((c) => c.id !== challenge.id)];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        JAVA_GENERATED_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function clearGeneratedJavaChallenges(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(JAVA_GENERATED_STORAGE_KEY);
}

export function saveSessionConfig(config: SessionConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSessionConfig(): SessionConfig {
  const fallback: SessionConfig = {
    topicFilter: "all",
    selectedTopics: [],
    difficulty: "mixed",
    count: 5,
    mode: "standard",
    selectedJdId: null,
    jdContext: null,
    jdWeights: null,
    jdSummary: null,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SessionConfig>;
    return {
      topicFilter: parsed.topicFilter ?? "all",
      selectedTopics: Array.isArray(parsed.selectedTopics)
        ? parsed.selectedTopics
        : parsed.topicFilter && parsed.topicFilter !== "all"
        ? [parsed.topicFilter]
        : [],
      difficulty:
        parsed.difficulty === "mixed" ||
        parsed.difficulty === "core" ||
        parsed.difficulty === "advanced"
          ? parsed.difficulty
          : "mixed",
      count: parsed.count === 3 || parsed.count === 5 || parsed.count === 10 ? parsed.count : 5,
      mode: parsed.mode === "standard" || parsed.mode === "rapid" || parsed.mode === "jd" ? parsed.mode : "standard",
      selectedJdId: parsed.selectedJdId ?? null,
      jdContext: parsed.jdContext ?? null,
      jdWeights: parsed.jdWeights ?? null,
      jdSummary: parsed.jdSummary ?? null,
    };
  } catch {
    return fallback;
  }
}

export function saveJdState(weights: JdWeights | null, summary: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!weights) {
      window.localStorage.removeItem(JD_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      JD_STORAGE_KEY,
      JSON.stringify({ weights, summary })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadJdState(): { weights: JdWeights | null; summary: string | null } {
  if (typeof window === "undefined") return { weights: null, summary: null };
  try {
    const raw = window.localStorage.getItem(JD_STORAGE_KEY);
    if (!raw) return { weights: null, summary: null };
    const parsed = JSON.parse(raw) as { weights?: JdWeights; summary?: string };
    return {
      weights: parsed.weights ?? null,
      summary: parsed.summary ?? null,
    };
  } catch {
    return { weights: null, summary: null };
  }
}

export function computeTopicReadiness(
  concepts: Concept[],
  progress: ProgressMap
): Record<TopicId, TopicReadiness> {
  const result = {} as Record<TopicId, TopicReadiness>;

  for (const t of TOPICS) {
    result[t.id] = {
      topic: t.id,
      total: 0,
      unseen: 0,
      solid: 0,
      shaky: 0,
      missed: 0,
    };
  }

  for (const concept of concepts) {
    const entry = result[concept.topic];
    if (!entry) continue;
    entry.total += 1;
    const p = progress[concept.concept_id];
    if (!p) {
      entry.unseen += 1;
    } else if (p.last_rating === "solid") {
      entry.solid += 1;
    } else if (p.last_rating === "shaky") {
      entry.shaky += 1;
    } else {
      entry.missed += 1;
    }
  }

  return result;
}
