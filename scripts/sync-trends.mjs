import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const CONCEPTS_PATH = path.join(ROOT_DIR, "data", "concepts.json");
const SYNC_META_PATH = path.join(ROOT_DIR, "data", "sync-meta.json");
const ENV_PATH = path.join(ROOT_DIR, ".env.local");

const TOPICS = [
  {
    id: "selenium_java",
    query: "Selenium WebDriver Java 4 2026 interview questions deprecations best practices",
  },
  {
    id: "playwright_js",
    query: "Playwright JavaScript TypeScript 2026 interview questions features best practices",
  },
  {
    id: "postman_api",
    query: "Postman API testing Newman 2026 interview questions deprecations best practices",
  },
  {
    id: "rest_assured",
    query: "Rest Assured Java API automation 2026 interview questions best practices",
  },
  {
    id: "jmeter",
    query: "Apache JMeter performance load testing 2026 interview questions best practices",
  },
  {
    id: "sql_basics",
    query: "SQL queries JOINs GROUP BY QA testing 2026 interview questions",
  },
  {
    id: "manual_testing",
    query: "Manual QA software testing techniques bug triage 2026 interview questions",
  },
];

function loadEnvLocal() {
  if (!fs.existsSync(ENV_PATH)) return;
  const content = fs.readFileSync(ENV_PATH, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function stripCodeFences(raw) {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function getProvider() {
  const configured = process.env.LLM_PROVIDER?.toLowerCase().trim();
  if (configured === "groq") return "groq";
  if (configured === "gemini") return "gemini";
  if (process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY) return "groq";
  return "gemini";
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, options, retries = 1) {
  const res = await fetch(url, options);
  if (res.status === 429 && retries > 0) {
    console.warn("Rate limit (429) hit. Waiting 3s before retrying...");
    await sleep(3000);
    return fetchWithRetry(url, options, retries - 1);
  }
  return res;
}

async function searchTavily(query, apiKey) {
  const res = await fetchWithRetry("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: "basic",
      max_results: 5,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Tavily error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return Array.isArray(data?.results) ? data.results : [];
}

async function callLlmJson(systemPrompt, userPrompt) {
  const provider = getProvider();

  if (provider === "groq") {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("GROQ_API_KEY is not configured.");
    const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
    const isGptOss =
      model === "openai/gpt-oss-120b" || model === "openai/gpt-oss-20b";
    const res = await fetchWithRetry(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_completion_tokens: 2048,
          response_format: { type: "json_object" },
          ...(isGptOss
            ? { reasoning_effort: "low", reasoning_format: "hidden" }
            : {}),
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      }
    );
    if (!res.ok) {
      throw new Error(`Groq API error (${res.status}): ${await res.text()}`);
    }
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error("Empty response from Groq.");
    return JSON.parse(stripCodeFences(text));
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetchWithRetry(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API error (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Empty response from Gemini.");
  return JSON.parse(stripCodeFences(text));
}

function slugify(input) {
  return String(input || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function extractDomain(rawUrl) {
  if (!rawUrl) return "web-trend";
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return String(rawUrl).slice(0, 80);
  }
}

function normalizeNewConcept(raw, topicId, fallbackSource, todayIso) {
  if (!raw || typeof raw !== "object") return null;
  if (!raw.title || !Array.isArray(raw.key_points) || raw.key_points.length === 0) {
    return null;
  }

  const conceptId = raw.concept_id
    ? slugify(raw.concept_id)
    : `${topicId.split("_")[0]}-${slugify(raw.title)}`;

  const difficulty =
    raw.difficulty === "easy" ||
    raw.difficulty === "medium" ||
    raw.difficulty === "hard"
      ? raw.difficulty
      : "medium";

  return {
    concept_id: conceptId,
    topic: topicId,
    subtopic: String(raw.subtopic || "Industry Trends").trim(),
    title: String(raw.title).trim(),
    difficulty,
    is_core: Boolean(raw.is_core),
    key_points: raw.key_points
      .map((p) => String(p).trim())
      .filter(Boolean)
      .slice(0, 6),
    source: {
      type: "web_trend",
      file_name: extractDomain(raw.source_url || raw.file_name || fallbackSource),
      page_number: null,
    },
    freshness: {
      status: "current",
      conflict_note: null,
      last_verified: todayIso,
    },
  };
}

async function analyzeTopicTrends(topicId, searchResults, existingTopicConcepts, todayIso) {
  const systemPrompt = `You are a Principal QA & Test Automation Curriculum Maintainer.
Given recent 2026 web search results for topic "${topicId}" and the existing concepts in our bank, do two things:
1. "new_concepts": Extract up to 3 genuinely new, high-signal interview concepts from the web results that do NOT duplicate any existing concept title or ID.
2. "outdated_flags": Check the existing "user_pdf" or "seed" concepts against the web results. If any existing concept relies on deprecated APIs, legacy patterns, or outdated practices (e.g., Selenium 3 DesiredCapabilities instead of Selenium 4 Options, deprecated JMeter/Playwright/Postman patterns), flag its exact "concept_id" with a concise 1-sentence "conflict_note".

Return strict JSON:
{
  "new_concepts": [
    {
      "concept_id": "<kebab-case-id>",
      "subtopic": "<short subtopic>",
      "title": "<concise concept title>",
      "difficulty": "easy" | "medium" | "hard",
      "is_core": <boolean>,
      "key_points": ["<point 1>", "<point 2>", "<point 3>"],
      "source_url": "<url from search results>"
    }
  ],
  "outdated_flags": [
    {
      "concept_id": "<existing concept_id>",
      "conflict_note": "<1 concise sentence explaining what changed>"
    }
  ]
}`;

  const existingSummary = existingTopicConcepts.map((c) => ({
    concept_id: c.concept_id,
    title: c.title,
    source_type: c.source?.type,
    key_points: c.key_points,
  }));

  const webSummary = searchResults.map((r) => ({
    title: r.title,
    url: r.url,
    content: String(r.content || "").slice(0, 800),
  }));

  const userPrompt = `Existing concepts for ${topicId}:
${JSON.stringify(existingSummary, null, 2)}

Recent web search results:
${JSON.stringify(webSummary, null, 2)}`;

  const parsed = await callLlmJson(systemPrompt, userPrompt);
  const fallbackSource = searchResults[0]?.url || "web-trend";

  const newConcepts = (Array.isArray(parsed?.new_concepts) ? parsed.new_concepts : [])
    .slice(0, 3)
    .map((item) => normalizeNewConcept(item, topicId, fallbackSource, todayIso))
    .filter(Boolean);

  const outdatedFlags = (
    Array.isArray(parsed?.outdated_flags) ? parsed.outdated_flags : []
  ).filter(
    (f) =>
      f &&
      typeof f.concept_id === "string" &&
      typeof f.conflict_note === "string" &&
      f.conflict_note.trim().length > 0
  );

  return { newConcepts, outdatedFlags };
}

async function main() {
  loadEnvLocal();

  const tavilyKey = process.env.TAVILY_API_KEY;
  if (!tavilyKey) {
    console.warn(
      "TAVILY_API_KEY is not configured. Skipping web trend sync gracefully."
    );
    return;
  }

  let concepts = [];
  if (fs.existsSync(CONCEPTS_PATH)) {
    concepts = JSON.parse(fs.readFileSync(CONCEPTS_PATH, "utf8"));
  }

  const conceptById = new Map(concepts.map((c) => [c.concept_id, c]));
  const seenTitles = new Set(
    concepts.map((c) => c.title.toLowerCase().trim())
  );
  const todayIso = new Date().toISOString().slice(0, 10);

  let addedCount = 0;
  let flaggedCount = 0;

  for (const topic of TOPICS) {
    console.log(`Syncing trends for ${topic.id}...`);
    try {
      const results = await searchTavily(topic.query, tavilyKey);
      if (results.length === 0) {
        console.log(`  No search results for ${topic.id}; skipping.`);
        continue;
      }

      const existingTopicConcepts = concepts.filter(
        (c) => c.topic === topic.id
      );

      const { newConcepts, outdatedFlags } = await analyzeTopicTrends(
        topic.id,
        results,
        existingTopicConcepts,
        todayIso
      );

      for (const c of newConcepts) {
        const normTitle = c.title.toLowerCase().trim();
        if (!conceptById.has(c.concept_id) && !seenTitles.has(normTitle)) {
          conceptById.set(c.concept_id, c);
          seenTitles.add(normTitle);
          concepts.push(c);
          addedCount++;
        }
      }

      for (const flag of outdatedFlags) {
        const target = conceptById.get(flag.concept_id);
        if (
          target &&
          (target.source?.type === "user_pdf" || target.source?.type === "seed")
        ) {
          if (target.freshness?.status !== "outdated") {
            flaggedCount++;
          }
          target.freshness = {
            status: "outdated",
            conflict_note: flag.conflict_note.trim(),
            last_verified: todayIso,
          };
        }
      }

      // Mark non-outdated concepts in this topic as verified today
      for (const c of existingTopicConcepts) {
        if (c.freshness && c.freshness.status !== "outdated") {
          c.freshness.last_verified = todayIso;
        }
      }
    } catch (err) {
      console.error(
        `  Error syncing ${topic.id}:`,
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  fs.mkdirSync(path.dirname(CONCEPTS_PATH), { recursive: true });
  fs.writeFileSync(CONCEPTS_PATH, JSON.stringify(concepts, null, 2) + "\n");

  const meta = {
    last_synced_at: new Date().toISOString(),
    added_count: addedCount,
    flagged_count: flaggedCount,
  };
  fs.writeFileSync(SYNC_META_PATH, JSON.stringify(meta, null, 2) + "\n");

  console.log(
    `Trend sync complete. Added: ${addedCount}, Flagged outdated: ${flaggedCount}. Total concepts: ${concepts.length}.`
  );
}

main().catch((err) => {
  console.error("sync-trends failed:", err);
  process.exit(1);
});
