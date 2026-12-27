export type JavaDifficulty = "Core" | "Intermediate" | "Advanced";

export type JavaCategory =
  | "Strings"
  | "Arrays"
  | "Numbers"
  | "Sorting & Searching"
  | "Collections"
  | "Static & Memory"
  | "OOP & Inheritance"
  | "Interfaces & Abstract"
  | "String Pool"
  | "Exceptions";

export interface JavaTestCase {
  label: string;
  input: string;
  expected_output: string;
  hidden?: boolean;
}

export interface JavaCodingChallenge {
  id: string;
  type: "coding";
  title: string;
  difficulty: JavaDifficulty;
  category: JavaCategory;
  scenario: string;
  constraints: string[];
  methodSignature: string;
  starterCode: string;
  mainHarness: string;
  tests: JavaTestCase[];
  hint: string;
  referenceSolution: string;
  streamsAlternative?: string;
}

export type JavaOutputOutcome =
  | "produces_output"
  | "compile_error"
  | "runtime_exception";

export interface JavaOutputChallenge {
  id: string;
  type: "output";
  title: string;
  difficulty: JavaDifficulty;
  category: JavaCategory;
  code: string;
  actualOutcome: JavaOutputOutcome;
  expectedOutput: string;
  hint: string;
  executionTrace: string[];
  explanation: string;
}

export type JavaChallenge = JavaCodingChallenge | JavaOutputChallenge;

export type JavaRunVerdict =
  | "All Checks Passed"
  | "Some Cases Failed"
  | "Compile Error"
  | "Runtime Error"
  | "Time Limit Exceeded";

export interface JavaTestResult {
  label: string;
  input?: string;
  expected?: string;
  actual?: string;
  passed: boolean;
  hidden: boolean;
  error?: string | null;
}

export interface JavaCodingRunResponse {
  compileError: string | null;
  overallVerdict: JavaRunVerdict;
  tests: JavaTestResult[];
  runtimeMs?: number | null;
}

export interface JavaOutputCheckResponse {
  correct: boolean;
  actualOutcome: JavaOutputOutcome;
  expectedOutput: string;
  whyFeedback?: string | null;
}

export interface JavaReviewResponse {
  summary: string;
  strengths: string[];
  improvements: string[];
  complexity: string;
}
