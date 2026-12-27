# Quality Workbench

Interactive interview practice and skill-building workbench for test engineers and automation specialists.

## Features

- **Mock Interviews (`/interview`)**: Voice and text scenario interviews across single or multiple topics (`Selenium`, `Playwright`, `Postman`, `REST Assured`, `JMeter`, `SQL`, `Manual Testing`), configurable length and difficulty, Job-Targeted mode, targeted follow-ups, and structured feedback with model answers.
- **Question Bank (`/questions`)**: Searchable and filterable study bank with on-demand AI model answers, `localStorage` caching, and bookmarks.
- **Job Analysis (`/jd-analysis`)**: Paste a job description to extract core skills, priority focus areas, and tailored interview questions saved locally in the browser.
- **Sandboxes (`/sandboxes`)**:
  - **SQL Runner**: In-browser SQLite (`sql.js`) runner with pre-seeded retail order tables, reference schema, hints, and solutions.
  - **Spot the Bug**: Interactive line-numbered debugging challenges across Selenium Java, Playwright JS, REST Assured, and JMeter.
  - **Manual Testing Drills**: Scenario-based test design drills with an optional practice timer and structured coverage feedback.
  - **Java Programming**: Real OpenJDK 25 compilation and test execution via OnlineCompiler.io for Core Java coding problems, Predict Output tracing with 3-way outcome checks, on-demand task generation, and optional AI code review.

## Tech Stack

- Next.js (App Router), React, TypeScript, Tailwind CSS
- Plus Jakarta Sans & JetBrains Mono
- `sql.js` (SQLite WebAssembly)
- OnlineCompiler.io (`openjdk-25` remote Java compilation & test runner)
- Gemini / Groq LLM integration & Tavily trend sync

## Environment Variables

Copy `.env.example` to `.env.local` and configure your keys:

```bash
LLM_PROVIDER=gemini          # "gemini" or "groq"
GEMINI_API_KEY=              # Required when LLM_PROVIDER=gemini
GROQ_API_KEY=                # Required when LLM_PROVIDER=groq
TAVILY_API_KEY=              # Optional, used by scripts/sync-trends.mjs and /api/refill
ONLINECOMPILER_API_KEY=      # Required for Java Programming compilation & test runs in /sandboxes
```

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.
