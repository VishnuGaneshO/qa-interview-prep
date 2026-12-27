"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Play, RotateCcw, X } from "lucide-react";
import type { Database, QueryExecResult, SqlJsStatic } from "sql.js";
import type { SandboxDifficulty } from "@/components/sandboxes/SandboxesClient";
import {
  appendGeneratedSqlChallenge,
  clearGeneratedSandboxes,
  loadGeneratedSandboxes,
} from "@/lib/storage";
import type { SqlChallenge } from "@/types/schema";

interface SqlRunnerTabProps {
  genDifficulty: SandboxDifficulty;
  generateNonce: number;
  onGeneratingChange: (loading: boolean) => void;
}

const DIFFICULTY_LABEL: Record<SqlChallenge["difficulty"], string> = {
  easy: "Core",
  medium: "Intermediate",
  hard: "Advanced",
};

const SEED_SQL = `
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS customers;

CREATE TABLE customers (
  customer_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  city TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE orders (
  order_id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  total_amount REAL NOT NULL,
  order_date TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
);

CREATE TABLE order_items (
  item_id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(order_id)
);

CREATE TABLE payments (
  payment_id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL,
  method TEXT NOT NULL,
  payment_status TEXT NOT NULL,
  paid_amount REAL NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(order_id)
);

INSERT INTO customers VALUES
  (1, 'Asha Nair', 'asha@example.com', 'Bengaluru', '2026-01-05'),
  (2, 'Marcus Chen', 'marcus@example.com', 'Seattle', '2026-01-11'),
  (3, 'Priya Rao', 'priya@example.com', 'Hyderabad', '2026-01-18'),
  (4, 'Liam Patel', 'asha@example.com', 'Austin', '2026-02-02'),
  (5, 'Elena Gomez', 'elena@example.com', 'Chicago', '2026-02-14');

INSERT INTO orders VALUES
  (101, 1, 'completed', 120.00, '2026-02-01'),
  (102, 2, 'completed', 85.50, '2026-02-03'),
  (103, 1, 'pending', 45.00, '2026-02-05'),
  (104, 3, 'completed', 200.00, '2026-02-07'),
  (105, 4, 'cancelled', 60.00, '2026-02-09');

INSERT INTO order_items VALUES
  (1, 101, 'Mechanical Keyboard', 1, 90.00),
  (2, 101, 'USB-C Cable', 2, 15.00),
  (3, 102, 'Wireless Mouse', 1, 85.50),
  (4, 103, 'Desk Mat', 1, 45.00),
  (5, 104, '27in Monitor Stand', 2, 100.00),
  (6, 105, 'Webcam Cover', 3, 20.00);

INSERT INTO payments VALUES
  (501, 101, 'card', 'succeeded', 120.00),
  (502, 102, 'upi', 'succeeded', 85.50),
  (503, 104, 'card', 'succeeded', 150.00),
  (504, 105, 'card', 'failed', 60.00);
`;

const SCHEMA_TABLES = [
  {
    name: "customers",
    columns: ["customer_id", "name", "email", "city", "created_at"],
    sampleRows: [
      "1, 'Asha Nair', 'asha@example.com', 'Bengaluru'",
      "2, 'Marcus Chen', 'marcus@example.com', 'Seattle'",
    ],
  },
  {
    name: "orders",
    columns: ["order_id", "customer_id", "status", "total_amount", "order_date"],
    sampleRows: [
      "101, 1, 'completed', 120.00, '2026-02-01'",
      "103, 1, 'pending', 45.00, '2026-02-05'",
    ],
  },
  {
    name: "order_items",
    columns: ["item_id", "order_id", "product_name", "quantity", "unit_price"],
    sampleRows: [
      "1, 101, 'Mechanical Keyboard', 1, 90.00",
      "2, 101, 'USB-C Cable', 2, 15.00",
    ],
  },
  {
    name: "payments",
    columns: ["payment_id", "order_id", "method", "payment_status", "paid_amount"],
    sampleRows: [
      "501, 101, 'card', 'succeeded', 120.00",
      "503, 104, 'card', 'succeeded', 150.00",
    ],
  },
];

