import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFParse } from "pdf-parse";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const PDF_DIR = path.join(ROOT_DIR, "study-pdfs");
const CONCEPTS_PATH = path.join(ROOT_DIR, "data", "concepts.json");
const ENV_PATH = path.join(ROOT_DIR, ".env.local");

const VALID_TOPICS = new Set([
  "selenium_java",
  "playwright_js",
  "postman_api",
  "rest_assured",
  "jmeter",
  "sql_basics",
  "manual_testing",
]);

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

function parseRetryAfterMs(headerVal) {
  if (!headerVal) return null;
  const seconds = Number(headerVal);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.ceil(seconds * 1000);
  }
  const dateMs = Date.parse(headerVal);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

async function fetchWithRetry(url, options, maxRetries = 4) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, options);
      if ((res.status === 429 || res.status === 503) && attempt < maxRetries) {
        const retryAfterMs = parseRetryAfterMs(res.headers.get("retry-after"));
        const backoffMs =
          retryAfterMs ?? Math.min(30000, 2000 * Math.pow(2, attempt));
        console.warn(
          `HTTP ${res.status} received. Retrying in ${backoffMs}ms (attempt ${
            attempt + 1
          }/${maxRetries})...`
        );
        await sleep(backoffMs);
        continue;
      }
      return res;
    } catch (err) {
      if (attempt < maxRetries) {
        const backoffMs = Math.min(30000, 2000 * Math.pow(2, attempt));
        console.warn(
          `Network error (${
            err instanceof Error ? err.message : String(err)
          }). Retrying in ${backoffMs}ms (attempt ${
            attempt + 1
          }/${maxRetries})...`
        );
        await sleep(backoffMs);
        continue;
      }
      throw err;
    }
  }
  throw new Error("Exhausted retries.");
}

