import { NextResponse } from "next/server";
import { generateJson } from "@/lib/llm";
import type {
  Concept,
  EvaluationVerdict,
  InterviewEvaluation,
  InterviewJdContext,
  InterviewMode,
  Rating,
} from "@/types/schema";

interface InterviewRequestBody {
  mode: InterviewMode;
  concept: Concept;
  recentScenarios?: string[];
  question?: string;
  userAnswer?: string;
  followupQuestion?: string;
  followupAnswer?: string;
  isRapid?: boolean;
  jdContext?: InterviewJdContext | null;
}

interface AskResponse {
  question: string;
  scenario_tag: string;
}

interface FollowupResponse {
  skip: boolean;
  followup_question: string | null;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as InterviewRequestBody;
    const { mode, concept } = body;

    if (!concept || !concept.concept_id) {
      return NextResponse.json(
        { error: "Missing concept payload." },
        { status: 400 }
      );
    }

    if (mode === "ask") {
      const recent = body.recentScenarios?.length
        ? body.recentScenarios.map((s) => `- ${s}`).join("\n")
        : "None";

      const jdPromptSection = body.jdContext
        ? `\nTarget Job Description Context:
Role: ${body.jdContext.role_title} (${body.jdContext.seniority_level})
Skills/Tools: ${[
            ...body.jdContext.core_skills,
            ...body.jdContext.tools_and_stack,
          ].join(", ")}
Focus Areas: ${body.jdContext.focus_areas.join(", ")}
Tailor the scenario to feel directly relevant to this role.`
        : "";

      const result = await generateJson<AskResponse>({
        systemPrompt: `You are a Senior QA Lead / SDET interviewer conducting a real technical round.
Ask ONE clear, realistic interview question testing the given concept.

Guidelines:
- Avoid vague or overly generic one-liners (e.g. "Explain X").
- When the concept is practical (Selenium waits, Playwright locators, API status codes, Rest Assured specs, SQL JOINs, JMeter thread groups, etc.), frame it with a brief, concrete engineering scenario or a direct "how and why" angle so the candidate immediately understands what is being asked.
- Keep the question focused on ONE clear idea at a time (2 to 4 sentences max).
${
  body.isRapid
    ? "- This is Rapid Revision mode: keep it crisp (2 sentences max)."
    : ""
}
- NEVER repeat or closely paraphrase any of the previously used scenarios listed below.

Return valid JSON:
{
  "question": "<the interview question to ask the candidate>",
  "scenario_tag": "<6-12 word summary of this scenario to prevent future repeats>"
}`,
        userPrompt: `Topic: ${concept.topic}
Subtopic: ${concept.subtopic}
Concept: ${concept.title}
Difficulty: ${concept.difficulty}
Key Points to Probe:
${concept.key_points.map((p) => `- ${p}`).join("\n")}${jdPromptSection}

Previously Used Scenarios (DO NOT REPEAT):
${recent}`,
        temperature: 0.65,
      });

      return NextResponse.json({
        question: result.question,
        scenario_tag: result.scenario_tag || concept.title,
      });
    }

    if (mode === "followup") {
      const question = body.question?.trim() || "";
      const userAnswer = body.userAnswer?.trim() || "";

      if (!userAnswer) {
        return NextResponse.json(
          { error: "Candidate answer is required for follow-up." },
          { status: 400 }
        );
      }

      const result = await generateJson<FollowupResponse>({
        systemPrompt: `You are a senior QA & Test Automation Lead conducting a technical mock interview.
Evaluate the candidate's initial answer against the concept's key points.
If the candidate already addressed the core nuances thoroughly and accurately, set "skip": true and "followup_question": null.
Otherwise, ask ONE focused, realistic probing follow-up question targeting the most important gap or edge case in what they actually said.

Return valid JSON:
{
  "skip": <boolean>,
  "followup_question": <string or null>
}`,
        userPrompt: `Concept: ${concept.title}
Key Points:
${concept.key_points.map((p) => `- ${p}`).join("\n")}

Interviewer Question:
${question}

Candidate Answer:
${userAnswer}`,
        temperature: 0.35,
      });

      return NextResponse.json({
        skip: Boolean(result.skip) || !result.followup_question,
        followup_question: result.skip ? null : result.followup_question,
      });
    }

    if (mode === "evaluate") {
      const question = body.question?.trim() || "";
      const userAnswer = body.userAnswer?.trim() || "";
      const followupSection = body.followupQuestion
        ? `\nFollow-up Question:\n${body.followupQuestion}\n\nFollow-up Answer:\n${
            body.followupAnswer?.trim() || "(No follow-up answer provided)"
          }`
        : "";

      const result = await generateJson<InterviewEvaluation>({
        systemPrompt: `You are a Senior QA Lead / SDET interviewer grading a candidate's mock interview answer and providing genuinely educational coaching.
Compare the candidate's response against the concept's key points. Do NOT include numeric scores or percentages.

Return strict JSON:
{
  "verdict": "Solid" | "Partially Correct" | "Needs Work",
  "what_you_got_right": ["<1 to 3 clear points acknowledging accurate parts of the user's answer, or [] if skipped/incorrect>"],
  "what_was_missing": ["<specific gaps, misconceptions, or edge cases the user missed>"],
  "concept_explanation": "<1 to 2 thorough, clear paragraphs in plain English explaining how the underlying QA/automation concept works and why it matters in real projects>",
  "model_answer": "<a strong, ready-to-speak sample answer structured the way a confident mid-to-senior QA engineer would deliver it in an interview; include a brief fenced code or SQL snippet if relevant>",
  "key_takeaways": ["<takeaway 1>", "<takeaway 2>", "<takeaway 3>"]
}

Verdict rubric:
- "Solid": Covered almost all key points accurately with sound practical reasoning.
- "Partially Correct": Got the general idea or partial answer, but missed important edge cases or had minor inaccuracies.
- "Needs Work": Incorrect, too vague, or missed the core mechanism.`,
        userPrompt: `Topic: ${concept.topic}
Concept: ${concept.title}
Key Points:
${concept.key_points.map((p) => `- ${p}`).join("\n")}

Interviewer Question:
${question}

Candidate Answer:
${userAnswer}${followupSection}`,
        temperature: 0.25,
        maxTokens: 3072,
      });

      const verdict: EvaluationVerdict =
        result.verdict === "Solid" ||
        result.verdict === "Partially Correct" ||
        result.verdict === "Needs Work"
          ? result.verdict
          : "Partially Correct";

      const accuracy_rating: Rating =
        verdict === "Solid"
          ? "solid"
          : verdict === "Needs Work"
          ? "missed"
          : "shaky";

      return NextResponse.json({
        verdict,
        accuracy_rating,
        what_you_got_right: Array.isArray(result.what_you_got_right)
          ? result.what_you_got_right
          : [],
        what_was_missing: Array.isArray(result.what_was_missing)
          ? result.what_was_missing
          : [],
        concept_explanation: result.concept_explanation || "",
        model_answer: result.model_answer || "",
        key_takeaways: Array.isArray(result.key_takeaways)
          ? result.key_takeaways.slice(0, 3)
          : [],
        source_reference: concept.source,
      });
    }

    return NextResponse.json(
      { error: `Unsupported interview mode: ${String(mode)}` },
      { status: 400 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Interview request failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
