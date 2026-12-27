import { NextResponse } from "next/server";
import { generateJson } from "@/lib/llm";
import type { BugChallenge, BugTopicId, ManualDrill } from "@/types/schema";

type SandboxRequest =
  | {
      mode: "grade_bug";
      challenge: BugChallenge;
      selectedLines: number[];
      userExplanation: string;
    }
  | {
      mode: "generate_bug";
      topic: BugTopicId;
      existingTitles?: string[];
    }
  | {
      mode: "grade_manual";
      drill: ManualDrill;
      userResponse: string;
    };

const BUG_TOPIC_META: Record<BugTopicId, { label: string; language: string }> = {
  selenium_java: { label: "Selenium with Java", language: "java" },
  playwright_js: { label: "Playwright with JavaScript", language: "javascript" },
  rest_assured: { label: "Rest Assured (Java)", language: "java" },
  jmeter: { label: "Apache JMeter (XML/Groovy)", language: "groovy" },
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as SandboxRequest;

    if (body.mode === "grade_bug") {
      const { challenge, selectedLines, userExplanation } = body;
      if (!challenge || !userExplanation?.trim()) {
        return NextResponse.json(
          { error: "Challenge and explanation are required." },
          { status: 400 }
        );
      }

      const result = await generateJson<{
        passed: boolean;
        verdict: "Solid" | "Partially Correct" | "Needs Work";
        what_you_caught: string[];
        what_you_missed: string[];
        feedback: string;
      }>({
        systemPrompt: `You are a Senior SDET reviewing a candidate's bug-spotting exercise.
Compare the candidate's selected line numbers and explanation against the known bug lines and root cause.
Do NOT include numeric scores or percentages.

Return strict JSON:
{
  "passed": <boolean: true if they identified the core root cause and a valid fix>,
  "verdict": "Solid" | "Partially Correct" | "Needs Work",
  "what_you_caught": ["<1 to 3 concise points they identified accurately>"],
  "what_you_missed": ["<concise points or line details they missed>"],
  "feedback": "<2 concise sentences of practical coaching>"
}`,
        userPrompt: `Challenge: ${challenge.title} (${challenge.topic})
Known Bug Lines: ${JSON.stringify(challenge.bug_lines)}
Known Root Cause: ${challenge.explanation}

Code:
${challenge.code}

Candidate Selected Lines: ${JSON.stringify(selectedLines)}
Candidate Explanation:
${userExplanation}`,
        temperature: 0.2,
        maxTokens: 2048,
      });

      return NextResponse.json({
        passed: Boolean(result.passed),
        verdict: result.verdict || (result.passed ? "Solid" : "Needs Work"),
        what_you_caught: Array.isArray(result.what_you_caught)
          ? result.what_you_caught
          : [],
        what_you_missed: Array.isArray(result.what_you_missed)
          ? result.what_you_missed
          : [],
        feedback: result.feedback || "",
      });
    }

    if (body.mode === "generate_bug") {
      const topic: BugTopicId =
        body.topic && body.topic in BUG_TOPIC_META
          ? body.topic
          : "playwright_js";
      const meta = BUG_TOPIC_META[topic];
      const existingList = body.existingTitles?.length
        ? body.existingTitles.map((t) => `- ${t}`).join("\n")
        : "None";

      const generated = await generateJson<{
        title: string;
        difficulty: "easy" | "medium" | "hard";
        scenario: string;
        tasks: string[];
        expected_result: string;
        hint: string;
        code: string;
        bug_lines: number[];
        explanation: string;
        fixed_code: string;
      }>({
        systemPrompt: `You are a Senior SDET creating a realistic "Spot the Bug" QA automation challenge for ${meta.label}.
Write a concise 5-10 line code snippet containing ONE realistic, subtle QA automation bug (flaky wait, race condition, wrong assertion, thread-safety bug, JMeter correlation/config bug, etc.).
Do NOT duplicate any existing titles listed below.

Return strict JSON:
{
  "title": "<short descriptive title>",
  "difficulty": "easy" | "medium" | "hard",
  "scenario": "<1-2 plain-English sentences describing the real-world QA failure>",
  "tasks": ["<task 1>", "<task 2>"],
  "expected_result": "<1 concise sentence describing what the fixed test should actually verify>",
  "hint": "<1 concise hint without giving away the entire fix>",
  "code": "<5-10 lines of code separated by \\n>",
  "bug_lines": [<1-indexed integer line numbers where the bug is>],
  "explanation": "<2-3 sentences explaining the root cause and fix>",
  "fixed_code": "<the corrected code snippet separated by \\n>"
}`,
        userPrompt: `Topic: ${topic} (${meta.label})
Language: ${meta.language}
Existing Titles (DO NOT REPEAT):
${existingList}`,
        temperature: 0.65,
        maxTokens: 2048,
      });

      const challenge: BugChallenge = {
        id: `bug-gen-${Date.now().toString(36)}`,
        topic,
        title: generated.title || `${meta.label} Bug Challenge`,
        difficulty:
          generated.difficulty === "easy" ||
          generated.difficulty === "medium" ||
          generated.difficulty === "hard"
            ? generated.difficulty
            : "medium",
        language: meta.language,
        scenario: generated.scenario || "A test fails intermittently in CI.",
        tasks: Array.isArray(generated.tasks)
          ? generated.tasks.slice(0, 3)
          : ["Identify the buggy line(s) and explain the fix."],
        expected_result:
          generated.expected_result ||
          "The test should execute reliably without flakiness.",
        hint: generated.hint || "Inspect async handling and shared state.",
        code: generated.code,
        bug_lines: Array.isArray(generated.bug_lines)
          ? generated.bug_lines
          : [1],
        explanation: generated.explanation,
        fixed_code: generated.fixed_code,
      };

      return NextResponse.json({ challenge });
    }

    if (body.mode === "grade_manual") {
      const { drill, userResponse } = body;
      if (!drill || !userResponse?.trim()) {
        return NextResponse.json(
          { error: "Drill and response are required." },
          { status: 400 }
        );
      }

      const result = await generateJson<{
        verdict: "Solid" | "Partially Correct" | "Needs Work";
        summary: string;
        well_covered: string[];
        missed_edge_cases: Array<{ category: string; example_case: string }>;
        coaching_note: string;
      }>({
        systemPrompt: `You are a Principal QA Lead grading a manual testing scenario drill.
Evaluate the candidate's test cases, edge cases, and triage thinking against the expected areas.
Do NOT include numeric scores or percentages.

Return strict JSON:
{
  "verdict": "Solid" | "Partially Correct" | "Needs Work",
  "summary": "<1 concise sentence summarizing coverage>",
  "well_covered": ["<test scenario or area the candidate covered well>"],
  "missed_edge_cases": [
    {
      "category": "Negative Path" | "Boundary Value" | "Concurrency / State" | "Security",
      "example_case": "<concise example test case they missed>"
    }
  ],
  "coaching_note": "<2 concise sentences of practical QA advice>"
}`,
        userPrompt: `Drill: ${drill.title} (${drill.category})
Scenario:
${drill.scenario}

Expected Areas:
${drill.expected_areas.map((a) => `- ${a}`).join("\n")}

Candidate Response:
${userResponse}`,
        temperature: 0.25,
        maxTokens: 2048,
      });

      return NextResponse.json({
        verdict: result.verdict || "Partially Correct",
        summary: result.summary || "Drill evaluated.",
        well_covered: Array.isArray(result.well_covered)
          ? result.well_covered
          : [],
        missed_edge_cases: Array.isArray(result.missed_edge_cases)
          ? result.missed_edge_cases
          : [],
        coaching_note: result.coaching_note || "",
      });
    }

    return NextResponse.json(
      { error: "Unsupported sandbox evaluation mode." },
      { status: 400 }
    );
  } catch (error) {
    const rawMessage =
      error instanceof Error ? error.message : "Sandbox evaluation failed.";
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
