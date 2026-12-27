import { NextResponse } from "next/server";
import { generateJson } from "@/lib/llm";
import type { JdBreakdown, JdQaItem } from "@/types/schema";

interface JdAnalysisRequest {
  jdText?: string;
  questionCount?: number;
  roleLabel?: string;
}

interface FirstBatchResponse {
  breakdown: JdBreakdown;
  questions: JdQaItem[];
}

interface SubsequentBatchResponse {
  questions: JdQaItem[];
}

function normalizeQaItem(raw: Partial<JdQaItem>): JdQaItem | null {
  if (!raw || !raw.question?.trim()) return null;
  return {
    question: raw.question.trim(),
    category: raw.category?.trim() || "QA Engineering",
    why_asked: raw.why_asked?.trim() || "",
    model_answer: raw.model_answer?.trim() || "",
    concept_explanation: raw.concept_explanation?.trim() || "",
    key_takeaways: Array.isArray(raw.key_takeaways)
      ? raw.key_takeaways
          .map((t) => String(t).trim())
          .filter(Boolean)
          .slice(0, 3)
      : [],
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as JdAnalysisRequest;
    const jdText = body.jdText?.trim() || "";
    const roleLabel = body.roleLabel?.trim();
    const rawCount = Number(body.questionCount);
    const totalCount = Number.isFinite(rawCount)
      ? Math.min(20, Math.max(3, Math.round(rawCount)))
      : 5;

    if (jdText.length < 30) {
      return NextResponse.json(
        { error: "Please paste a job description (at least 30 characters)." },
        { status: 400 }
      );
    }

    const firstBatchSize = Math.min(5, totalCount);
    const truncatedJd = jdText.slice(0, 10000);

    const firstResult = await generateJson<FirstBatchResponse>({
      systemPrompt: `You are a Principal QA & SDET Hiring Lead analyzing a job description and preparing a candidate with targeted interview questions.

Return strict JSON:
{
  "breakdown": {
    "role_title": "<inferred role title>",
    "seniority_level": "<e.g. Junior, Mid-Level, Senior, Staff>",
    "summary": "<2 concise sentences summarizing the role's testing scope and expectations>",
    "core_skills": ["<skill 1>", "<skill 2>", "..."],
    "tools_and_stack": ["<tool/framework 1>", "<tool/framework 2>", "..."],
    "focus_areas": ["<3 to 5 prioritized interview areas for this JD>"]
  },
  "questions": [
    {
      "question": "<realistic, concrete interview question tied directly to the JD>",
      "category": "<short skill/topic tag, e.g. Core Java, Playwright, Selenium Java, API Testing, SQL, CI/CD, Test Strategy>",
      "why_asked": "<1 concise sentence explaining why this JD makes this question likely>",
      "model_answer": "<clear, ready-to-speak sample answer a strong QA/SDET candidate would give; include a short fenced code or SQL snippet when relevant>",
      "concept_explanation": "<1 to 2 paragraph plain-English breakdown of the underlying concept so the candidate deeply understands how it works and why it matters>",
      "key_takeaways": ["<takeaway 1>", "<takeaway 2>", "<takeaway 3>"]
    }
  ]
}

Rules:
- Generate exactly ${firstBatchSize} distinct questions in "questions".
- Do not include numeric scores or percentages.`,
      userPrompt: `${
        roleLabel ? `Optional Role Label: ${roleLabel}\n\n` : ""
      }Job Description:\n${truncatedJd}`,
      temperature: 0.35,
      maxTokens: 4096,
    });

    const breakdown: JdBreakdown = {
      role_title:
        firstResult.breakdown?.role_title || roleLabel || "QA / SDET Engineer",
      seniority_level:
        firstResult.breakdown?.seniority_level || "Mid-to-Senior",
      summary: firstResult.breakdown?.summary || "",
      core_skills: Array.isArray(firstResult.breakdown?.core_skills)
        ? firstResult.breakdown.core_skills.slice(0, 10)
        : [],
      tools_and_stack: Array.isArray(firstResult.breakdown?.tools_and_stack)
        ? firstResult.breakdown.tools_and_stack.slice(0, 12)
        : [],
      focus_areas: Array.isArray(firstResult.breakdown?.focus_areas)
        ? firstResult.breakdown.focus_areas.slice(0, 5)
        : [],
    };

    const allQuestions: JdQaItem[] = [];
    const seenQuestions = new Set<string>();

    for (const raw of firstResult.questions ?? []) {
      const normalized = normalizeQaItem(raw);
      if (normalized) {
        const key = normalized.question.toLowerCase();
        if (!seenQuestions.has(key)) {
          seenQuestions.add(key);
          allQuestions.push(normalized);
        }
      }
    }

    // Batched generation for remaining questions when totalCount > 5
    let guard = 0;
    while (allQuestions.length < totalCount && guard < 5) {
      guard++;
      const remaining = totalCount - allQuestions.length;
      const batchSize = Math.min(5, remaining);
      const previousList = allQuestions
        .map((q, idx) => `${idx + 1}. [${q.category}] ${q.question}`)
        .join("\n");

      const nextBatch = await generateJson<SubsequentBatchResponse>({
        systemPrompt: `You are a Principal QA & SDET Hiring Lead generating additional targeted interview Q&As for a job description.
Generate exactly ${batchSize} NEW, distinct interview questions that do NOT repeat or overlap with any previously generated questions below. Cover different skills, edge cases, or focus areas from the JD.

Return strict JSON:
{
  "questions": [
    {
      "question": "<realistic, concrete interview question tied directly to the JD>",
      "category": "<short skill/topic tag>",
      "why_asked": "<1 concise sentence explaining why this JD makes this question likely>",
      "model_answer": "<clear, ready-to-speak sample answer; include a short fenced code or SQL snippet when relevant>",
      "concept_explanation": "<1 to 2 paragraph plain-English breakdown of the underlying concept>",
      "key_takeaways": ["<takeaway 1>", "<takeaway 2>", "<takeaway 3>"]
    }
  ]
}`,
        userPrompt: `Role: ${breakdown.role_title} (${breakdown.seniority_level})
Focus Areas: ${breakdown.focus_areas.join(", ")}

Job Description:
${truncatedJd}

Previously Generated Questions (DO NOT REPEAT OR CLOSELY PARAPHRASE):
${previousList}`,
        temperature: 0.45,
        maxTokens: 4096,
      });

      let addedThisBatch = 0;
      for (const raw of nextBatch.questions ?? []) {
        if (allQuestions.length >= totalCount) break;
        const normalized = normalizeQaItem(raw);
        if (normalized) {
          const key = normalized.question.toLowerCase();
          if (!seenQuestions.has(key)) {
            seenQuestions.add(key);
            allQuestions.push(normalized);
            addedThisBatch++;
          }
        }
      }

      if (addedThisBatch === 0) break;
    }

    return NextResponse.json({
      breakdown,
      questions: allQuestions.slice(0, totalCount),
    });
  } catch (error) {
    const rawMessage =
      error instanceof Error ? error.message : "Failed to analyze job description.";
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
