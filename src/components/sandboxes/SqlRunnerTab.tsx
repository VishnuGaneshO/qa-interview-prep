"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import type { Database, QueryExecResult, SqlJsStatic } from "sql.js";

interface SqlChallenge {
  id: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  prompt: string;
  starterSql: string;
  solutionSql: string;
  orderByMatters?: boolean;
}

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
    cols: "customer_id, name, email, city, created_at",
  },
  {
    name: "orders",
    cols: "order_id, customer_id, status, total_amount, order_date",
  },
  {
    name: "order_items",
    cols: "item_id, order_id, product_name, quantity, unit_price",
  },
  {
    name: "payments",
    cols: "payment_id, order_id, method, payment_status, paid_amount",
  },
];

const SQL_CHALLENGES: SqlChallenge[] = [
  {
    id: "sql-inner-join",
    title: "Paid Orders with Customer & Method",
    difficulty: "easy",
    prompt:
      "Return order_id, customer name, payment method, and paid_amount for all orders that have a 'succeeded' payment.",
    starterSql:
      "SELECT o.order_id, c.name, p.method, p.paid_amount\nFROM orders o\nINNER JOIN customers c ON o.customer_id = c.customer_id\nINNER JOIN payments p ON o.order_id = p.order_id\nWHERE p.payment_status = 'succeeded';",
    solutionSql:
      "SELECT o.order_id, c.name, p.method, p.paid_amount\nFROM orders o\nINNER JOIN customers c ON o.customer_id = c.customer_id\nINNER JOIN payments p ON o.order_id = p.order_id\nWHERE p.payment_status = 'succeeded';",
  },
  {
    id: "sql-orphan-orders",
    title: "Find Unpaid / Orphan Orders",
    difficulty: "easy",
    prompt:
      "Use a LEFT JOIN to find all orders (order_id, status, total_amount) that have NO matching record in the payments table.",
    starterSql:
      "SELECT o.order_id, o.status, o.total_amount\nFROM orders o\nLEFT JOIN payments p ON o.order_id = p.order_id\nWHERE ",
    solutionSql:
      "SELECT o.order_id, o.status, o.total_amount\nFROM orders o\nLEFT JOIN payments p ON o.order_id = p.order_id\nWHERE p.payment_id IS NULL;",
  },
  {
    id: "sql-customers-no-orders",
    title: "Customers Without Any Orders",
    difficulty: "medium",
    prompt:
      "Find customer_id, name, and email for customers who have never placed an order.",
    starterSql:
      "SELECT c.customer_id, c.name, c.email\nFROM customers c\nLEFT JOIN orders o ON c.customer_id = o.customer_id\n",
    solutionSql:
      "SELECT c.customer_id, c.name, c.email\nFROM customers c\nLEFT JOIN orders o ON c.customer_id = o.customer_id\nWHERE o.order_id IS NULL;",
  },
  {
    id: "sql-duplicate-emails",
    title: "Detect Duplicate Customer Emails",
    difficulty: "medium",
    prompt:
      "Write a QA data-integrity query to return any email that appears more than once in customers, along with its duplicate count (alias as email_count).",
    starterSql:
      "SELECT email, COUNT(*) AS email_count\nFROM customers\nGROUP BY email\n",
    solutionSql:
      "SELECT email, COUNT(*) AS email_count\nFROM customers\nGROUP BY email\nHAVING COUNT(*) > 1;",
  },
  {
    id: "sql-order-revenue",
    title: "Order Line-Item Totals (Ordered)",
    difficulty: "medium",
    prompt:
      "Compute total_units (SUM of quantity) and computed_total (SUM of quantity * unit_price) per order_id from order_items, ordered by order_id ASC.",
    starterSql:
      "SELECT order_id, SUM(quantity) AS total_units, SUM(quantity * unit_price) AS computed_total\nFROM order_items\nGROUP BY order_id\nORDER BY order_id ASC;",
    solutionSql:
      "SELECT order_id, SUM(quantity) AS total_units, SUM(quantity * unit_price) AS computed_total\nFROM order_items\nGROUP BY order_id\nORDER BY order_id ASC;",
    orderByMatters: true,
  },
  {
    id: "sql-payment-mismatch",
    title: "Detect Paid Amount vs Order Total Mismatch",
    difficulty: "hard",
    prompt:
      "Find completed orders (order_id, total_amount, paid_amount) where the succeeded payment's paid_amount does not equal orders.total_amount.",
    starterSql:
      "SELECT o.order_id, o.total_amount, p.paid_amount\nFROM orders o\nINNER JOIN payments p ON o.order_id = p.order_id\nWHERE o.status = 'completed'\n  AND p.payment_status = 'succeeded'\n  AND ",
    solutionSql:
      "SELECT o.order_id, o.total_amount, p.paid_amount\nFROM orders o\nINNER JOIN payments p ON o.order_id = p.order_id\nWHERE o.status = 'completed'\n  AND p.payment_status = 'succeeded'\n  AND o.total_amount <> p.paid_amount;",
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

export function SqlRunnerTab() {
  const sqlModuleRef = useRef<SqlJsStatic | null>(null);
  const dbRef = useRef<Database | null>(null);

  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [schemaOpen, setSchemaOpen] = useState(true);
  const [solutionOpen, setSolutionOpen] = useState(false);

  const [challengeIdx, setChallengeIdx] = useState(0);
  const [query, setQuery] = useState(SQL_CHALLENGES[0].starterSql);
  const [result, setResult] = useState<QueryExecResult | null>(null);
  const [execTimeMs, setExecTimeMs] = useState<number | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [checkResult, setCheckResult] = useState<{
    passed: boolean;
    message: string;
  } | null>(null);

  const activeChallenge = SQL_CHALLENGES[challengeIdx];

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
    return () => {
      cancelled = true;
      dbRef.current?.close();
    };
  }, []);

  const handleSelectChallenge = (idx: number) => {
    setChallengeIdx(idx);
    setQuery(SQL_CHALLENGES[idx].starterSql);
    setResult(null);
    setExecTimeMs(null);
    setQueryError(null);
    setCheckResult(null);
    setSolutionOpen(false);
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
    <div className="space-y-5">
      {/* Challenge Selector */}
      <div className="flex flex-wrap gap-2">
        {SQL_CHALLENGES.map((ch, idx) => (
          <button
            key={ch.id}
            type="button"
            onClick={() => handleSelectChallenge(idx)}
            className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
              idx === challengeIdx
                ? "bg-primary text-white border-primary"
                : "bg-surface text-primary border-subtle hover:bg-page"
            }`}
          >
            <span className="font-mono mr-1.5">#{idx + 1}</span>
            {ch.title}
          </button>
        ))}
      </div>

      {/* Collapsible Schema Bar */}
      <div className="bg-surface border border-subtle rounded-md overflow-hidden">
        <button
          type="button"
          onClick={() => setSchemaOpen((prev) => !prev)}
          className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-page/60 transition-colors cursor-pointer"
        >
          <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
            Schema Reference (SQLite In-Memory)
          </span>
          {schemaOpen ? (
            <ChevronUp className="w-4 h-4 text-secondary" />
          ) : (
            <ChevronDown className="w-4 h-4 text-secondary" />
          )}
        </button>
        {schemaOpen && (
          <div className="px-4 py-3 border-t border-subtle bg-page grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[11px]">
            {SCHEMA_TABLES.map((t) => (
              <div key={t.name} className="text-secondary">
                <span className="text-primary font-semibold">{t.name}</span>(
                {t.cols})
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Challenge Prompt + SQL Editor */}
      <section className="bg-surface border border-subtle rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-primary">
                {activeChallenge.title}
              </h2>
              <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded border border-subtle bg-page text-secondary">
                {activeChallenge.difficulty}
              </span>
            </div>
            <p className="text-sm text-secondary mt-1">
              {activeChallenge.prompt}
            </p>
          </div>
        </div>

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
          rows={6}
          spellCheck={false}
          placeholder="Write your SQL query here..."
          className="w-full rounded border border-subtle bg-page p-3 font-mono text-xs leading-relaxed text-primary focus:outline-none focus:border-accent"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!dbReady}
              onClick={runQuery}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Query (Ctrl+Enter)</span>
            </button>
            <button
              type="button"
              disabled={!dbReady}
              onClick={handleCheckAnswer}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-primary transition-colors cursor-pointer disabled:opacity-45"
            >
              <Check className="w-3.5 h-3.5 text-solid" />
              <span>Check Answer</span>
            </button>
            <button
              type="button"
              disabled={!dbReady}
              onClick={resetDatabase}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-secondary hover:text-primary transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset DB</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSolutionOpen((prev) => !prev)}
            className="font-mono text-xs text-accent hover:text-accent-hover cursor-pointer"
          >
            {solutionOpen ? "Hide Solution" : "Reference Solution"}
          </button>
        </div>

        {solutionOpen && (
          <pre className="p-3 rounded border border-subtle bg-page font-mono text-xs text-primary overflow-x-auto">
            {activeChallenge.solutionSql}
          </pre>
        )}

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
      </section>

      {/* Results Table */}
      {result && (
        <section className="bg-surface border border-subtle rounded-md overflow-hidden">
          <div className="px-4 py-2.5 border-b border-subtle flex items-center justify-between font-mono text-[11px] text-secondary">
            <span>
              Rows: <span className="text-primary">{result.values.length}</span>
            </span>
            {execTimeMs !== null && <span>Executed in {execTimeMs} ms</span>}
          </div>

          {result.columns.length === 0 ? (
            <div className="p-4 font-mono text-xs text-secondary">
              Query executed with 0 rows returned.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono text-xs">
                <thead>
                  <tr className="bg-page border-b border-subtle">
                    {result.columns.map((col) => (
                      <th
                        key={col}
                        className="px-3.5 py-2 font-semibold text-primary border-r last:border-r-0 border-subtle"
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
                          className="px-3.5 py-2 text-primary border-r last:border-r-0 border-subtle whitespace-nowrap"
                        >
                          {cell === null ? (
                            <span className="text-secondary italic">NULL</span>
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
          )}
        </section>
      )}
    </div>
  );
}
