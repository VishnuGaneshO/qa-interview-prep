# QA Interview Prep App - Phase 1 Specification

## Core Goal
An interactive web application for QA and Test Automation interview prep covering 7 topics:
1. Selenium with Java (`selenium_java`)
2. Playwright with JavaScript (`playwright_js`)
3. API Testing with Postman (`postman_api`)
4. API Automation with Rest Assured (`rest_assured`)
5. Performance Testing with Apache JMeter (`jmeter`)
6. Basic SQL up to JOINs (`sql_basics`)
7. Manual Testing (`manual_testing`)

## Design System (Strict)
- Aesthetic: Minimal, editorial developer tool. Think Linear or Stripe Docs.
- Palette:
  - Page background: `#FAF9F6`
  - Card surface: `#FFFFFF`
  - Borders: `1px solid #E5E5E0` (avoid heavy shadows)
  - Primary text: `#18181B`, secondary text: `#71717A`
  - Primary accent: `#0F766E` (hover `#115E59`)
  - Rating colors: Solid `#15803D`, Shaky `#B45309`, Missed `#B91C1C`
- Fonts: `Plus Jakarta Sans` (UI/headings) and `JetBrains Mono` (code, tags, page references, counters) via `next/font/google`.
- Strictly forbidden: Gradients, purple/neon accents, glassmorphism, emojis in UI elements, marketing hero sections, cluttered card grids.
- Layout: Clean left sidebar (240px) for navigation and topic readiness stats, plus a focused main canvas (max-width 860px) for active practice.

## Data Schema

### 1. Concept (`data/concepts.json`)
```ts
export type TopicId =
  | 'selenium_java'
  | 'playwright_js'
  | 'postman_api'
  | 'rest_assured'
  | 'jmeter'
  | 'sql_basics'
  | 'manual_testing';

export interface Concept {
  concept_id: string;
  topic: TopicId;
  subtopic: string;
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  is_core: boolean;
  key_points: string[];
  source: {
    type: 'user_pdf' | 'seed' | 'web_trend';
    file_name: string;
    page_number: number | null;
  };
  freshness: {
    status: 'current' | 'outdated';
    conflict_note: string | null;
    last_verified: string;
  };
}
```

### 2. User Progress (`localStorage` key: `qa_prep_progress_v1`)
```ts
export type Rating = 'solid' | 'shaky' | 'missed';

export interface ConceptProgress {
  times_asked: number;
  last_rating: Rating;
  last_asked_at: string;
  cooldown_until: string;
  recent_scenarios: string[];
}
```

## 40/40/20 Selection Engine (`src/lib/selector.ts`)
When building a practice session of N questions (default 5):
- 40% Unseen: Concepts not in progress map.
- 40% Core: Concepts where `is_core === true` and `cooldown_until <= now`.
- 20% Weak Spots: Concepts rated `missed` or `shaky` (prioritize `missed` first).
- If a bucket has fewer items than needed, backfill from unseen first, then oldest asked.
- If JD weights are active, filter and weight selection proportionally to the JD's extracted topics.

## Phase 1 Features to Build
1. **Dashboard (`/`)**:
   - Topic selector with readiness indicators (Unseen / Solid / Shaky / Missed counts per topic).
   - Quick-start controls: Session length (3, 5, 10 questions), Mode (Standard 40/40/20, Rapid 2-Min Revision, or JD-Targeted).
   - JD Paste Drawer/Panel: Paste a job description, hit `/api/parse-jd`, display extracted topic weights as clean mono pills, and start a targeted session.
2. **Mock Interviewer (`/interview`)**:
   - Clean, distraction-free interview layout (avoid bubble-heavy chat apps; use clear Interviewer / Candidate transcript blocks).
   - Voice and Text input: Browser Web Speech API (`SpeechRecognition`) with a clean mic toggle, live transcript preview, and optional TTS playback (`speechSynthesis`).
   - Interview flow per concept:
     a. `/api/interview` (mode: `ask`): Takes the concept and `recent_scenarios`, then generates a fresh real-world scenario question (never repeats old scenario wording).
     b. User answers via voice or text.
     c. `/api/interview` (mode: `followup`): Asks 1 realistic probing follow-up based on what the user actually said (or skips if the answer was already complete).
     d. `/api/interview` (mode: `evaluate`): Grades accuracy, lists covered points vs missed points, shows the exact PDF `file_name` and `page_number` to review, and asks the user to confirm their self-rating (`Solid`, `Shaky`, `Missed`) to update cooldowns.
3. **Seed Data (`data/concepts.json`)**:
   - Include 14 high-signal starter concepts (2 per topic) so the app is immediately usable before PDF ingestion.
4. **PDF Ingestion Script (`scripts/ingest-pdfs.mjs`)**:
   - Reads all `.pdf` files from `./study-pdfs/`, extracts text per page, calls the configured LLM to extract structured `Concept` entries with `page_number`, deduplicates by `concept_id`, and merges them into `data/concepts.json`.