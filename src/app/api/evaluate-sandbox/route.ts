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
      timeSpentSeconds?: number;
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
        line_accuracy: "exact" | "partial" | "missed";
        score_summary: string;
        feedback: string;
      }>({
        systemPrompt: `You are a Senior SDET reviewing a candidate's bug-spotting exercise.
Compare the candidate's selected line numbers and explanation against the known bug lines and root cause.

Return strict JSON:
{
  "passed": <boolean: true if they identified the core root cause and a valid fix>,
  "line_accuracy": "exact" | "partial" | "missed",
  "score_summary": "<1 concise sentence verdict>",
  "feedback": "<2 sentences explaining what they got right or missed>"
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
      });

      return NextResponse.json(result);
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
      const { drill, userResponse, timeSpentSeconds } = body;
      if (!drill || !userResponse?.trim()) {
        return NextResponse.json(
          { error: "Drill and response are required." },
          { status: 400 }
        );
      }

      const result = await generateJson<{
        readiness_score: number;
        summary: string;
        covered_scenarios: string[];
        missed_edge_cases: string[];
        coaching_note: string;
      }>({
        systemPrompt: `You are a Principal QA Lead grading a 2-minute timed manual testing scenario drill.
Evaluate the candidate's test cases, edge cases, and triage thinking against the expected areas.

Return strict JSON:
{
  "readiness_score": <integer 0-100>,
  "summary": "<1 concise sentence summarizing coverage>",
  "covered_scenarios": ["<scenario or edge case the candidate covered>"],
  "missed_edge_cases": ["<important edge case or check they missed>"],
  "coaching_note": "<2 concise sentences of practical QA advice>"
}`,
        userPrompt: `Drill: ${drill.title} (${drill.category})
Time Spent: ${timeSpentSeconds ?? 0}s / ${drill.time_limit_seconds}s
Scenario:
${drill.scenario}

Expected Areas:
${drill.expected_areas.map((a) => `- ${a}`).join("\n")}

Candidate Response:
${userResponse}`,
        temperature: 0.25,
      });

      return NextResponse.json({
        readiness_score: Math.min(
          100,
          Math.max(0, Math.round(Number(result.readiness_score) || 0))
        ),
        summary: result.summary || "Drill evaluated.",
        covered_scenarios: Array.isArray(result.covered_scenarios)
          ? result.covered_scenarios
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
    const message =
      error instanceof Error ? error.message : "Sandbox evaluation failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
