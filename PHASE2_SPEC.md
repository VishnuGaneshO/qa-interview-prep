# QA Interview Prep App - Phase 2 Specification (Web Trend Sync & Auto-Refill)

## Goal
Keep the concept bank fresh automatically, flag outdated concepts from user PDFs when newer industry practices conflict with them, and auto-refill any topic that drops below 5 unseen questions.

## Strict Design Rule
Follow the exact same design system from PROJECT_SPEC.md (warm off-white #FAF9F6, white #FFFFFF cards, 1px #E5E5E0 borders, #0F766E accent, Plus Jakarta Sans + JetBrains Mono, zero gradients, zero emojis).

## 1. Web Trend Sync Script (`scripts/sync-trends.mjs`)
- Reads `TAVILY_API_KEY`, `LLM_PROVIDER`, and `GROQ_API_KEY` or `GEMINI_API_KEY` from environment variables (supports `.env.local` locally via `dotenv` or Node `--env-file=.env.local`, and GitHub Actions secrets in CI).
- Loops through all 7 topics defined in `src/types/schema.ts` and queries Tavily for recent 2026 QA interview questions, deprecations, and real-world scenarios for each topic.
- Loads existing `data/concepts.json` and sends the topic's search results plus existing concept titles/IDs to the configured LLM.
- The LLM must return strict JSON with two arrays:
  1. `new_concepts`: Up to 3 genuinely new, high-signal concepts per topic that do not duplicate existing concepts. Set `source.type` to `"web_trend"`, `source.file_name` to the source domain or URL, `source.page_number` to `null`, and `freshness.status` to `"current"`.
  2. `outdated_flags`: Checks existing `user_pdf` or `seed` concepts against the latest web results. If an existing concept relies on deprecated APIs or outdated practices (for example, Selenium 3 DesiredCapabilities instead of Selenium 4 Options, or deprecated JMeter/Playwright patterns), return its `concept_id` and a concise 1-sentence `conflict_note`.
- Merges `new_concepts` (deduplicating by `concept_id` and normalized title), updates `freshness.status = "outdated"` and `freshness.conflict_note` for flagged items, updates `freshness.last_verified` to today's date, and writes back to `data/concepts.json`.
- Also updates a small metadata file `data/sync-meta.json` with `last_synced_at`, `added_count`, and `flagged_count`.

## 2. Scheduled GitHub Action (`.github/workflows/sync-trends.yml`)
- Trigger: `schedule` (weekly on Sundays at 02:00 UTC) and `workflow_dispatch` (manual trigger).
- Permissions: `contents: write`.
- Steps: Checkout repo, setup Node 20, `npm ci`, run `node scripts/sync-trends.mjs` using repo secrets (`TAVILY_API_KEY`, `LLM_PROVIDER`, `GROQ_API_KEY`, `GEMINI_API_KEY`), and commit + push `data/concepts.json` and `data/sync-meta.json` only if there are git changes.

## 3. On-Demand Auto-Refill (`/api/refill` + Client Storage)
- Build `POST /api/refill` accepting `{ topic, existingTitles, count }`.
- If `TAVILY_API_KEY` is configured, do 1 quick targeted search for that topic first; otherwise generate directly from the LLM.
- Return 5 fresh, non-duplicate `Concept` objects matching the schema (`source.type: "web_trend"`).
- Client storage update (`src/lib/storage.ts`):
  - Add a second localStorage key `qa_prep_dynamic_concepts_v1` to store on-demand refilled concepts. This ensures auto-refill works both locally and on read-only hosting like Vercel.
  - Create a helper `getAllConcepts(staticConcepts)` that merges `data/concepts.json` with `qa_prep_dynamic_concepts_v1` (deduplicated by `concept_id`) and use it everywhere the Dashboard and Interviewer load concepts.

## 4. UI Additions
- **Low-Unseen Auto-Refill (Dashboard & Sidebar):**
  - When a topic has fewer than 5 unseen concepts, show a subtle mono indicator (`Low pool`) and a clean `Refill +5` button next to the topic.
  - Clicking it calls `/api/refill`, shows a minimal loading state, saves the new concepts to `qa_prep_dynamic_concepts_v1`, and immediately updates the unseen count.
- **Outdated Concept Alert (Interview & Dashboard):**
  - When an interview question or feedback card uses a concept with `freshness.status === "outdated"`, render a clean hairline callout box (`1px solid #B45309`, subtle `#FFFBEB` tint) titled `Outdated Note Detected` showing the `conflict_note` right next to the PDF page reference.
- **Sync Status Footer (Sidebar):**
  - At the bottom of the left sidebar, show a subtle mono line displaying `Last trend sync: YYYY-MM-DD` (read from `data/sync-meta.json`, or `Not synced yet` if missing) plus a count of `web_trend` concepts vs `user_pdf` concepts.