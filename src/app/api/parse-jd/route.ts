import { NextResponse } from "next/server";
import { generateJson } from "@/lib/llm";
import { TOPICS, type JdWeights, type TopicId } from "@/types/schema";

interface ParseJdResponse {
  weights: Partial<Record<TopicId, number>>;
  summary: string;
  extracted_skills: string[];
}

const VALID_TOPIC_IDS = new Set<TopicId>(TOPICS.map((t) => t.id));

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { jdText?: string };
    const jdText = body.jdText?.trim();

    if (!jdText || jdText.length < 20) {
      return NextResponse.json(
        { error: "Please paste a job description (at least 20 characters)." },
        { status: 400 }
      );
    }

    const topicList = TOPICS.map((t) => `- ${t.id}: ${t.label}`).join("\n");

    const result = await generateJson<ParseJdResponse>({
      systemPrompt: `You are a technical QA & SDET recruiter analyzer.
Given a Job Description, map the required skills onto these exact 7 topic IDs:
${topicList}

Return valid JSON with:
{
  "weights": { "<topic_id>": <integer percentage 0-100> },
  "summary": "<1 concise sentence summarizing the role's QA focus>",
  "extracted_skills": ["<short skill/tool>", ...]
}

Rules:
- Only include topic IDs from the 7 listed above.
- Weights for included topics must be positive integers that sum to 100.
- If a topic is not mentioned or implied in the JD, omit it or set it to 0.`,
      userPrompt: jdText.slice(0, 8000),
      temperature: 0.2,
    });

    const sanitized: JdWeights = {};
    let total = 0;

    if (result.weights && typeof result.weights === "object") {
      for (const [key, val] of Object.entries(result.weights)) {
        if (VALID_TOPIC_IDS.has(key as TopicId) && typeof val === "number" && val > 0) {
          sanitized[key as TopicId] = Math.round(val);
          total += Math.round(val);
        }
      }
    }

    // Normalize weights to sum to 100 if non-empty
    if (total > 0 && total !== 100) {
      const entries = Object.entries(sanitized) as [TopicId, number][];
      let running = 0;
      entries.forEach(([topic, weight], idx) => {
        if (idx === entries.length - 1) {
          sanitized[topic] = Math.max(1, 100 - running);
        } else {
          const scaled = Math.max(1, Math.round((weight / total) * 100));
          sanitized[topic] = scaled;
          running += scaled;
        }
      });
    }

    return NextResponse.json({
      weights: sanitized,
      summary: result.summary || "Targeted QA interview session based on job description.",
      extracted_skills: Array.isArray(result.extracted_skills)
        ? result.extracted_skills.slice(0, 12)
        : [],
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to parse job description.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
