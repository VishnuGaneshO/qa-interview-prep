export type LlmProvider = "gemini" | "groq";

export interface LlmOptions {
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
}

function getProvider(): LlmProvider {
  const configured = process.env.LLM_PROVIDER?.toLowerCase().trim();
  if (configured === "groq") return "groq";
  if (configured === "gemini") return "gemini";
  if (process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY) return "groq";
  return "gemini";
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

async function callGemini({
  systemPrompt,
  userPrompt,
  jsonMode = false,
  temperature = 0.4,
}: LlmOptions): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in .env.local");
  }

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body: Record<string, unknown> = {
    system_instruction: {
      parts: [{ text: systemPrompt }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature,
      ...(jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("Gemini API returned an empty response");
  }
  return text;
}

async function callGroq({
  systemPrompt,
  userPrompt,
  jsonMode = false,
  temperature = 0.4,
  maxTokens = 3072,
}: LlmOptions): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured in .env.local");
  }

  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  const isGptOss =
    model === "openai/gpt-oss-120b" || model === "openai/gpt-oss-20b";
  const url = "https://api.groq.com/openai/v1/chat/completions";

  const body: Record<string, unknown> = {
    model,
    temperature,
    max_completion_tokens: Math.max(2048, maxTokens),
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
    ...(isGptOss
      ? {
          reasoning_effort: "low",
          ...(jsonMode ? { reasoning_format: "hidden" } : {}),
        }
      : {}),
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const text = data.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error("Groq API returned an empty response");
  }
  return text;
}

export async function generateText(options: LlmOptions): Promise<string> {
  const provider = getProvider();
  if (provider === "groq") {
    return callGroq(options);
  }
  return callGemini(options);
}

export async function generateJson<T>(options: LlmOptions): Promise<T> {
  const raw = await generateText({ ...options, jsonMode: true });
  const cleaned = stripCodeFences(raw);
  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    throw new Error(
      `Failed to parse LLM JSON output: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}
