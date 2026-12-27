import Link from "next/link";
import { ArrowRight, Mic, Target, Terminal } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-page text-primary flex flex-col">
      {/* Top Navigation */}
      <header className="border-b border-subtle bg-surface">
        <div className="max-w-[1100px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <Link
            href="/"
            className="text-base font-semibold tracking-tight text-primary"
          >
            QA Prep
          </Link>

          <nav className="hidden sm:flex items-center gap-7 text-sm text-secondary">
            <Link
              href="/dashboard"
              className="hover:text-primary transition-colors"
            >
              Workspace
            </Link>
            <Link
              href="/interview"
              className="hover:text-primary transition-colors"
            >
              Mock Interviews
            </Link>
            <Link
              href="/sandboxes"
              className="hover:text-primary transition-colors"
            >
              Sandboxes
            </Link>
            <Link
              href="/questions"
              className="hover:text-primary transition-colors"
            >
              Q&amp;A Bank
            </Link>
            <Link
              href="/jd-analysis"
              className="hover:text-primary transition-colors"
            >
              JD Analysis
            </Link>
          </nav>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors"
          >
            <span>Open Workspace</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {/* Split Hero */}
        <section className="max-w-[1100px] mx-auto px-6 py-16 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <span className="inline-block font-mono text-[11px] uppercase tracking-wider px-2.5 py-1 rounded border border-accent/30 bg-accent/5 text-accent">
              QA &amp; TEST AUTOMATION INTERVIEW PREP
            </span>

            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-primary leading-[1.15]">
              Prepare for QA &amp; Automation Interviews with Precision
            </h1>

            <p className="text-base text-secondary leading-relaxed">
              Practice real-world scenarios across Selenium, Playwright, API
              testing, SQL JOINs, JMeter, and Manual Testing with structured
              voice feedback and hands-on sandboxes.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/interview"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors"
              >
                <span>Start Practice Session</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded border border-subtle bg-surface hover:bg-page text-primary text-sm font-medium transition-colors"
              >
                <span>Open Workspace</span>
              </Link>
            </div>
          </div>

          {/* Right Preview Card */}
          <div className="lg:col-span-6">
            <div className="bg-surface border border-subtle rounded-md p-5 space-y-4">
              {/* Mini-Block 1: Mock Interview Prompt */}
              <div className="p-4 rounded border border-subtle bg-page space-y-2.5">
                <div className="flex items-center justify-between font-mono text-[11px] text-secondary">
                  <span className="text-accent uppercase tracking-wider">
                    Mock Interviewer · Playwright JS
                  </span>
                  <span>Scenario Prompt</span>
                </div>
                <p className="font-mono text-xs text-primary leading-relaxed">
                  &ldquo;A checkout test passes locally but flakes in CI when
                  clicking Submit right after an async discount API call. How do
                  you stabilize it without fixed sleeps?&rdquo;
                </p>
                <div className="pt-2 border-t border-subtle font-mono text-[11px] text-secondary">
                  Feedback citation: Use Promise.all with page.waitForResponse
                  and web-first assertions.
                </div>
              </div>

              {/* Mini-Block 2: SQL JOIN Snippet */}
              <div className="p-4 rounded border border-subtle bg-page space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-secondary">
                  <span className="text-primary uppercase tracking-wider">
                    SQL Sandbox · Data Validation
                  </span>
                  <span>SQLite</span>
                </div>
                <pre className="font-mono text-xs text-primary leading-relaxed overflow-x-auto">
{`SELECT o.order_id, o.status, o.total_amount
FROM orders o
LEFT JOIN payments p ON o.order_id = p.order_id
WHERE p.payment_id IS NULL;`}
                </pre>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Feature Columns */}
        <section className="border-t border-subtle bg-surface">
          <div className="max-w-[1100px] mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2.5">
              <div className="w-8 h-8 rounded border border-subtle bg-page flex items-center justify-center text-accent">
                <Mic className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <h2 className="text-sm font-semibold text-primary">
                Voice &amp; Text Mock Interviews
              </h2>
              <p className="text-sm text-secondary leading-relaxed">
                Answer realistic scenario prompts by voice or keyboard, handle
                targeted follow-ups, and review covered vs. missed points.
              </p>
            </div>

            <Link
              href="/jd-analysis"
              className="space-y-2.5 block group"
            >
              <div className="w-8 h-8 rounded border border-subtle bg-page flex items-center justify-center text-accent">
                <Target className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <h2 className="text-sm font-semibold text-primary group-hover:text-accent transition-colors">
                JD-Targeted Prep
              </h2>
              <p className="text-sm text-secondary leading-relaxed">
                Paste any QA or SDET job description to tailor practice sessions
                around the exact frameworks and skills the role requires.
              </p>
            </Link>

            <div className="space-y-2.5">
              <div className="w-8 h-8 rounded border border-subtle bg-page flex items-center justify-center text-accent">
                <Terminal className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <h2 className="text-sm font-semibold text-primary">
                Interactive Sandboxes
              </h2>
              <p className="text-sm text-secondary leading-relaxed">
                Run SQL JOIN queries in-browser, spot real automation bugs in
                Selenium and Playwright code, and practice timed manual drills.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
