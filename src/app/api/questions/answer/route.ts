import { NextResponse } from "next/server";
import { generateJson } from "@/lib/llm";
import type { Concept, StudyAnswer } from "@/types/schema";

interface StudyAnswerRequest {
  concept: Pick<
    Concept,
    | "concept_id"
    | "topic"
    | "subtopic"
    | "title"
    | "difficulty"
    | "key_points"
    | "source"
  >;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as StudyAnswerRequest;
    const concept = body.concept;

    if (!concept || !concept.concept_id || !concept.title) {
      return NextResponse.json(
        { error: "Missing concept details." },
        { status: 400 }
      );
    }

    const result = await generateJson<StudyAnswer>({
      systemPrompt: `You are a Principal QA & SDET Interview Coach creating a high-signal study reference entry.
Given a QA concept and its key points, return strict JSON:
{
  "interview_question": "<a crisp, realistic way a senior interviewer would ask about this concept in 1-3 sentences>",
  "direct_answer": "<a well-structured, ready-to-speak sample answer that a confident mid-to-senior QA engineer would deliver>",
  "concept_explanation": "<a clear 1 to 2 paragraph plain-English breakdown of how it works and why it matters in real projects; include a short fenced code or SQL snippet when relevant>",
  "key_points": ["<point 1>", "<point 2>", "<point 3>"]
}

Rules:
- Keep prose practical, direct, and free of fluff.
- key_points must contain exactly 3 concise bullet points.`,
      userPrompt: `Topic: ${concept.topic}
Subtopic: ${concept.subtopic}
Concept: ${concept.title}
Difficulty: ${concept.difficulty}
Reference Key Points:
${(concept.key_points ?? []).map((p) => `- ${p}`).join("\n")}`,
      temperature: 0.3,
      maxTokens: 2560,
    });

    return NextResponse.json({
      interview_question: result.interview_question || concept.title,
      direct_answer: result.direct_answer || "",
      concept_explanation: result.concept_explanation || "",
      key_points: Array.isArray(result.key_points)
        ? result.key_points.slice(0, 3)
        : [],
    });
  } catch (error) {
    const rawMessage =
      error instanceof Error ? error.message : "Failed to generate answer.";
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
