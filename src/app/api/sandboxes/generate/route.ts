import { NextResponse } from "next/server";
import { generateJson } from "@/lib/llm";
import type {
  JavaCategory,
  JavaCodingChallenge,
  JavaDifficulty,
  JavaOutputChallenge,
  JavaOutputOutcome,
} from "@/lib/javaTypes";
import {
  combineJavaSource,
  runJavaCode,
  runJavaTests,
} from "@/lib/onlineCompiler";
import type { ManualDrill, SqlChallenge } from "@/types/schema";

type UiDifficulty = "Core" | "Intermediate" | "Advanced";

interface GenerateSandboxRequest {
  mode: "sql" | "manual" | "java-coding" | "java-output";
  difficulty?: UiDifficulty;
  existingTitles?: string[];
  sqlSchema?: string;
}

const DIFFICULTY_MAP: Record<UiDifficulty, "easy" | "medium" | "hard"> = {
  Core: "easy",
  Intermediate: "medium",
  Advanced: "hard",
};

interface RawSqlResponse {
  title: string;
  scenario: string;
  tasks: string[];
  expected_result: string;
  hint: string;
  solution_sql: string;
  solution_explanation: string;
  order_by_matters?: boolean;
}

interface RawManualResponse {
  category: string;
  title: string;
  scenario: string;
  tasks: string[];
  expected_result: string;
  key_edge_cases: string[];
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as GenerateSandboxRequest;
    const {
      mode,
      difficulty = "Intermediate",
      existingTitles = [],
      sqlSchema = "",
    } = body;

    const mappedDifficulty = DIFFICULTY_MAP[difficulty] ?? "medium";
    const existingList = existingTitles.length
      ? existingTitles.map((t) => `- ${t}`).join("\n")
      : "None";

    if (mode === "sql") {
      if (!sqlSchema.trim()) {
        return NextResponse.json(
          { error: "SQL schema context is required." },
          { status: 400 }
        );
      }

      const generated = await generateJson<RawSqlResponse>({
        systemPrompt: `You are a Principal QA & Data Validation Lead designing a SQLite query challenge for an in-browser SQLite (sql.js) runner.
Use ONLY the tables, columns, and sample data provided in the schema below.
Use strictly valid SQLite SELECT syntax only (no ILIKE, TOP, RIGHT JOIN, FULL OUTER JOIN, or MySQL/Postgres-only functions).
Do NOT duplicate any existing challenge titles listed below.

Difficulty guidance (${difficulty}):
- Core: single JOIN, basic WHERE filtering, or simple aggregation.
- Intermediate: LEFT JOIN for missing/orphan records, GROUP BY + HAVING duplicates, or multi-table joins.
- Advanced: subqueries, CASE WHEN, CTEs, or SQLite window functions (ROW_NUMBER, RANK, etc.).

Return strict JSON:
{
  "title": "<crisp, human-readable title>",
  "scenario": "<1 to 2 plain-English sentences explaining the real-world QA data validation scenario>",
  "tasks": ["<bullet 1>", "<bullet 2>"],
  "expected_result": "<clear description of exact columns and sorting expected>",
  "hint": "<1 short nudge without giving away the full query>",
  "solution_sql": "<a working SQLite SELECT query verified against the provided schema>",
  "solution_explanation": "<2 to 3 sentences explaining why the query works>",
  "order_by_matters": <boolean>
}`,
        userPrompt: `Requested Difficulty: ${difficulty}

Active SQLite Schema & Sample Data:
${sqlSchema}

Existing Challenge Titles (DO NOT REPEAT):
${existingList}`,
        temperature: 0.55,
        maxTokens: 2048,
      });

      const challenge: SqlChallenge = {
        id: `sql-gen-${Date.now().toString(36)}`,
        title: generated.title || "Custom QA SQL Validation",
        difficulty: mappedDifficulty,
        scenario:
          generated.scenario ||
          "Validate data integrity across the retail order tables.",
        tasks: Array.isArray(generated.tasks)
          ? generated.tasks.slice(0, 3)
          : ["Write a SQLite SELECT query to satisfy the expected output."],
        expected_result:
          generated.expected_result ||
          "Return the matching rows and columns.",
        hint: generated.hint || "Check the JOIN keys and WHERE/HAVING filters.",
        starterSql: "-- Write your SQLite query below\nSELECT ",
        solutionSql: generated.solution_sql,
        solutionNote: generated.solution_explanation || "",
        orderByMatters: Boolean(generated.order_by_matters),
      };

      return NextResponse.json({ challenge });
    }

