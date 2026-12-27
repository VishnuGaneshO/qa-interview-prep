import { NextResponse } from "next/server";
import { generateJson } from "@/lib/llm";
import {
  combineJavaSource,
  OnlineCompilerError,
  runJavaTests,
} from "@/lib/onlineCompiler";
import type {
  JavaOutputOutcome,
  JavaTestCase,
  JavaTestResult,
} from "@/lib/javaTypes";

interface CodingRunBody {
  mode: "coding";
  challengeId: string;
  userCode: string;
  methodHarness: string;
  tests: JavaTestCase[];
}

interface OutputRunBody {
  mode: "output";
  challengeId: string;
  prediction: JavaOutputOutcome;
  userOutput?: string;
  why?: string;
  actualOutcome: JavaOutputOutcome;
  expectedOutput: string;
  referenceSnippet?: string;
}

type RunJavaBody = CodingRunBody | OutputRunBody;

function normalizeOutput(val: string): string {
  return val
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as RunJavaBody;

    if (body.mode === "coding") {
      if (!body.userCode?.trim() || !body.methodHarness?.trim()) {
        return NextResponse.json(
          { error: "Java solution code and test harness are required." },
          { status: 400 }
        );
      }

      const tests = Array.isArray(body.tests) ? body.tests.slice(0, 5) : [];
      if (tests.length === 0) {
        return NextResponse.json(
          { error: "At least one test case is required." },
          { status: 400 }
        );
      }

      const combined = combineJavaSource(body.userCode, body.methodHarness);
      const summary = await runJavaTests(combined, tests);

      const mappedTests: JavaTestResult[] = tests.map((t, idx) => {
        const res = summary.results[idx];
        const isHidden = Boolean(t.hidden);
        return {
          label: t.label || (isHidden ? `Hidden Case ${idx + 1}` : `Case ${idx + 1}`),
          ...(isHidden
            ? {}
            : {
                input: t.input,
                expected: t.expected_output,
                actual: res?.actual ?? "",
              }),
          passed: Boolean(res?.passed),
          hidden: isHidden,
          error: res?.error ?? null,
        };
      });

      return NextResponse.json({
        compileError: summary.compileError,
        overallVerdict: summary.overallVerdict,
        tests: mappedTests,
        runtimeMs: summary.runtimeMs,
      });
    }

    if (body.mode === "output") {
      const { prediction, userOutput = "", why, actualOutcome, expectedOutput } =
        body;

      let correct = prediction === actualOutcome;
      if (correct && actualOutcome === "produces_output") {
        correct =
          normalizeOutput(userOutput) === normalizeOutput(expectedOutput);
      }

      let whyFeedback: string | null = null;
      if (why && why.trim().length > 0) {
        try {
          const ai = await generateJson<{ feedback: string }>({
            systemPrompt: `You are a Senior Java Mentor briefly reviewing a candidate's reasoning for a "Predict the Output" snippet.
The actual compiler/runtime outcome is authoritative. Return strict JSON:
{ "feedback": "<1 to 2 concise sentences praising accurate reasoning or clarifying the Java rule they missed>" }`,
            userPrompt: `Snippet:\n${body.referenceSnippet ?? ""}\n\nActual Outcome: ${actualOutcome}\nExpected Output: ${expectedOutput}\nCandidate Correct: ${correct}\nCandidate Reasoning: ${why.trim()}`,
            temperature: 0.2,
            maxTokens: 1024,
          });
          whyFeedback = ai.feedback || null;
        } catch {
          whyFeedback = null;
        }
      }

      return NextResponse.json({
        correct,
        actualOutcome,
        expectedOutput,
        whyFeedback,
      });
    }

    return NextResponse.json(
      { error: "Unsupported Java sandbox mode." },
      { status: 400 }
    );
  } catch (error) {
    if (error instanceof OnlineCompilerError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to run Java code.",
      },
      { status: 500 }
    );
  }
}
