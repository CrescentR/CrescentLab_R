import type { Metadata } from "next";
import { NotesExperience } from "@/components/notes/notesExperience";
import { loadJournal } from "@/lib/journal";
export const metadata: Metadata = { title: "笔记 — Crescent Index", description: "长文与札记，按月份串起一个想法的生长过程。" };
export default async function NotesPage({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; collection?: string; entry?: string; project?: string }> }) {
  const [data, params] = await Promise.all([loadJournal(), searchParams]);
  const kind = params.kind === "article" || params.kind === "note" || params.kind === "progress" ? params.kind : "all";
  return <NotesExperience key={`${params.q || ""}:${kind}:${params.collection || ""}:${params.entry || ""}:${params.project || ""}`} data={data} initialQuery={params.q} initialKind={kind} initialCollection={params.collection} initialEntry={params.entry} initialProject={params.project} />;
}