async function callLlmJson(systemPrompt, userPrompt) {
  const provider = getProvider();

  if (provider === "groq") {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("GROQ_API_KEY is missing in .env.local");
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
    return JSON.parse(stripCodeFences(text));
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is missing in .env.local");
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
  return JSON.parse(stripCodeFences(text));
}

function slugify(input) {
  return String(input || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function normalizeConcept(raw, fileName, todayIso) {
  if (!raw || typeof raw !== "object") return null;
  if (!VALID_TOPICS.has(raw.topic)) return null;
  if (!raw.title || !Array.isArray(raw.key_points) || raw.key_points.length === 0) {
    return null;
  }

  const conceptId = raw.concept_id
    ? slugify(raw.concept_id)
    : `${raw.topic.split("_")[0]}-${slugify(raw.title)}`;

  const difficulty =
    raw.difficulty === "easy" ||
    raw.difficulty === "medium" ||
    raw.difficulty === "hard"
      ? raw.difficulty
      : "medium";

  const pageNum =
    typeof raw.page_number === "number" && Number.isFinite(raw.page_number)
      ? raw.page_number
      : null;

  return {
    concept_id: conceptId,
    topic: raw.topic,
    subtopic: String(raw.subtopic || "General").trim(),
    title: String(raw.title).trim(),
    difficulty,
    is_core: Boolean(raw.is_core),
    key_points: raw.key_points
      .map((p) => String(p).trim())
      .filter(Boolean)
      .slice(0, 6),
    source: {
      type: "user_pdf",
      file_name: fileName,
      page_number: pageNum,
    },
    freshness: {
      status: "current",
      conflict_note: null,
      last_verified: todayIso,
    },
  };
}

async function extractConceptsFromBatch(fileName, pageBatch, todayIso) {
  const systemPrompt = `You are a QA & Test Automation curriculum extractor.
Extract high-signal interview concepts from the provided PDF page excerpts.
Map each concept ONLY to one of these 7 topic IDs:
- selenium_java
- playwright_js
- postman_api
- rest_assured
- jmeter
- sql_basics
- manual_testing

Return valid JSON:
{
  "concepts": [
    {
      "concept_id": "<kebab-case-unique-id>",
      "topic": "<one of the 7 topic IDs>",
      "subtopic": "<short subtopic>",
      "title": "<concise concept title>",
      "difficulty": "easy" | "medium" | "hard",
      "is_core": <boolean>,
      "key_points": ["<point 1>", "<point 2>", "<point 3>"],
      "page_number": <integer page number where this concept appears>
    }
  ]
}

Rules:
- Only extract concrete, testable QA/testing concepts. Skip table of contents, cover pages, or fluff.
- If no relevant QA concepts appear in these pages, return {"concepts": []}.`;

  const userPrompt = `File: ${fileName}\n\n${pageBatch
    .map((p) => `--- PAGE ${p.num} ---\n${p.text.slice(0, 3500)}`)
    .join("\n\n")}`;

  const result = await callLlmJson(systemPrompt, userPrompt);
  const list = Array.isArray(result?.concepts) ? result.concepts : [];
  return list
    .map((item) => normalizeConcept(item, fileName, todayIso))
    .filter(Boolean);
}

async function main() {
  loadEnvLocal();

  if (!fs.existsSync(PDF_DIR)) {
    fs.mkdirSync(PDF_DIR, { recursive: true });
    console.log(`Created ${PDF_DIR}. Place .pdf study files there and re-run.`);
    return;
  }

  const pdfFiles = fs
    .readdirSync(PDF_DIR)
    .filter((f) => f.toLowerCase().endsWith(".pdf"));

  if (pdfFiles.length === 0) {
    console.log(`No .pdf files found in ${PDF_DIR}. Nothing to ingest.`);
    return;
  }

  let existingConcepts = [];
  if (fs.existsSync(CONCEPTS_PATH)) {
    existingConcepts = JSON.parse(fs.readFileSync(CONCEPTS_PATH, "utf8"));
  }

  const conceptMap = new Map(
    existingConcepts.map((c) => [c.concept_id, c])
  );
  const todayIso = new Date().toISOString().slice(0, 10);
  let addedCount = 0;

  for (const fileName of pdfFiles) {
    const filePath = path.join(PDF_DIR, fileName);
    console.log(`Processing ${fileName}...`);

    const buffer = fs.readFileSync(filePath);
    const parser = new PDFParse({ data: buffer });

    try {
      const textResult = await parser.getText();
      const nonEmptyPages = (textResult.pages || []).filter(
        (p) => p.text && p.text.trim().length >= 50
      );

      const BATCH_SIZE = 3;
      const BATCH_DELAY_MS = 6000;
      fs.mkdirSync(path.dirname(CONCEPTS_PATH), { recursive: true });

      for (let i = 0; i < nonEmptyPages.length; i += BATCH_SIZE) {
        if (i > 0) {
          await sleep(BATCH_DELAY_MS);
        }
        const batch = nonEmptyPages.slice(i, i + BATCH_SIZE);
        const extracted = await extractConceptsFromBatch(
          fileName,
          batch,
          todayIso
        );
        let batchAdded = 0;
        for (const concept of extracted) {
          if (!conceptMap.has(concept.concept_id)) {
            conceptMap.set(concept.concept_id, concept);
            addedCount++;
            batchAdded++;
          }
        }
        const merged = Array.from(conceptMap.values());
        fs.writeFileSync(CONCEPTS_PATH, JSON.stringify(merged, null, 2) + "\n");
        console.log(
          `  Saved batch ${Math.floor(i / BATCH_SIZE) + 1} (${batchAdded} new, ${merged.length} total).`
        );
      }
    } finally {
      await parser.destroy();
    }
  }

  const merged = Array.from(conceptMap.values());
  console.log(
    `Ingestion complete. Added ${addedCount} new concepts. Total concepts: ${merged.length}.`
  );
}

main().catch((err) => {
  console.error("PDF ingestion failed:", err);
  process.exit(1);
});
