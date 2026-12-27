"use client";

import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { JavaSandbox } from "@/components/sandboxes/JavaSandbox";
import { ManualDrillsTab } from "@/components/sandboxes/ManualDrillsTab";
import { SpotBugTab } from "@/components/sandboxes/SpotBugTab";
import { SqlRunnerTab } from "@/components/sandboxes/SqlRunnerTab";
import type { JavaChallenge } from "@/lib/javaTypes";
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
  javaChallenges: JavaChallenge[];
}

type SandboxTab = "sql" | "bug" | "manual" | "java";
export type SandboxDifficulty = "Core" | "Intermediate" | "Advanced";

export function SandboxesClient({
  bugChallenges,
  manualDrills,
  javaChallenges,
}: SandboxesClientProps) {
  const [activeTab, setActiveTab] = useState<SandboxTab>("sql");
  const [genDifficulty, setGenDifficulty] =
    useState<SandboxDifficulty>("Intermediate");
  const [javaTaskType, setJavaTaskType] = useState<
    "java-coding" | "java-output"
  >("java-coding");
  const [generating, setGenerating] = useState(false);
  const [generateNonce, setGenerateNonce] = useState(0);

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col">
      {/* Slim Sub-Header Bar */}
      <div className="bg-surface w-full border-b border-subtle px-4 sm:px-6 lg:px-10 xl:px-12 flex flex-wrap items-center justify-between gap-3">
        {/* Left: 4 Tabs */}
        <div className="flex items-center gap-6 overflow-x-auto overflow-y-hidden sm:overflow-visible [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              { id: "sql", label: "SQL Runner" },
              { id: "bug", label: "Spot the Bug" },
              { id: "manual", label: "Manual Testing Drills" },
              { id: "java", label: "Java Programming" },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-3.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? "text-accent after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2px] after:bg-accent"
                    : "text-secondary hover:text-primary"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Right: Difficulty Dropdown + Java Task Picker + Generate New Task */}
        <div className="flex flex-wrap items-center gap-2 py-2">
          <select
            aria-label="Generated task difficulty"
            value={genDifficulty}
            onChange={(e) =>
              setGenDifficulty(e.target.value as SandboxDifficulty)
            }
            className="rounded border border-subtle bg-page px-2.5 py-1.5 text-base sm:text-xs text-primary focus:outline-none focus:border-accent"
          >
            <option value="Core">Core</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>

          {activeTab === "java" && (
            <select
              aria-label="Generated Java task type"
              value={javaTaskType}
              onChange={(e) =>
                setJavaTaskType(
                  e.target.value as "java-coding" | "java-output"
                )
              }
              className="rounded border border-subtle bg-page px-2.5 py-1.5 text-base sm:text-xs text-primary focus:outline-none focus:border-accent"
            >
              <option value="java-coding">Coding</option>
              <option value="java-output">Predict Output</option>
            </select>
          )}

          <button
            type="button"
            disabled={generating}
            onClick={() => setGenerateNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-subtle bg-surface hover:bg-page text-xs font-medium text-accent hover:text-accent-hover transition-colors cursor-pointer disabled:opacity-50"
          >
            {generating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>{generating ? "Generating..." : "Generate New Task"}</span>
          </button>
        </div>
      </div>

      {/* 3-Pane Workspace Body */}
      <div className="flex-1 flex flex-col">
        {activeTab === "sql" && (
          <SqlRunnerTab
            genDifficulty={genDifficulty}
            generateNonce={generateNonce}
            onGeneratingChange={setGenerating}
          />
        )}
        {activeTab === "bug" && (
          <SpotBugTab
            initialChallenges={bugChallenges}
            generateNonce={generateNonce}
            onGeneratingChange={setGenerating}
          />
        )}
        {activeTab === "manual" && (
          <ManualDrillsTab
            drills={manualDrills}
            genDifficulty={genDifficulty}
            generateNonce={generateNonce}
            onGeneratingChange={setGenerating}
          />
        )}
        {activeTab === "java" && (
          <JavaSandbox
            initialChallenges={javaChallenges}
            genDifficulty={genDifficulty}
            genTaskType={javaTaskType}
            generateNonce={generateNonce}
            onGeneratingChange={setGenerating}
          />
        )}
      </div>
    </div>
  );
}
