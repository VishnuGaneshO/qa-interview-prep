"use client";

import { useEffect, useMemo, useState } from "react";
import { AppSidebar } from "@/components/AppSidebar";
import { ManualDrillsTab } from "@/components/sandboxes/ManualDrillsTab";
import { SpotBugTab } from "@/components/sandboxes/SpotBugTab";
import { SqlRunnerTab } from "@/components/sandboxes/SqlRunnerTab";
import {
  computeTopicReadiness,
  getAllConcepts,
  loadProgress,
} from "@/lib/storage";
import type {
  BugChallenge,
  Concept,
  ManualDrill,
  ProgressMap,
  SyncMeta,
} from "@/types/schema";

interface SandboxesClientProps {
  staticConcepts: Concept[];
  syncMeta?: SyncMeta;
  bugChallenges: BugChallenge[];
  manualDrills: ManualDrill[];
}

type SandboxTab = "sql" | "bug" | "manual";

export function SandboxesClient({
  staticConcepts,
  syncMeta,
  bugChallenges,
  manualDrills,
}: SandboxesClientProps) {
  const [activeTab, setActiveTab] = useState<SandboxTab>("sql");
  const [concepts, setConcepts] = useState<Concept[]>(staticConcepts);
  const [progress, setProgress] = useState<ProgressMap>({});

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setConcepts(getAllConcepts(staticConcepts));
      setProgress(loadProgress());
    });
    return () => {
      cancelled = true;
    };
  }, [staticConcepts]);

  const readiness = useMemo(
    () => computeTopicReadiness(concepts, progress),
    [concepts, progress]
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-page">
      <AppSidebar
        readiness={readiness}
        concepts={concepts}
        syncMeta={syncMeta}
      />

      <main className="flex-1 px-5 py-7 md:px-10 md:py-9">
        <div className="max-w-[860px] mx-auto space-y-6">
          <header className="space-y-4">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-primary">
                Interactive Sandboxes
              </h1>
              <p className="text-sm text-secondary mt-1">
                Hands-on SQL data validation, automation bug spotting, and
                timed manual testing drills.
              </p>
            </div>

            {/* Clean Horizontal Underline Tabs */}
            <div className="flex items-center gap-6 border-b border-subtle">
              {(
                [
                  { id: "sql", label: "SQL Runner" },
                  { id: "bug", label: "Spot the Bug" },
                  { id: "manual", label: "Manual Drills" },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer -mb-px ${
                      isActive
                        ? "border-accent text-primary"
                        : "border-transparent text-secondary hover:text-primary"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </header>

          {activeTab === "sql" && <SqlRunnerTab />}
          {activeTab === "bug" && (
            <SpotBugTab initialChallenges={bugChallenges} />
          )}
          {activeTab === "manual" && <ManualDrillsTab drills={manualDrills} />}
        </div>
      </main>
    </div>
  );
}
