import Link from "next/link";
import { ArrowRight, BookOpen, Mic, Target, Terminal } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-page text-primary flex flex-col justify-between">
      {/* Main Content */}
      <main className="flex-1">
        {/* Split Hero */}
        <section className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-14 md:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <span className="inline-block font-mono text-[11px] uppercase tracking-wider px-2.5 py-1 rounded border border-accent/30 bg-accent-tint text-accent">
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
                href="/questions"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded border border-subtle bg-surface hover:bg-page text-primary text-sm font-medium transition-colors"
              >
                <span>Browse Q&amp;A Bank</span>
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

        {/* Bottom 4-Column Feature Band (1px #DFDED8 internal dividers via gap-px) */}
        <section className="w-full border-t border-b border-subtle bg-subtle">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-subtle">
            <Link
              href="/interview"
              className="bg-surface hover:bg-[#FAF9F6] p-6 sm:p-8 lg:px-10 lg:py-10 flex flex-col justify-between gap-6 h-full transition-colors group"
            >
              <div className="space-y-3">
                <div className="w-8 h-8 rounded border border-accent/25 bg-accent-tint flex items-center justify-center text-accent">
                  <Mic className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h2 className="text-sm font-semibold text-primary group-hover:text-accent transition-colors">
                  Mock Interviews
                </h2>
                <p className="text-sm text-secondary leading-relaxed">
                  Pick one or multiple QA topics, set session length and
                  difficulty, or target a saved job description. Answer by voice
                  or text and review structured feedback, model answers, and key
                  takeaways.
                </p>
              </div>
              <div className="mt-auto inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                <span>Open Mock Interviews</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </Link>

            <Link
              href="/questions"
              className="bg-surface hover:bg-[#FAF9F6] p-6 sm:p-8 lg:px-10 lg:py-10 flex flex-col justify-between gap-6 h-full transition-colors group"
            >
              <div className="space-y-3">
                <div className="w-8 h-8 rounded border border-accent/25 bg-accent-tint flex items-center justify-center text-accent">
                  <BookOpen className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h2 className="text-sm font-semibold text-primary group-hover:text-accent transition-colors">
                  Q&amp;A Bank
                </h2>
                <p className="text-sm text-secondary leading-relaxed">
                  Search and filter core and advanced interview questions across
                  Selenium, Playwright, API testing, JMeter, SQL, and Manual QA.
                  Generate cached model answers with code snippets on demand and
                  bookmark favorites.
                </p>
              </div>
              <div className="mt-auto inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                <span>Browse Q&amp;A Bank</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </Link>

            <Link
              href="/jd-analysis"
              className="bg-surface hover:bg-[#FAF9F6] p-6 sm:p-8 lg:px-10 lg:py-10 flex flex-col justify-between gap-6 h-full transition-colors group"
            >
              <div className="space-y-3">
                <div className="w-8 h-8 rounded border border-accent/25 bg-accent-tint flex items-center justify-center text-accent">
                  <Target className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h2 className="text-sm font-semibold text-primary group-hover:text-accent transition-colors">
                  JD Analysis
                </h2>
                <p className="text-sm text-secondary leading-relaxed">
                  Paste any QA or SDET job description to extract the core tech
                  stack, role focus areas, and targeted interview questions.
                  Save analyses locally to revisit anytime or launch a tailored
                  mock interview.
                </p>
              </div>
              <div className="mt-auto inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                <span>Analyze a JD</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </Link>

            <Link
              href="/sandboxes"
              className="bg-surface hover:bg-[#FAF9F6] p-6 sm:p-8 lg:px-10 lg:py-10 flex flex-col justify-between gap-6 h-full transition-colors group"
            >
              <div className="space-y-3">
                <div className="w-8 h-8 rounded border border-accent/25 bg-accent-tint flex items-center justify-center text-accent">
                  <Terminal className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h2 className="text-sm font-semibold text-primary group-hover:text-accent transition-colors">
                  Sandboxes
                </h2>
                <p className="text-sm text-secondary leading-relaxed">
                  Practice hands-on in the browser with an interactive SQLite
                  SQL Runner, Spot the Bug code reviews, and Manual Testing
                  Drills. Generate fresh tasks on demand with hints, solutions,
                  and structured feedback.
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
      <footer className="w-full border-t border-subtle bg-page px-4 sm:px-6 lg:px-10 xl:px-12 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-secondary">
        <div className="flex flex-wrap items-center gap-5">
          <span className="font-semibold text-primary">QA Prep</span>
          <Link href="/interview" className="hover:text-primary transition-colors">
            Mock Interviews
          </Link>
          <Link href="/questions" className="hover:text-primary transition-colors">
            Q&amp;A Bank
          </Link>
          <Link href="/jd-analysis" className="hover:text-primary transition-colors">
            JD Analysis
          </Link>
          <Link href="/sandboxes" className="hover:text-primary transition-colors">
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
