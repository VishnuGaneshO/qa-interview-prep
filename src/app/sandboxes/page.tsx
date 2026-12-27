import bugChallengesData from "../../../data/bug-challenges.json";
import conceptsData from "../../../data/concepts.json";
import manualDrillsData from "../../../data/manual-drills.json";
import syncMetaData from "../../../data/sync-meta.json";
import javaChallengesData from "@/data/java-challenges.json";
import { SandboxesClient } from "@/components/sandboxes/SandboxesClient";
import type { JavaChallenge } from "@/lib/javaTypes";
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
      javaChallenges={javaChallengesData as JavaChallenge[]}
    />
  );
}
