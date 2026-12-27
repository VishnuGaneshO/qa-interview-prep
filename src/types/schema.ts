export type TopicId =
  | "selenium_java"
  | "playwright_js"
  | "postman_api"
  | "rest_assured"
  | "jmeter"
  | "sql_basics"
  | "manual_testing";

export interface TopicMeta {
  id: TopicId;
  label: string;
  shortLabel: string;
}

export const TOPICS: TopicMeta[] = [
  { id: "selenium_java", label: "Selenium with Java", shortLabel: "Selenium" },
  { id: "playwright_js", label: "Playwright with JS", shortLabel: "Playwright" },
  { id: "postman_api", label: "API Testing (Postman)", shortLabel: "Postman" },
  { id: "rest_assured", label: "Rest Assured", shortLabel: "Rest Assured" },
  { id: "jmeter", label: "Apache JMeter", shortLabel: "JMeter" },
  { id: "sql_basics", label: "SQL up to JOINs", shortLabel: "SQL" },
  { id: "manual_testing", label: "Manual Testing", shortLabel: "Manual QA" },
];

export const TOPIC_LABELS: Record<TopicId, string> = Object.fromEntries(
  TOPICS.map((t) => [t.id, t.label])
) as Record<TopicId, string>;

export interface Concept {
  concept_id: string;
  topic: TopicId;
  subtopic: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  is_core: boolean;
  key_points: string[];
  source: {
    type: "user_pdf" | "seed" | "web_trend";
    file_name: string;
    page_number: number | null;
  };
  freshness: {
    status: "current" | "outdated";
    conflict_note: string | null;
    last_verified: string;
  };
}

export type Rating = "solid" | "shaky" | "missed";

export interface ConceptProgress {
  times_asked: number;
  last_rating: Rating;
  last_asked_at: string;
  cooldown_until: string;
  recent_scenarios: string[];
}

export type ProgressMap = Record<string, ConceptProgress>;

export type SessionMode = "standard" | "rapid" | "jd";

export type SessionDifficulty = "mixed" | "core" | "advanced";

export type JdWeights = Partial<Record<TopicId, number>>;

export interface InterviewJdContext {
  role_title: string;
  seniority_level: string;
  core_skills: string[];
  tools_and_stack: string[];
  focus_areas: string[];
}

export interface SessionConfig {
  topicFilter?: TopicId | "all";
  selectedTopics: TopicId[];
  difficulty: SessionDifficulty;
  count: 3 | 5 | 10;
  mode: SessionMode;
  selectedJdId?: string | null;
  jdContext?: InterviewJdContext | null;
  jdWeights?: JdWeights | null;
  jdSummary?: string | null;
}

export interface TopicReadiness {
  topic: TopicId;
  total: number;
  unseen: number;
  solid: number;
  shaky: number;
  missed: number;
}

export type InterviewMode = "ask" | "followup" | "evaluate";

export type EvaluationVerdict = "Solid" | "Partially Correct" | "Needs Work";

export interface InterviewEvaluation {
  verdict: EvaluationVerdict;
  accuracy_rating: Rating;
  what_you_got_right: string[];
  what_was_missing: string[];
  concept_explanation: string;
  model_answer: string;
  key_takeaways: string[];
  source_reference?: Concept["source"];
}

export interface SyncMeta {
  last_synced_at: string | null;
  added_count: number;
  flagged_count: number;
}

export type BugTopicId =
  | "selenium_java"
  | "playwright_js"
  | "rest_assured"
  | "jmeter";

export interface BugChallenge {
  id: string;
  topic: BugTopicId;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  language: string;
  scenario: string;
  tasks: string[];
  expected_result: string;
  hint: string;
  code: string;
  bug_lines: number[];
  explanation: string;
  fixed_code: string;
}

export interface ManualDrill {
  id: string;
  category: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  time_limit_seconds: number;
  scenario: string;
  tasks: string[];
  expected_result: string;
  expected_areas: string[];
}

export interface SqlChallenge {
  id: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  scenario: string;
  tasks: string[];
  expected_result: string;
  hint: string;
  starterSql: string;
  solutionSql: string;
  solutionNote: string;
  orderByMatters?: boolean;
}

export interface StudyAnswer {
  interview_question: string;
  direct_answer: string;
  concept_explanation: string;
  key_points: string[];
}

export interface JdBreakdown {
  role_title: string;
  seniority_level: string;
  summary: string;
  core_skills: string[];
  tools_and_stack: string[];
  focus_areas: string[];
}

export interface JdQaItem {
  question: string;
  category: string;
  why_asked: string;
  model_answer: string;
  concept_explanation: string;
  key_takeaways: string[];
}

export interface SavedJdAnalysis {
  id: string;
  label: string;
  created_at: string;
  question_count: number;
  breakdown: JdBreakdown;
  questions: JdQaItem[];
}
