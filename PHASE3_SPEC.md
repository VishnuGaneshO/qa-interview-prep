# QA Interview Prep App - Phase 3 Specification (Interactive Sandboxes)

## Goal
Add a dedicated Sandboxes section (`/sandboxes`) with three hands-on practice modes:
1. Live In-Browser SQL Runner (`sql.js`) for JOINs and QA data validation queries.
2. Spot-the-Bug Code Challenges for Selenium (Java), Playwright (JS), Rest Assured (Java), and Apache JMeter.
3. Timed Manual Testing Scenario Drills.

## Strict Design Rule
Follow the exact same design system from PROJECT_SPEC.md (warm off-white #FAF9F6, white #FFFFFF cards, 1px #E5E5E0 borders, #0F766E accent, Plus Jakarta Sans + JetBrains Mono, zero gradients, zero emojis).

## Navigation Update
- Add a `Sandboxes` link to the left sidebar (alongside Dashboard and Mock Interviewer) using a clean 1.5px `lucide-react` icon (e.g. `Terminal` or `Code2`).
- Inside `/sandboxes`, use clean horizontal underline tabs to switch between: `SQL Runner`, `Spot the Bug`, and `Manual Drills`.

## 1. Live In-Browser SQL Runner (`sql.js`)
- Copy `node_modules/sql.js/dist/sql-wasm.wasm` to `public/sql-wasm.wasm` (or add a postinstall script / copy command) and load `initSqlJs({ locateFile: () => '/sql-wasm.wasm' })` strictly on the client side (`'use client'`).
- Pre-seed an in-memory SQLite database with a realistic QA / retail order schema:
  - `customers` (`customer_id`, `name`, `email`, `city`, `created_at`)
  - `orders` (`order_id`, `customer_id`, `status`, `total_amount`, `order_date`)
  - `order_items` (`item_id`, `order_id`, `product_name`, `quantity`, `unit_price`)
  - `payments` (`payment_id`, `order_id`, `method`, `payment_status`, `paid_amount`)
- Include 6 progressive QA SQL challenges (covering `INNER JOIN`, `LEFT JOIN` to find orphan/unpaid orders, `GROUP BY` + `HAVING` for duplicate detection, and multi-table aggregation).
- UI layout:
  - Collapsible schema reference bar showing table names and columns in `JetBrains Mono`.
  - Challenge prompt card + `Run Query` button (`Ctrl + Enter` shortcut) + `Check Answer` button + `Reset DB` button.
  - Results rendered in a clean, bordered mono table with row count and execution time in ms.
  - `Check Answer` compares the user's query result rows against the expected query result (order-insensitive unless the prompt asks for `ORDER BY`) and shows a clear Pass/Fail banner with a collapsible reference solution.

## 2. Spot-the-Bug Code Challenges
- Create a starter bank (`data/bug-challenges.json`) with 8 realistic QA automation bug snippets (2 each for Selenium Java, Playwright JS, Rest Assured Java, and JMeter config/JMX/Groovy).
  - Examples: mixing implicit and explicit waits causing flaky timeouts, missing `await` on Playwright `expect(locator).toBeVisible()`, Rest Assured mutating shared `RequestSpecification` or wrong JSONPath assertion, JMeter CSV Data Set Config sharing mode or missing correlation extractor.
- UI layout:
  - Filter pills by topic (`All`, `Selenium Java`, `Playwright JS`, `Rest Assured`, `JMeter`).
  - Code viewer with clickable line numbers in `JetBrains Mono` (users click the line or lines where the bug is).
  - Short text box: "Explain the bug and how to fix it."
  - `Submit Fix` calls a lightweight `/api/evaluate-sandbox` route (using the configured LLM from `src/lib/llm.ts`) to grade whether they spotted the right root cause and fix, then reveals the corrected code diff.
  - Also include a `Generate New Challenge` button that calls `/api/evaluate-sandbox` (mode: `generate_bug`) to create a fresh snippet for the selected topic.

## 3. Timed Manual Testing Scenario Drills
- Create 6 realistic manual testing drills (`data/manual-drills.json`) covering test design techniques (Boundary Value Analysis, Equivalence Partitioning, State Transition, Decision Table), bug report triage, and production edge cases (e.g., checkout double-charge, coupon stacking, offline sync).
- UI layout:
  - Clean 2-minute countdown timer (`02:00`) in `JetBrains Mono` with Start / Pause / Reset controls.
  - Scenario prompt card + structured textarea for the user to list test cases, edge cases, or bug reproduction steps before time runs out.
  - `Grade My Drill` sends the user's response to `/api/evaluate-sandbox` (mode: `grade_manual`) and returns a structured breakdown: Covered Scenarios, Missed Edge Cases, and a quick readiness score.