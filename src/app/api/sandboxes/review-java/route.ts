import { NextResponse } from "next/server";
import { generateJson } from "@/lib/llm";
import type { JavaReviewResponse, JavaRunVerdict } from "@/lib/javaTypes";

interface ReviewJavaBody {
  title: string;
  scenario: string;
  userCode: string;
  overallVerdict: JavaRunVerdict;
  referenceSolution: string;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ReviewJavaBody;
    if (!body.userCode?.trim()) {
      return NextResponse.json(
        { error: "Java code is required for review." },
        { status: 400 }
      );
    }

    const review = await generateJson<JavaReviewResponse>({
      systemPrompt: `You are a Senior Java & SDET Interviewer reviewing a candidate's coding solution after it ran against test cases.
Do NOT include numeric scores or percentages.
Critique approach, edge cases, time/space complexity, and Java interview best practices.

Return strict JSON:
{
  "summary": "<1 concise sentence summarizing code quality>",
  "strengths": ["<1 to 2 strengths>"],
  "improvements": ["<1 to 3 concrete improvements or edge-case notes>"],
  "complexity": "<e.g. Time: O(n), Space: O(n)>"
}`,
      userPrompt: `Problem: ${body.title}
Scenario: ${body.scenario}
Compiler Test Verdict: ${body.overallVerdict}

Candidate Code:
${body.userCode}

Reference Solution:
${body.referenceSolution}`,
      temperature: 0.25,
      maxTokens: 2048,
    });

    return NextResponse.json({
      summary: review.summary || "Code review complete.",
      strengths: Array.isArray(review.strengths) ? review.strengths : [],
      improvements: Array.isArray(review.improvements)
        ? review.improvements
        : [],
      complexity: review.complexity || "",
    });
  } catch (error) {
    const raw =
      error instanceof Error ? error.message : "Failed to review Java code.";
    if (
      raw.includes("(429)") ||
      raw.toLowerCase().includes("rate limit") ||
      raw.toLowerCase().includes("quota")
    ) {
      return NextResponse.json(
        {
          error:
            "API rate limit reached. Please wait a few seconds and try again.",
        },
        { status: 429 }
      );
    }
    return NextResponse.json({ error: raw }, { status: 500 });
  }
}
