import type { JavaRunVerdict } from "@/lib/javaTypes";

const BASE_URL = "https://api.onlinecompiler.io";
const JAVA_COMPILER = "openjdk-25";

export class OnlineCompilerError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
  }
}

function getApiKey(): string {
  const key = process.env.ONLINECOMPILER_API_KEY?.trim();
  if (!key) {
    throw new OnlineCompilerError(
      "ONLINECOMPILER_API_KEY is not configured. Add it to .env.local to compile and run Java code.",
      503
    );
  }
  return key;
}

export function combineJavaSource(userCode: string, mainHarness: string): string {
  const importRegex = /^\s*import\s+[^;]+;\s*$/gm;
  const imports = new Set<string>();

  const extractImports = (src: string) => {
    const matches = src.match(importRegex) ?? [];
    for (const m of matches) {
      imports.add(m.trim());
    }
    return src.replace(importRegex, "").trim();
  };

  const cleanHarness = extractImports(mainHarness);
  let cleanUser = extractImports(userCode);

  // Strip `public` from `public class Solution` so `public class Main` can sit first in Java 25 source launcher
  cleanUser = cleanUser.replace(/\bpublic\s+class\s+Solution\b/g, "class Solution");

  const importBlock = Array.from(imports).join("\n");
  return `${importBlock ? `${importBlock}\n\n` : ""}${cleanHarness}\n\n${cleanUser}\n`;
}

export interface RunCodeSyncResult {
  output: string;
  error: string;
  status: string;
  exit_code: number;
  time: number | null;
  truncated: boolean;
}

export async function runJavaCode(
  code: string,
  input = ""
): Promise<RunCodeSyncResult> {
  const apiKey = getApiKey();

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/api/run-code-sync/`, {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        compiler: JAVA_COMPILER,
        code,
        input,
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    throw new OnlineCompilerError(
      err instanceof Error && err.name === "TimeoutError"
        ? "Java compiler request timed out. Please try again."
        : "Unable to reach Java compiler service. Please try again.",
      504
    );
  }

  if (res.status === 429) {
    throw new OnlineCompilerError(
      "Java compiler rate limit reached. Please wait a few seconds and try again.",
      429
    );
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new OnlineCompilerError(
      `Java compiler error (${res.status}): ${errText}`,
      res.status >= 500 ? 502 : res.status
    );
  }

  const data = (await res.json()) as Partial<RunCodeSyncResult>;
  return {
    output: data.output ?? "",
    error: data.error ?? "",
    status: data.status ?? "unknown",
    exit_code: typeof data.exit_code === "number" ? data.exit_code : 0,
    time: typeof data.time === "number" ? data.time : null,
    truncated: Boolean(data.truncated),
  };
}

export interface RawTestSpec {
  input: string;
  expected_output: string;
  hidden?: boolean;
}

export interface NormalizedTestItem {
  passed: boolean;
  actual: string;
  error: string | null;
}

export interface RunTestsSummary {
  compileError: string | null;
  overallVerdict: JavaRunVerdict;
  results: NormalizedTestItem[];
  runtimeMs: number | null;
}

export async function runJavaTests(
  code: string,
  tests: RawTestSpec[]
): Promise<RunTestsSummary> {
  const apiKey = getApiKey();
  const cappedTests = tests.slice(0, 5);

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/api/run-tests/`, {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        compiler: JAVA_COMPILER,
        code,
        checker: "trim",
        tests: cappedTests.map((t) => ({
          input: t.input,
          expected_output: t.expected_output,
        })),
      }),
      signal: AbortSignal.timeout(25000),
    });
  } catch (err) {
    throw new OnlineCompilerError(
      err instanceof Error && err.name === "TimeoutError"
        ? "Java test runner timed out. Please try again."
        : "Unable to reach Java test runner. Please try again.",
      504
    );
  }

  if (res.status === 429) {
    throw new OnlineCompilerError(
      "Java compiler rate limit reached. Please wait a few seconds and try again.",
      429
    );
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new OnlineCompilerError(
      `Java test runner error (${res.status}): ${errText}`,
      res.status >= 500 ? 502 : res.status
    );
  }

  const data = (await res.json()) as {
    status?: string;
    compile_error?: string | null;
    error?: string | null;
    time?: number | null;
    results?: Array<{
      passed?: boolean;
      status?: string;
      output?: string;
      actual_output?: string;
      error?: string | null;
    }>;
    tests?: Array<{
      passed?: boolean;
      status?: string;
      output?: string;
      actual_output?: string;
      error?: string | null;
    }>;
  };

  const rawItems = data.results ?? data.tests ?? [];
  const statusStr = String(data.status ?? "").toLowerCase();
  const compileErr = data.compile_error ?? (statusStr.includes("compile") ? data.error ?? null : null);

  if (compileErr) {
    return {
      compileError: compileErr,
      overallVerdict: "Compile Error",
      results: cappedTests.map(() => ({
        passed: false,
        actual: "",
        error: compileErr,
      })),
      runtimeMs: typeof data.time === "number" ? Math.round(data.time * 1000) : null,
    };
  }

  const normalized: NormalizedTestItem[] = cappedTests.map((t, idx) => {
    const item = rawItems[idx];
    if (!item) {
      return { passed: false, actual: "", error: data.error ?? null };
    }
    const actual = (item.actual_output ?? item.output ?? "").trim();
    const expected = t.expected_output.trim();
    const itemStatus = String(item.status ?? "").toLowerCase();
    const passed =
      typeof item.passed === "boolean"
        ? item.passed
        : itemStatus === "passed" ||
          itemStatus === "accepted" ||
          (!item.error && actual === expected);

    return {
      passed,
      actual,
      error: item.error ?? null,
    };
  });

  let overallVerdict: JavaRunVerdict = "All Checks Passed";
  if (statusStr.includes("time") || statusStr.includes("tle")) {
    overallVerdict = "Time Limit Exceeded";
  } else if (normalized.some((r) => r.error && !r.passed)) {
    overallVerdict = "Runtime Error";
  } else if (normalized.some((r) => !r.passed)) {
    overallVerdict = "Some Cases Failed";
  }

  return {
    compileError: null,
    overallVerdict,
    results: normalized,
    runtimeMs: typeof data.time === "number" ? Math.round(data.time * 1000) : null,
  };
}
