import Link from "next/link";
import { ArrowRight, BookOpen, Mic, Target, Terminal } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-page text-primary flex flex-col justify-between">
      {/* Main Content */}
      <main className="flex-1">
        {/* Split Hero */}
        <section className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-10 md:py-12 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-block font-mono text-[11px] uppercase tracking-wider px-2.5 py-1 rounded border border-accent/30 bg-accent-tint text-accent">
              INTERVIEW PRACTICE &amp; SKILL BUILDING
            </span>

            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-primary leading-[1.15]">
              Everything you need to prepare for testing interviews, in one
              place.
            </h1>

            <p className="text-base text-secondary leading-relaxed">
              Built for test engineers and automation specialists preparing for
              technical rounds. Rehearse voice or text interviews, break down
              target job descriptions, review curated concepts, and solve Java,
              SQL, and debugging drills.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/interview"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors"
              >
                <span>Start Mock Interview</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <Link
                href="/questions"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded border border-subtle bg-surface hover:bg-page text-primary text-sm font-medium transition-colors"
              >
                <span>Browse Question Bank</span>
              </Link>
            </div>

            <p className="font-mono text-xs text-secondary pt-1 leading-relaxed">
              Core Java · Selenium · Playwright · Postman · REST Assured ·
              JMeter · SQL · Manual Testing
            </p>
          </div>

          {/* Right Preview Card (3 compact #F4F3EE panels) */}
          <div className="lg:col-span-6">
            <div className="bg-surface border border-subtle rounded-md p-4 space-y-3">
              {/* Panel 1: Mock Interviewer */}
              <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-secondary">
                  <span className="text-accent uppercase tracking-wider">
                    MOCK INTERVIEWER · PLAYWRIGHT JS
                  </span>
                  <span>Scenario Prompt</span>
                </div>
                <p className="font-mono text-xs text-primary leading-relaxed">
                  &ldquo;A checkout test passes locally but flakes in CI when
                  clicking Submit right after an async discount API call. How do
                  you stabilize it without fixed sleeps?&rdquo;
                </p>
                <div className="pt-2 border-t border-subtle font-mono text-[11px] text-secondary">
                  Key concept: Use Promise.all with page.waitForResponse and
                  web-first assertions.
                </div>
              </div>

              {/* Panel 2: SQL Sandbox */}
              <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-secondary">
                  <span className="text-primary uppercase tracking-wider">
                    SQL SANDBOX · DATA VALIDATION
                  </span>
                  <span>SQLite</span>
                </div>
                <pre className="font-mono text-xs text-primary leading-relaxed overflow-x-auto">
{`SELECT o.order_id, o.status, o.total_amount
FROM orders o
LEFT JOIN payments p ON o.order_id = p.order_id
WHERE p.payment_id IS NULL;`}
                </pre>
                <div className="pt-2 border-t border-subtle font-mono text-[11px] text-secondary">
                  Result: Unpaid orders isolated cleanly.
                </div>
              </div>

              {/* Panel 3: Job Analysis */}
              <div className="p-3.5 rounded border border-subtle bg-page space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-secondary">
                  <span className="text-primary uppercase tracking-wider">
                    JOB ANALYSIS · ROLE BREAKDOWN
                  </span>
                  <span>Extracted Stack</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {["Selenium", "Playwright", "REST Assured", "SQL"].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-surface text-primary"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
                <div className="font-mono text-[11px] text-secondary">
                  Tailored questions generated directly from pasted job
                  descriptions.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 4-Column Feature Band */}
        <section className="w-full border-t border-b border-subtle bg-subtle">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-subtle">
            <Link
              href="/interview"
              className="bg-surface hover:bg-[#FAF9F6] p-6 sm:p-8 lg:px-8 lg:py-8 flex flex-col justify-between gap-5 h-full transition-colors group"
            >
              <div className="space-y-2.5">
                <div className="w-8 h-8 rounded border border-accent/25 bg-accent-tint flex items-center justify-center text-accent">
                  <Mic className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h2 className="text-sm font-semibold text-primary group-hover:text-accent transition-colors">
                  Mock Interviews
                </h2>
                <p className="text-sm text-secondary leading-relaxed">
                  Choose one or more topics, set length and difficulty, or target
                  a saved job description. Answer by voice or text with
                  structured feedback.
                </p>
              </div>
              <div className="mt-auto inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                <span>Open Mock Interviews</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </Link>

            <Link
              href="/questions"
              className="bg-surface hover:bg-[#FAF9F6] p-6 sm:p-8 lg:px-8 lg:py-8 flex flex-col justify-between gap-5 h-full transition-colors group"
            >
              <div className="space-y-2.5">
                <div className="w-8 h-8 rounded border border-accent/25 bg-accent-tint flex items-center justify-center text-accent">
                  <BookOpen className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h2 className="text-sm font-semibold text-primary group-hover:text-accent transition-colors">
                  Question Bank
                </h2>
                <p className="text-sm text-secondary leading-relaxed">
                  Search and filter core to advanced concepts across Java,
                  automation, API, performance, SQL, and manual testing with
                  cached model answers.
                </p>
              </div>
              <div className="mt-auto inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                <span>Browse Question Bank</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </Link>

            <Link
              href="/jd-analysis"
              className="bg-surface hover:bg-[#FAF9F6] p-6 sm:p-8 lg:px-8 lg:py-8 flex flex-col justify-between gap-5 h-full transition-colors group"
            >
              <div className="space-y-2.5">
                <div className="w-8 h-8 rounded border border-accent/25 bg-accent-tint flex items-center justify-center text-accent">
                  <Target className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h2 className="text-sm font-semibold text-primary group-hover:text-accent transition-colors">
                  Job Analysis
                </h2>
                <p className="text-sm text-secondary leading-relaxed">
                  Paste any job description to extract core skills, priority
                  focus areas, and tailored interview questions saved locally in
                  your browser.
                </p>
              </div>
              <div className="mt-auto inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                <span>Analyze a Job</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </Link>

            <Link
              href="/sandboxes"
              className="bg-surface hover:bg-[#FAF9F6] p-6 sm:p-8 lg:px-8 lg:py-8 flex flex-col justify-between gap-5 h-full transition-colors group"
            >
              <div className="space-y-2.5">
                <div className="w-8 h-8 rounded border border-accent/25 bg-accent-tint flex items-center justify-center text-accent">
                  <Terminal className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h2 className="text-sm font-semibold text-primary group-hover:text-accent transition-colors">
                  Sandboxes
                </h2>
                <p className="text-sm text-secondary leading-relaxed">
                  Practice hands-on with a Java Programming compiler and output
                  tracer, an SQLite runner, Spot the Bug reviews, and Manual
                  Testing drills.
                </p>
              </div>
              <div className="mt-auto inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                <span>Open Sandboxes</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </Link>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="w-full bg-page px-4 sm:px-6 lg:px-10 xl:px-12 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-secondary">
        <div className="flex flex-wrap items-center gap-5">
          <span className="font-semibold text-primary">Quality Workbench</span>
          <Link
            href="/interview"
            className="hover:text-primary transition-colors"
          >
            Mock Interviews
          </Link>
          <Link
            href="/questions"
            className="hover:text-primary transition-colors"
          >
            Question Bank
          </Link>
          <Link
            href="/jd-analysis"
            className="hover:text-primary transition-colors"
          >
            Job Analysis
          </Link>
          <Link
            href="/sandboxes"
            className="hover:text-primary transition-colors"
          >
            Sandboxes
          </Link>
        </div>
        <span className="font-mono text-[11px]">
          Saved history and bookmarks stay local in your browser.
        </span>
      </footer>
    </div>
  );
}
