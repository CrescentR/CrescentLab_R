import { apiJson } from "@/lib/api/client";

export type CollectionItem = {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  article_count: number;
};

export type CollectionInput = {
  id?: number;
  name: string;
  slug: string;
  description?: string;
  sort_order?: number;
};

export function listAdminCollections(search?: string) {
  const q = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
  return apiJson<{ items: CollectionItem[] }>(`/api/admin/collections${q}`);
}

export function createAdminCollection(input: CollectionInput) {
  return apiJson<CollectionItem>("/api/admin/collections", {
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

export function updateAdminCollection(input: CollectionInput & { id: number }) {
  return apiJson<CollectionItem>("/api/admin/collections/update", {
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

export function deleteAdminCollection(id: number) {
  return apiJson<{ success: boolean }>("/api/admin/collections/delete", {
    body: JSON.stringify({ id }),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}