    if (mode === "manual") {
      const generated = await generateJson<RawManualResponse>({
        systemPrompt: `You are a Principal QA Lead creating a realistic manual testing scenario drill.
Pick a practical QA feature (for example: POS refund flow, payment gateway timeout, multi-device session expiry, cart promo stacking, bulk CSV import, password reset throttling, or API webhook retries).
Do NOT duplicate any existing drill titles listed below.

Return strict JSON:
{
  "category": "<short QA category, e.g. Boundary Value Analysis, Concurrency & State, Security & Auth>",
  "title": "<crisp feature title>",
  "scenario": "<1 to 2 plain-English sentences describing the feature and business rules>",
  "tasks": ["<bullet 1>", "<bullet 2>"],
  "expected_result": "<what strong QA coverage should include: functional, negative, boundary, state/concurrency, or security checks>",
  "key_edge_cases": ["<edge case 1>", "<edge case 2>", "<edge case 3>", "<edge case 4>", "<edge case 5>"]
}`,
        userPrompt: `Requested Difficulty: ${difficulty}

Existing Drill Titles (DO NOT REPEAT):
${existingList}`,
        temperature: 0.65,
        maxTokens: 2048,
      });

      const drill: ManualDrill = {
        id: `drill-gen-${Date.now().toString(36)}`,
        category: generated.category || "Functional & Edge-Case Testing",
        title: generated.title || "Custom Manual QA Drill",
        difficulty: mappedDifficulty,
        time_limit_seconds: 120,
        scenario:
          generated.scenario ||
          "Design test cases for this feature and its edge cases.",
        tasks: Array.isArray(generated.tasks)
          ? generated.tasks.slice(0, 3)
          : ["List happy-path, boundary, and negative test scenarios."],
        expected_result:
          generated.expected_result ||
          "Cover functional, boundary, negative, and state/security checks.",
        expected_areas: Array.isArray(generated.key_edge_cases)
          ? generated.key_edge_cases.slice(0, 6)
          : [],
      };

      return NextResponse.json({ drill });
    }

    if (mode === "java-output") {
      const generated = await generateJson<{
        title: string;
        category: JavaCategory;
        code: string;
        actualOutcome: JavaOutputOutcome;
        expectedOutput: string;
        hint: string;
        executionTrace: string[];
        explanation: string;
      }>({
        systemPrompt: `You are a Principal Java Interviewer creating a "Predict the Output" Java challenge.
Write a crisp 8-18 line single-file Java snippet (with public class Main as the entry class) testing subtle Java semantics (static vs instance, inheritance/overriding/hiding, String Pool, try-catch-finally, pass-by-value, or compile/runtime edge cases).
Do NOT duplicate any existing titles listed below.

Return strict JSON:
{
  "title": "<crisp title>",
  "category": "Static & Memory" | "OOP & Inheritance" | "Interfaces & Abstract" | "String Pool" | "Exceptions",
  "code": "<complete Java source with public class Main>",
  "actualOutcome": "produces_output" | "compile_error" | "runtime_exception",
  "expectedOutput": "<exact stdout or compiler/runtime error summary>",
  "hint": "<1 short hint>",
  "executionTrace": ["<step 1>", "<step 2>", "<step 3>"],
  "explanation": "<2 concise sentences explaining why>"
}`,
        userPrompt: `Requested Difficulty: ${difficulty}

Existing Titles (DO NOT REPEAT):
${existingList}`,
        temperature: 0.6,
        maxTokens: 2048,
      });

      let actualOutcome: JavaOutputOutcome = generated.actualOutcome;
      let expectedOutput = generated.expectedOutput || "";

      // Verify against real OpenJDK 25 compiler when configured
      if (process.env.ONLINECOMPILER_API_KEY?.trim()) {
        try {
          const run = await runJavaCode(generated.code);
          const statusLower = run.status.toLowerCase();
          if (
            statusLower.includes("compile") ||
            (run.exit_code !== 0 && run.error.includes("error:"))
          ) {
            actualOutcome = "compile_error";
            expectedOutput = run.error.trim();
          } else if (
            run.exit_code !== 0 ||
            (run.error && run.error.includes("Exception"))
          ) {
            actualOutcome = "runtime_exception";
            expectedOutput = run.error.trim();
          } else {
            actualOutcome = "produces_output";
            expectedOutput = run.output.trim();
          }
        } catch {
          // Keep LLM fallback if compiler is temporarily unreachable
        }
      }

      const challenge: JavaOutputChallenge = {
        id: `java-out-gen-${Date.now().toString(36)}`,
        type: "output",
        title: generated.title || "Java Output Prediction",
        difficulty: difficulty as JavaDifficulty,
        category: generated.category || "Static & Memory",
        code: generated.code,
        actualOutcome,
        expectedOutput,
        hint: generated.hint || "Trace execution line by line from main.",
        executionTrace: Array.isArray(generated.executionTrace)
          ? generated.executionTrace.slice(0, 5)
          : [],
        explanation: generated.explanation || "",
      };

      return NextResponse.json({ challenge });
    }

