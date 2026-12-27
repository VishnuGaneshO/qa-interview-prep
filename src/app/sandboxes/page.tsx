import bugChallengesData from "../../../data/bug-challenges.json";
import conceptsData from "../../../data/concepts.json";
import manualDrillsData from "../../../data/manual-drills.json";
import syncMetaData from "../../../data/sync-meta.json";
import { SandboxesClient } from "@/components/sandboxes/SandboxesClient";
import type {
  BugChallenge,
  Concept,
  ManualDrill,
  SyncMeta,
} from "@/types/schema";

export default function SandboxesPage() {
  return (
    <SandboxesClient
      staticConcepts={conceptsData as Concept[]}
      syncMeta={syncMetaData as SyncMeta}
      bugChallenges={bugChallengesData as BugChallenge[]}
      manualDrills={manualDrillsData as ManualDrill[]}
    />
  );
}