const SQL_CHALLENGES: SqlChallenge[] = [
  {
    id: "sql-inner-join",
    title: "Paid Orders with Customer & Method",
    difficulty: "easy",
    scenario:
      "You are verifying checkout reconciliation across customers, orders, and payment records.",
    tasks: [
      "Join orders, customers, and payments.",
      "Filter to rows where payment_status is 'succeeded'.",
    ],
    expected_result:
      "Return 4 columns: order_id, name, method, paid_amount for succeeded payments.",
    hint: "Use INNER JOIN on customer_id and order_id, then filter with WHERE p.payment_status = 'succeeded'.",
    starterSql:
      "SELECT o.order_id, c.name, p.method, p.paid_amount\nFROM orders o\nINNER JOIN customers c ON o.customer_id = c.customer_id\nINNER JOIN payments p ON o.order_id = p.order_id\nWHERE ",
    solutionSql:
      "SELECT o.order_id, c.name, p.method, p.paid_amount\nFROM orders o\nINNER JOIN customers c ON o.customer_id = c.customer_id\nINNER JOIN payments p ON o.order_id = p.order_id\nWHERE p.payment_status = 'succeeded';",
    solutionNote:
      "INNER JOIN keeps only orders that have both a valid customer and a payment row matching 'succeeded'.",
  },
  {
    id: "sql-orphan-orders",
    title: "Find Unpaid / Orphan Orders",
    difficulty: "easy",
    scenario:
      "QA suspects some orders were created without any corresponding payment attempt.",
    tasks: [
      "Use a LEFT JOIN from orders to payments.",
      "Filter for orders that have no matching payment row.",
    ],
    expected_result:
      "Return 3 columns: order_id, status, total_amount for unpaid orders.",
    hint: "After LEFT JOIN payments p ON o.order_id = p.order_id, check WHERE p.payment_id IS NULL.",
    starterSql:
      "SELECT o.order_id, o.status, o.total_amount\nFROM orders o\nLEFT JOIN payments p ON o.order_id = p.order_id\nWHERE ",
    solutionSql:
      "SELECT o.order_id, o.status, o.total_amount\nFROM orders o\nLEFT JOIN payments p ON o.order_id = p.order_id\nWHERE p.payment_id IS NULL;",
    solutionNote:
      "LEFT JOIN preserves all orders; unmatched right-table columns become NULL, which IS NULL isolates.",
  },
  {
    id: "sql-customers-no-orders",
    title: "Customers Without Any Orders",
    difficulty: "medium",
    scenario:
      "Before a retention campaign, QA needs to verify which registered customers have zero orders.",
    tasks: [
      "LEFT JOIN customers to orders on customer_id.",
      "Filter out customers who have placed at least one order.",
    ],
    expected_result:
      "Return 3 columns: customer_id, name, email for customers with zero orders.",
    hint: "Check WHERE o.order_id IS NULL after the LEFT JOIN.",
    starterSql:
      "SELECT c.customer_id, c.name, c.email\nFROM customers c\nLEFT JOIN orders o ON c.customer_id = o.customer_id\n",
    solutionSql:
      "SELECT c.customer_id, c.name, c.email\nFROM customers c\nLEFT JOIN orders o ON c.customer_id = o.customer_id\nWHERE o.order_id IS NULL;",
    solutionNote:
      "Filtering on o.order_id IS NULL finds customers with no matching rows in orders.",
  },
  {
    id: "sql-duplicate-emails",
    title: "Detect Duplicate Customer Emails",
    difficulty: "medium",
    scenario:
      "A migration script may have allowed duplicate email addresses into the customers table.",
    tasks: [
      "Group customers by email.",
      "Filter groups that appear more than once.",
    ],
    expected_result:
      "Return 2 columns: email and email_count for any email appearing > 1 time.",
    hint: "Use GROUP BY email followed by HAVING COUNT(*) > 1.",
    starterSql:
      "SELECT email, COUNT(*) AS email_count\nFROM customers\nGROUP BY email\n",
    solutionSql:
      "SELECT email, COUNT(*) AS email_count\nFROM customers\nGROUP BY email\nHAVING COUNT(*) > 1;",
    solutionNote:
      "WHERE filters individual rows before grouping; HAVING filters aggregated groups after COUNT(*).",
  },
  {
    id: "sql-order-revenue",
    title: "Order Line-Item Totals (Ordered)",
    difficulty: "medium",
    scenario:
      "QA is validating cart calculations by summing line items per order.",
    tasks: [
      "Aggregate quantity and (quantity * unit_price) per order_id.",
      "Sort the output by order_id ascending.",
    ],
    expected_result:
      "Return 3 columns: order_id, total_units, computed_total ordered by order_id ASC.",
    hint: "Use SUM(quantity) and SUM(quantity * unit_price) with GROUP BY order_id ORDER BY order_id ASC.",
    starterSql:
      "SELECT order_id, SUM(quantity) AS total_units, SUM(quantity * unit_price) AS computed_total\nFROM order_items\nGROUP BY order_id\nORDER BY order_id ASC;",
    solutionSql:
      "SELECT order_id, SUM(quantity) AS total_units, SUM(quantity * unit_price) AS computed_total\nFROM order_items\nGROUP BY order_id\nORDER BY order_id ASC;",
    solutionNote:
      "Multiplying quantity * unit_price inside SUM() ensures accurate line-item totals per order.",
    orderByMatters: true,
  },
  {
    id: "sql-payment-mismatch",
    title: "Detect Paid Amount vs Order Total Mismatch",
    difficulty: "hard",
    scenario:
      "A partial-payment bug caused some completed orders to record a succeeded payment lower than total_amount.",
    tasks: [
      "Join orders and payments on order_id.",
      "Filter to completed orders with succeeded payments where total_amount != paid_amount.",
    ],
    expected_result:
      "Return 3 columns: order_id, total_amount, paid_amount for mismatched completed orders.",
    hint: "Use AND o.total_amount <> p.paid_amount in the WHERE clause.",
    starterSql:
      "SELECT o.order_id, o.total_amount, p.paid_amount\nFROM orders o\nINNER JOIN payments p ON o.order_id = p.order_id\nWHERE o.status = 'completed'\n  AND p.payment_status = 'succeeded'\n  AND ",
    solutionSql:
      "SELECT o.order_id, o.total_amount, p.paid_amount\nFROM orders o\nINNER JOIN payments p ON o.order_id = p.order_id\nWHERE o.status = 'completed'\n  AND p.payment_status = 'succeeded'\n  AND o.total_amount <> p.paid_amount;",
    solutionNote:
      "Comparing o.total_amount <> p.paid_amount catches silent partial-capture discrepancies on completed orders.",
  },
];

