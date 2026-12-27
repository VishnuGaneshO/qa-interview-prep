import conceptsData from "../../../data/concepts.json";
import syncMetaData from "../../../data/sync-meta.json";
import { InterviewClient } from "@/components/InterviewClient";
import type { Concept, SyncMeta } from "@/types/schema";

export default function InterviewPage() {
  const concepts = conceptsData as Concept[];
  const syncMeta = syncMetaData as SyncMeta;
  return <InterviewClient staticConcepts={concepts} syncMeta={syncMeta} />;
}
