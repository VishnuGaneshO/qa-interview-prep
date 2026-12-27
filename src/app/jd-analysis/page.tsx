import conceptsData from "../../../data/concepts.json";
import { JdAnalysisClient } from "@/components/JdAnalysisClient";
import type { Concept } from "@/types/schema";

export default function JdAnalysisPage() {
  const concepts = conceptsData as Concept[];
  return <JdAnalysisClient staticConcepts={concepts} />;
}