    if (mode === "java-coding") {
      const hasCompiler = Boolean(process.env.ONLINECOMPILER_API_KEY?.trim());
      let lastChallenge: JavaCodingChallenge | null = null;

      for (let attempt = 0; attempt < 2; attempt++) {
        const generated = await generateJson<{
          title: string;
          category: JavaCategory;
          scenario: string;
          constraints: string[];
          methodSignature: string;
          starterCode: string;
          mainHarness: string;
          tests: Array<{
            label: string;
            input: string;
            expected_output: string;
            hidden?: boolean;
          }>;
          hint: string;
          referenceSolution: string;
        }>({
          systemPrompt: `You are a Principal Java & SDET Interviewer creating a Java coding challenge.
Design a fresh problem with a clean "public class Solution" stub, a "public class Main" stdin-reading test harness that calls Solution.<method>(...), 3 visible sample tests + 1 hidden edge case, and an imperative referenceSolution.
Do NOT duplicate any existing titles listed below.

Return strict JSON:
{
  "title": "<crisp problem title>",
  "category": "Strings" | "Arrays" | "Numbers" | "Sorting & Searching" | "Collections",
  "scenario": "<1-2 plain-English sentences>",
  "constraints": ["<constraint 1>", "<constraint 2>"],
  "methodSignature": "<e.g. public static int solve(String s)>",
  "starterCode": "<public class Solution { ... }>",
  "mainHarness": "<import java.util.*; public class Main { public static void main(String[] args) { ... } }>",
  "tests": [
    { "label": "Sample 1", "input": "...", "expected_output": "..." },
    { "label": "Sample 2", "input": "...", "expected_output": "..." },
    { "label": "Sample 3", "input": "...", "expected_output": "..." },
    { "label": "Edge Case", "input": "...", "expected_output": "...", "hidden": true }
  ],
  "hint": "<1 short nudge>",
  "referenceSolution": "<working public class Solution { ... }>"
}`,
          userPrompt: `Requested Difficulty: ${difficulty}

Existing Titles (DO NOT REPEAT):
${existingList}`,
          temperature: 0.55,
          maxTokens: 3072,
        });

        const candidate: JavaCodingChallenge = {
          id: `java-code-gen-${Date.now().toString(36)}`,
          type: "coding",
          title: generated.title || "Java Coding Challenge",
          difficulty: difficulty as JavaDifficulty,
          category: generated.category || "Arrays",
          scenario: generated.scenario || "Solve the problem in Solution.",
          constraints: Array.isArray(generated.constraints)
            ? generated.constraints.slice(0, 4)
            : [],
          methodSignature: generated.methodSignature || "public static void solve()",
          starterCode: generated.starterCode,
          mainHarness: generated.mainHarness,
          tests: Array.isArray(generated.tests)
            ? generated.tests.slice(0, 5)
            : [],
          hint: generated.hint || "Consider edge cases and time complexity.",
          referenceSolution: generated.referenceSolution,
        };

        lastChallenge = candidate;

        if (!hasCompiler || candidate.tests.length === 0) {
          return NextResponse.json({ challenge: candidate });
        }

        try {
          const combined = combineJavaSource(
            candidate.referenceSolution,
            candidate.mainHarness
          );
          const check = await runJavaTests(combined, candidate.tests);
          if (check.overallVerdict === "All Checks Passed") {
            return NextResponse.json({ challenge: candidate });
          }
        } catch {
          // Retry on next attempt or return fallback
        }
      }

      if (lastChallenge) {
        return NextResponse.json({ challenge: lastChallenge });
      }
    }

    return NextResponse.json(
      { error: "Unsupported sandbox generation mode." },
      { status: 400 }
    );
  } catch (error) {
    const rawMessage =
      error instanceof Error ? error.message : "Failed to generate task.";
    const isRateLimit =
      rawMessage.includes("(429)") ||
      rawMessage.toLowerCase().includes("rate limit") ||
      rawMessage.toLowerCase().includes("quota");

    if (isRateLimit) {
      return NextResponse.json(
        {
          error:
            "API rate limit reached. Please wait a few seconds and try again.",
        },
        { status: 429 }
      );
    }

    return NextResponse.json({ error: rawMessage }, { status: 500 });
  }
}