function normalizeRows(
  res: QueryExecResult | undefined,
  orderByMatters: boolean
): string[] {
  if (!res) return [];
  const rows = res.values.map((row) =>
    JSON.stringify(row.map((cell) => (cell === null ? null : String(cell))))
  );
  return orderByMatters ? rows : [...rows].sort();
}

export function SqlRunnerTab({
  genDifficulty,
  generateNonce,
  onGeneratingChange,
}: SqlRunnerTabProps) {
  const sqlModuleRef = useRef<SqlJsStatic | null>(null);
  const dbRef = useRef<Database | null>(null);
  const lastNonceRef = useRef(0);

  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [hintOpen, setHintOpen] = useState(false);
  const [solutionOpen, setSolutionOpen] = useState(false);

  const [challengeList, setChallengeList] =
    useState<SqlChallenge[]>(SQL_CHALLENGES);
  const [generatedCount, setGeneratedCount] = useState(0);
  const [genError, setGenError] = useState<string | null>(null);

  const [challengeIdx, setChallengeIdx] = useState(0);
  const [query, setQuery] = useState(SQL_CHALLENGES[0].starterSql);
  const [result, setResult] = useState<QueryExecResult | null>(null);
  const [execTimeMs, setExecTimeMs] = useState<number | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [checkResult, setCheckResult] = useState<{
    passed: boolean;
    message: string;
  } | null>(null);

  const activeChallenge = challengeList[challengeIdx] ?? challengeList[0];

  const resetDatabase = useCallback(() => {
    if (!sqlModuleRef.current) return;
    dbRef.current?.close();
    const db = new sqlModuleRef.current.Database();
    db.run(SEED_SQL);
    dbRef.current = db;
    setQueryError(null);
    setCheckResult(null);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const initSqlJs = (await import("sql.js")).default;
        const SQL = await initSqlJs({
          locateFile: () => "/sql-wasm.wasm",
        });
        if (cancelled) return;
        sqlModuleRef.current = SQL;
        const db = new SQL.Database();
        db.run(SEED_SQL);
        dbRef.current = db;
        setDbReady(true);
      } catch (err) {
        if (!cancelled) {
          setDbError(
            err instanceof Error ? err.message : "Failed to initialize sql.js"
          );
        }
      }
    }

    void init();
    queueMicrotask(() => {
      if (cancelled) return;
      const saved = loadGeneratedSandboxes();
      if (saved.sql.length > 0) {
        setChallengeList([...saved.sql, ...SQL_CHALLENGES]);
        setGeneratedCount(saved.sql.length);
        setQuery(saved.sql[0].starterSql);
      }
    });
    return () => {
      cancelled = true;
      dbRef.current?.close();
    };
  }, []);

  const handleSelectChallenge = useCallback(
    (idx: number, list: SqlChallenge[] = challengeList) => {
      setChallengeIdx(idx);
      setQuery(list[idx]?.starterSql ?? "");
      setResult(null);
      setExecTimeMs(null);
      setQueryError(null);
      setCheckResult(null);
      setHintOpen(false);
      setSolutionOpen(false);
    },
    [challengeList]
  );

  useEffect(() => {
    if (generateNonce === 0 || generateNonce === lastNonceRef.current) return;
    lastNonceRef.current = generateNonce;

    let cancelled = false;
    async function runGen() {
      onGeneratingChange(true);
      setGenError(null);
      try {
        const res = await fetch("/api/sandboxes/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "sql",
            difficulty: genDifficulty,
            existingTitles: challengeList.map((c) => c.title),
            sqlSchema: SEED_SQL,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to generate SQL task.");
        }
        if (cancelled) return;
        const created = data.challenge as SqlChallenge;
        const nextGenerated = appendGeneratedSqlChallenge(created);
        const nextList = [...nextGenerated, ...SQL_CHALLENGES];
        setChallengeList(nextList);
        setGeneratedCount(nextGenerated.length);
        handleSelectChallenge(0, nextList);
      } catch (err) {
        if (!cancelled) {
          setGenError(
            err instanceof Error ? err.message : "Failed to generate SQL task."
          );
        }
      } finally {
        if (!cancelled) {
          onGeneratingChange(false);
        }
      }
    }

    void runGen();
    return () => {
      cancelled = true;
    };
  }, [
    challengeList,
    genDifficulty,
    generateNonce,
    handleSelectChallenge,
    onGeneratingChange,
  ]);

  const handleClearGenerated = () => {
    clearGeneratedSandboxes("sql");
    setChallengeList(SQL_CHALLENGES);
    setGeneratedCount(0);
    handleSelectChallenge(0, SQL_CHALLENGES);
  };

  const runQuery = useCallback(() => {
    if (!dbRef.current) return null;
    setQueryError(null);
    setCheckResult(null);

    const start = performance.now();
    try {
      const results = dbRef.current.exec(query);
      const elapsed = Math.round((performance.now() - start) * 100) / 100;
      setExecTimeMs(elapsed);
      const first = results[0] ?? { columns: [], values: [] };
      setResult(first);
      return first;
    } catch (err) {
      setResult(null);
      setExecTimeMs(null);
      setQueryError(err instanceof Error ? err.message : "SQL execution error");
      return null;
    }
  }, [query]);

  const handleCheckAnswer = () => {
    if (!sqlModuleRef.current || !dbRef.current) return;
    const userRes = runQuery();
    if (!userRes) return;

    const cleanDb = new sqlModuleRef.current.Database();
    try {
      cleanDb.run(SEED_SQL);
      const expectedRes = cleanDb.exec(activeChallenge.solutionSql)[0];
      const orderMatters = Boolean(activeChallenge.orderByMatters);

      const userRows = normalizeRows(userRes, orderMatters);
      const expectedRows = normalizeRows(expectedRes, orderMatters);

      const colsMatch =
        userRes.columns.length === (expectedRes?.columns.length ?? 0);
      const rowsMatch =
        userRows.length === expectedRows.length &&
        userRows.every((r, i) => r === expectedRows[i]);

      if (colsMatch && rowsMatch) {
        setCheckResult({
          passed: true,
          message: `Passed: returned ${userRows.length} matching row(s).`,
        });
      } else {
        setCheckResult({
          passed: false,
          message: `Mismatch: expected ${expectedRows.length} row(s) with ${
            expectedRes?.columns.length ?? 0
          } column(s), got ${userRows.length} row(s) with ${
            userRes.columns.length
          } column(s).`,
        });
      }
    } finally {
      cleanDb.close();
    }
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* Mobile / Tablet Compact Challenge Selector */}
      <div className="lg:hidden border-b border-subtle bg-page p-4 space-y-2">
        <div className="flex items-center gap-2">
          <select
            aria-label="Select SQL challenge"
            value={challengeIdx}
            onChange={(e) => handleSelectChallenge(Number(e.target.value))}
            className="flex-1 min-w-0 rounded border border-subtle bg-surface px-3 py-2 text-base text-primary focus:outline-none focus:border-accent"
          >
            {challengeList.map((ch, idx) => (
              <option key={ch.id} value={idx}>
                {idx + 1}. {ch.title}
              </option>
            ))}
          </select>
          {generatedCount > 0 && (
            <button
              type="button"
              onClick={handleClearGenerated}
              className="font-mono text-xs text-secondary hover:text-primary px-2 py-1.5 cursor-pointer shrink-0"
            >
              Clear
            </button>
          )}
        </div>
        {genError && <p className="text-xs text-missed">{genError}</p>}
      </div>

      {/* 3-Pane IDE Layout */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[20%_35%_45%] lg:divide-x divide-subtle">
        {/* Left Pane: Challenges List */}
        <aside className="hidden lg:flex flex-col justify-between bg-page p-4 lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto">
          <div className="space-y-2">
            <div className="font-mono text-[11px] uppercase tracking-wider text-secondary px-1">
              Challenges
            </div>
            {genError && (
              <p className="text-xs text-missed px-1">{genError}</p>
            )}
            <div className="space-y-1">
              {challengeList.map((ch, idx) => {
                const isActive = idx === challengeIdx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleSelectChallenge(idx)}
                    className={`w-full text-left px-3 py-2.5 rounded-r border-l-2 transition-colors cursor-pointer ${
                      isActive
                        ? "bg-accent-tint border-accent"
                        : "border-transparent hover:bg-surface"
                    }`}
                  >
                    <div
                      className={`text-xs font-medium leading-snug ${
                        isActive ? "text-accent" : "text-primary"
                      }`}
                    >
                      {ch.title}
                    </div>
                    <span className="inline-block mt-1 font-mono text-[10px] px-1.5 py-0.5 rounded border border-subtle bg-surface text-secondary">
                      {DIFFICULTY_LABEL[ch.difficulty]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {generatedCount > 0 && (
            <div className="pt-4 border-t border-subtle px-1">
              <button
                type="button"
                onClick={handleClearGenerated}
                className="font-mono text-xs text-secondary hover:text-primary cursor-pointer"
              >
                Clear Generated
              </button>
            </div>
          )}
        </aside>

        {/* Middle Pane: Brief + Database Schema */}
        <section className="bg-surface p-5 sm:p-6 space-y-5 lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto border-b lg:border-b-0 border-subtle">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-subtle">
            <h2 className="text-base font-semibold text-primary">
              {activeChallenge.title}
            </h2>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-subtle bg-page text-secondary shrink-0">
              {DIFFICULTY_LABEL[activeChallenge.difficulty]}
            </span>
          </div>

          <div className="space-y-4">
            <div className="space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                Scenario
              </div>
              <p className="text-sm text-primary leading-relaxed">
                {activeChallenge.scenario}
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                Your Task
              </div>
              <ul className="space-y-1 text-sm text-primary leading-relaxed">
                {activeChallenge.tasks.map((task, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono text-accent">•</span>
                    <span>{task}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
                Expected Result
              </div>
              <p className="text-sm text-primary leading-relaxed">
                {activeChallenge.expected_result}
              </p>
            </div>
          </div>

          {/* Database Schema */}
          <div className="pt-4 border-t border-subtle space-y-3">
            <div className="font-mono text-[11px] uppercase tracking-wider text-secondary">
              Database Schema
            </div>
            <div className="space-y-2.5">
              {SCHEMA_TABLES.map((table) => (
                <div
                  key={table.name}
                  className="p-3 rounded border border-subtle bg-page space-y-1 font-mono text-[11px] overflow-x-auto"
                >
                  <div className="text-primary font-semibold">{table.name}</div>
                  <div className="text-accent">
                    {table.columns.join(" · ")}
                  </div>
                  <div className="pt-1 border-t border-subtle/70 space-y-0.5 text-[10px] text-secondary">
                    {table.sampleRows.map((row, idx) => (
                      <div key={idx} className="whitespace-nowrap">
                        ({row})
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right Pane: SQL Editor (top) + Query Output (bottom) */}
        <section className="bg-surface flex flex-col divide-y divide-subtle lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto">
          <div className="p-5 sm:p-6 space-y-4">
            {dbError && (
              <p className="text-xs text-missed font-medium">
                Database init error: {dbError}
              </p>
            )}

            <textarea
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  runQuery();
                }
              }}
              rows={7}
              spellCheck={false}
              placeholder="Write your SQL query here..."
              className="w-full rounded border border-subtle bg-page p-4 font-mono text-base sm:text-[13px] leading-relaxed text-primary focus:outline-none focus:border-accent"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!dbReady}
                  onClick={runQuery}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Run Query</span>
                </button>
                <button
                  type="button"
                  disabled={!dbReady}
                  onClick={handleCheckAnswer}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-primary transition-colors cursor-pointer disabled:opacity-45"
                >
                  <Check className="w-3.5 h-3.5 text-solid" />
                  <span>Check Answer</span>
                </button>
                <button
                  type="button"
                  disabled={!dbReady}
                  onClick={resetDatabase}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-secondary hover:text-primary transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setHintOpen((prev) => !prev)}
                  className="font-mono text-xs text-secondary hover:text-primary cursor-pointer"
                >
                  {hintOpen ? "Hide Hint" : "Show Hint"}
                </button>
                <button
                  type="button"
                  onClick={() => setSolutionOpen((prev) => !prev)}
                  className="font-mono text-xs text-accent hover:text-accent-hover cursor-pointer"
                >
                  {solutionOpen ? "Hide Solution" : "Show Solution"}
                </button>
              </div>
            </div>

            {hintOpen && (
              <div className="p-3 rounded border border-subtle bg-page text-xs text-primary leading-relaxed">
                <span className="font-mono text-[11px] uppercase tracking-wider text-secondary mr-2">
                  Hint:
                </span>
                {activeChallenge.hint}
              </div>
            )}

            {solutionOpen && (
              <div className="p-4 rounded border border-subtle bg-page space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
                  Working Query
                </div>
                <pre className="font-mono text-xs text-primary overflow-x-auto leading-relaxed">
                  {activeChallenge.solutionSql}
                </pre>
                <p className="text-xs text-secondary leading-relaxed">
                  {activeChallenge.solutionNote}
                </p>
              </div>
            )}
          </div>

          {/* Query Output Section */}
          <div className="p-5 sm:p-6 space-y-3 flex-1">
            <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-secondary">
              <span>Query Output</span>
              {execTimeMs !== null && <span>{execTimeMs} ms</span>}
            </div>

            {checkResult && (
              <div
                className={`px-3.5 py-2.5 rounded border flex items-center gap-2 text-xs font-medium ${
                  checkResult.passed
                    ? "border-solid/40 bg-solid/5 text-solid"
                    : "border-missed/40 bg-missed/5 text-missed"
                }`}
              >
                {checkResult.passed ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <X className="w-4 h-4 shrink-0" />
                )}
                <span>{checkResult.message}</span>
              </div>
            )}

            {queryError && (
              <div className="px-3.5 py-2.5 rounded border border-missed/40 bg-missed/5 text-xs text-missed font-mono">
                {queryError}
              </div>
            )}

            {result ? (
              result.columns.length === 0 ? (
                <p className="font-mono text-xs text-secondary">
                  Query executed with 0 rows returned.
                </p>
              ) : (
                <div className="border border-subtle rounded overflow-x-auto">
                  <table className="w-full text-left border-collapse font-mono text-xs">
                    <thead>
                      <tr className="bg-page border-b border-subtle">
                        {result.columns.map((col) => (
                          <th
                            key={col}
                            className="px-3 py-2 font-semibold text-primary border-r last:border-r-0 border-subtle whitespace-nowrap"
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-subtle">
                      {result.values.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-page/50">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className="px-3 py-2 text-primary border-r last:border-r-0 border-subtle whitespace-nowrap"
                            >
                              {cell === null ? (
                                <span className="text-secondary italic">
                                  NULL
                                </span>
                              ) : (
                                String(cell)
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <p className="text-xs text-secondary">
                Run a query to inspect table results here.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
