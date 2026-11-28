import { apiJson } from "@/lib/api/client";

export type PublicNote = {
  id: number;
  project_id: number | null;
  kind: "note" | "progress";
  title: string;
  body_md: string;
  next_step: string;
  tags: string[] | null;
  status: "draft" | "published";
  happened_at: string;
  created_at: string;
  updated_at: string;
};

export function listPublicNotes() {
  return apiJson<{ items: PublicNote[]; total: number }>("/api/notes", { cache: "no-store" });
}
