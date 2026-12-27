import { NextResponse } from "next/server";
import { generateJson } from "@/lib/llm";
import type {
  Concept,
  InterviewEvaluation,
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

      const result = await generateJson<AskResponse>({
        systemPrompt: `You are a senior QA & Test Automation Lead conducting a realistic technical mock interview.
Ask ONE practical, real-world scenario question testing the given concept.
${
  body.isRapid
    ? "This is a Rapid 2-Min Revision mode: keep the scenario crisp and focused (2-3 sentences max) so it can be answered quickly."
    : "Frame it around a realistic engineering situation (flaky CI test, production bug, API regression, slow query, etc.) without giving away the answer."
}
NEVER repeat or closely paraphrase any of the previously used scenarios listed below.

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
${concept.key_points.map((p) => `- ${p}`).join("\n")}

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
        systemPrompt: `You are a senior QA & Test Automation Lead grading a mock interview answer.
Compare the candidate's response against the concept's key points. Be fair, direct, and constructive.

Return valid JSON:
{
  "accuracy_rating": "solid" | "shaky" | "missed",
  "score_summary": "<1 concise sentence summarizing performance>",
  "covered_points": ["<key point the candidate demonstrated>"],
  "missed_points": ["<important point or nuance the candidate missed or got wrong>"],
  "feedback": "<2-3 sentences of concrete technical coaching>"
}

Rating rubric:
- "solid": Covered almost all key points accurately with sound reasoning.
- "shaky": Got the general idea or partial answer, but missed important edge cases or had minor inaccuracies.
- "missed": Incorrect, too vague, or missed the core mechanism.`,
        userPrompt: `Concept: ${concept.title}
Key Points:
${concept.key_points.map((p) => `- ${p}`).join("\n")}

Interviewer Question:
${question}

Candidate Answer:
${userAnswer}${followupSection}`,
        temperature: 0.25,
      });

      const validRating: Rating =
        result.accuracy_rating === "solid" ||
        result.accuracy_rating === "shaky" ||
        result.accuracy_rating === "missed"
          ? result.accuracy_rating
          : "shaky";

      return NextResponse.json({
        accuracy_rating: validRating,
        score_summary: result.score_summary || "Evaluation complete.",
        covered_points: Array.isArray(result.covered_points)
          ? result.covered_points
          : [],
        missed_points: Array.isArray(result.missed_points)
          ? result.missed_points
          : [],
        feedback: result.feedback || "",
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
