import conceptsData from "../../../data/concepts.json";
import syncMetaData from "../../../data/sync-meta.json";
import { DashboardClient } from "@/components/DashboardClient";
import type { Concept, SyncMeta } from "@/types/schema";

export default function DashboardPage() {
  const concepts = conceptsData as Concept[];
  const syncMeta = syncMetaData as SyncMeta;
  return <DashboardClient staticConcepts={concepts} syncMeta={syncMeta} />;
}
