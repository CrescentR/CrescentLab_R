import { apiJson } from "@/lib/api/client";

export type AdminTag = {
  id: number;
  name: string;
  slug: string;
  article_count: number;
  note_count: number;
};

export type TagInput = {
  id?: number;
  name: string;
  slug?: string;
};

export function listAdminTags(search?: string) {
  const q = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
  return apiJson<{ items: AdminTag[] }>(`/api/admin/tags${q}`);
}

export function createAdminTag(input: TagInput) {
  return apiJson<AdminTag>("/api/admin/tags", {
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

export function updateAdminTag(input: TagInput & { id: number }) {
  return apiJson<AdminTag>("/api/admin/tags/update", {
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

export function deleteAdminTag(id: number) {
  return apiJson<{ success: boolean }>("/api/admin/tags/delete", {
    body: JSON.stringify({ id }),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}
