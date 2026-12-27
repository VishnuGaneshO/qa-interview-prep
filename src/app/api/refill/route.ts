import { NextResponse } from "next/server";
import { generateJson } from "@/lib/llm";
import { TOPICS, TOPIC_LABELS, type Concept, type TopicId } from "@/types/schema";

const VALID_TOPIC_IDS = new Set<TopicId>(TOPICS.map((t) => t.id));

interface RefillRequestBody {
  topic: TopicId;
  existingTitles?: string[];
  count?: number;
}

interface RawRefillConcept {
  concept_id?: string;
  subtopic?: string;
  title?: string;
  difficulty?: string;
  is_core?: boolean;
  key_points?: string[];
  source_url?: string;
}

interface TavilyResult {
  title?: string;
  url?: string;
  content?: string;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function extractDomain(rawUrl?: string): string {
  if (!rawUrl) return "web-trend";
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return rawUrl.slice(0, 80);
  }
}

async function searchTavilyTopic(topicLabel: string): Promise<TavilyResult[]> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return [];

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query: `${topicLabel} 2026 QA interview questions scenarios best practices`,
        search_depth: "basic",
        max_results: 4,
      }),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: TavilyResult[] };
    return Array.isArray(data.results) ? data.results : [];
  } catch {
    return [];
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as RefillRequestBody;
    const { topic, existingTitles = [], count = 5 } = body;

    if (!topic || !VALID_TOPIC_IDS.has(topic)) {
      return NextResponse.json(
        { error: "Invalid or missing topic." },
        { status: 400 }
      );
    }

    const targetCount = Math.min(Math.max(Number(count) || 5, 1), 10);
    const topicLabel = TOPIC_LABELS[topic];
    const webResults = await searchTavilyTopic(topicLabel);

    const webContext =
      webResults.length > 0
        ? `\nRecent web context:\n${JSON.stringify(
            webResults.map((r) => ({
              title: r.title,
              url: r.url,
              snippet: (r.content || "").slice(0, 500),
            })),
            null,
            2
          )}`
        : "";

    const existingContext =
      existingTitles.length > 0
        ? existingTitles.map((t) => `- ${t}`).join("\n")
        : "None";

    const parsed = await generateJson<{ concepts?: RawRefillConcept[] }>({
      systemPrompt: `You are a Principal QA & Test Automation Interview Designer.
Generate exactly ${targetCount} fresh, high-signal, non-duplicate interview concepts for topic "${topic}" (${topicLabel}).
Do NOT repeat or closely paraphrase any of the existing concept titles listed below.

Return strict JSON:
{
  "concepts": [
    {
      "concept_id": "<kebab-case-unique-id>",
      "subtopic": "<short subtopic>",
      "title": "<concise concept title>",
      "difficulty": "easy" | "medium" | "hard",
      "is_core": <boolean>,
      "key_points": ["<point 1>", "<point 2>", "<point 3>", "<point 4>"],
      "source_url": "<optional url from web context or empty string>"
    }
  ]
}`,
      userPrompt: `Topic: ${topic} (${topicLabel})
Requested count: ${targetCount}

Existing Titles (DO NOT DUPLICATE):
${existingContext}${webContext}`,
      temperature: 0.6,
    });

    const todayIso = new Date().toISOString().slice(0, 10);
    const seenTitleSet = new Set(
      existingTitles.map((t) => t.toLowerCase().trim())
    );
    const fallbackDomain = webResults[0]?.url
      ? extractDomain(webResults[0].url)
      : "llm-trend-refill";

    const concepts: Concept[] = [];
    for (const raw of parsed.concepts ?? []) {
      if (!raw.title || !Array.isArray(raw.key_points) || raw.key_points.length === 0) {
        continue;
      }
      const normTitle = raw.title.toLowerCase().trim();
      if (seenTitleSet.has(normTitle)) continue;
      seenTitleSet.add(normTitle);

      const difficulty =
        raw.difficulty === "easy" ||
        raw.difficulty === "medium" ||
        raw.difficulty === "hard"
          ? raw.difficulty
          : "medium";

      const baseSlug = raw.concept_id
        ? slugify(raw.concept_id)
        : `${topic.split("_")[0]}-${slugify(raw.title)}`;

      concepts.push({
        concept_id: `${baseSlug}-${Date.now().toString(36).slice(-4)}`,
        topic,
        subtopic: String(raw.subtopic || "Practical Scenarios").trim(),
        title: String(raw.title).trim(),
        difficulty,
        is_core: Boolean(raw.is_core),
        key_points: raw.key_points
          .map((p) => String(p).trim())
          .filter(Boolean)
          .slice(0, 6),
        source: {
          type: "web_trend",
          file_name: raw.source_url
            ? extractDomain(raw.source_url)
            : fallbackDomain,
          page_number: null,
        },
        freshness: {
          status: "current",
          conflict_note: null,
          last_verified: todayIso,
        },
      });
    }

    return NextResponse.json({ concepts: concepts.slice(0, targetCount) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to refill concepts.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
