import { apiJson } from "@/lib/api/client";

export type NoteKind = "note" | "progress";
export type NoteStatus = "draft" | "published";

export type Note = {
  id: number;
  project_id: number | null;
  kind: NoteKind;
  title: string;
  body_md: string;
  next_step: string;
  tags: string[] | null;
  status: NoteStatus;
  happened_at: string;
  created_at: string;
  updated_at: string;
};

export type NoteInput = {
  project_id: number | null;
  kind: NoteKind;
  title: string;
  body_md: string;
  next_step: string;
  tags: string[];
  status: NoteStatus;
  happened_at: string;
};

export type NoteListParams = {
  kind?: "" | NoteKind;
  status?: "" | NoteStatus;
  search?: string;
  project_id?: number;
};

export function listAdminNotes(params: NoteListParams = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const query = search.toString();
  return apiJson<{ items: Note[]; total: number }>(`/api/admin/notes${query ? `?${query}` : ""}`);
}

export function getAdminNote(id: number) {
  return apiJson<Note>(`/api/admin/notes/${id}`);
}

export function createAdminNote(input: NoteInput) {
  return apiJson<Note>("/api/admin/notes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function updateAdminNote(id: number, input: NoteInput) {
  return apiJson<Note>(`/api/admin/notes/${id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function deleteAdminNote(id: number) {
  return apiJson<{ success: boolean }>(`/api/admin/notes/${id}/delete`, { method: "POST" });
}
