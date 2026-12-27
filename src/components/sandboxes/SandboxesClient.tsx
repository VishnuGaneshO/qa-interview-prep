"use client";

import { useState } from "react";
import { ManualDrillsTab } from "@/components/sandboxes/ManualDrillsTab";
import { SpotBugTab } from "@/components/sandboxes/SpotBugTab";
import { SqlRunnerTab } from "@/components/sandboxes/SqlRunnerTab";
import type {
  BugChallenge,
  Concept,
  ManualDrill,
  SyncMeta,
} from "@/types/schema";

interface SandboxesClientProps {
  staticConcepts?: Concept[];
  syncMeta?: SyncMeta;
  bugChallenges: BugChallenge[];
  manualDrills: ManualDrill[];
}

type SandboxTab = "sql" | "bug" | "manual";

export function SandboxesClient({
  bugChallenges,
  manualDrills,
}: SandboxesClientProps) {
  const [activeTab, setActiveTab] = useState<SandboxTab>("sql");

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-page">
      <main className="max-w-[860px] mx-auto px-6 py-8 md:py-10 space-y-6">
        <header className="space-y-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-primary">
              Interactive Sandboxes
            </h1>
            <p className="text-sm text-secondary mt-1">
              Hands-on SQL data validation, automation bug spotting, and manual
              test design drills.
            </p>
          </div>

          {/* Clean 3-Tab Switcher */}
          <div className="flex items-center gap-6 border-b border-subtle">
            {(
              [
                { id: "sql", label: "SQL Runner" },
                { id: "bug", label: "Spot the Bug" },
                { id: "manual", label: "Manual Testing Drills" },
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
      </main>
    </div>
  );
}
