import conceptsData from "../../../data/concepts.json";
import { QuestionsClient } from "@/components/QuestionsClient";
import type { Concept } from "@/types/schema";

export default function QuestionsPage() {
  const concepts = conceptsData as Concept[];
  return <QuestionsClient staticConcepts={concepts} />;
}
