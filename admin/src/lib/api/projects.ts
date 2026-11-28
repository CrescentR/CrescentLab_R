import { apiFetch, apiJson } from "@/lib/api/client";
import type { Note } from "@/lib/api/notes";

export type ProjectPhase = "" | "research" | "building" | "live" | "waning";
export type ProjectStatus = "draft" | "published";
export type ClosureKind = "" | "archived" | "abandoned";

export type LatestProgress = {
  id: number;
  title: string;
  next_step: string;
  happened_at: string;
};

export type Project = {
  id: number;
  name: string;
  slug: string;
  tagline: string;
  phase: ProjectPhase;
  goal: string;
  boundary: string;
  closure_kind: ClosureKind;
  closure_reason: string;
  repo_url: string;
  demo_url: string;
  status: ProjectStatus;
  has_page: boolean;
  latest_progress: LatestProgress | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CreateProjectInput = {
  name: string;
  slug: string;
  phase: Exclude<ProjectPhase, "">;
};

export type UpdateProjectInput = {
  name: string;
  slug: string;
  tagline: string;
  phase: ProjectPhase;
  goal: string;
  boundary: string;
  closure_kind: ClosureKind;
  closure_reason: string;
  repo_url: string;
  demo_url: string;
};

export type ProjectArtifact = {
  id: number;
  project_id: number;
  public_id: string;
  version: number;
  label: string;
  source_type: "html" | "zip";
  size_bytes: number;
  sha256: string;
  is_published: boolean;
  published_at: string | null;
  created_at: string;
};

export type LinkedArticle = {
  id: number;
  title: string;
  slug: string;
  status: string;
  date: string;
};

export function listAdminProjects() {
  return apiJson<{ items: Project[]; total: number }>("/api/admin/projects");
}

export function getAdminProject(id: number) {
  return apiJson<Project>(`/api/admin/projects/${id}`);
}

export function createAdminProject(input: CreateProjectInput) {
  return apiJson<Project>("/api/admin/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function updateAdminProject(id: number, input: UpdateProjectInput) {
  return apiJson<Project>(`/api/admin/projects/${id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function publishAdminProject(id: number) {
  return apiJson<Project>(`/api/admin/projects/${id}/publish`, { method: "POST" });
}

export function unpublishAdminProject(id: number) {
  return apiJson<Project>(`/api/admin/projects/${id}/unpublish`, { method: "POST" });
}

export function deleteAdminProject(id: number) {
  return apiJson<{ success: boolean }>(`/api/admin/projects/${id}/delete`, { method: "POST" });
}

export function getProjectProcess(id: number) {
  return apiJson<{ notes: Note[]; articles: LinkedArticle[] }>(`/api/admin/projects/${id}/process`);
}

export function listProjectArtifacts(projectId: number) {
  return apiJson<{ items: ProjectArtifact[] }>(`/api/admin/projects/${projectId}/artifacts`);
}

export async function uploadProjectArtifact(projectId: number, file: File, label: string) {
  const body = new FormData();
  body.set("file", file);
  body.set("label", label);
  const response = await apiFetch(`/api/admin/projects/${projectId}/artifacts`, { method: "POST", body });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "message" in payload ? String(payload.message) : "上传失败";
    throw new Error(message);
  }
  return payload as ProjectArtifact;
}

export function publishProjectArtifact(projectId: number, artifactId: number) {
  return apiJson<ProjectArtifact>(`/api/admin/projects/${projectId}/artifacts/${artifactId}/publish`, { method: "POST" });
}

export function unpublishProjectArtifact(projectId: number) {
  return apiJson<{ success: boolean }>(`/api/admin/projects/${projectId}/artifacts/unpublish`, { method: "POST" });
}

export function deleteProjectArtifact(projectId: number, artifactId: number) {
  return apiJson<{ success: boolean }>(`/api/admin/projects/${projectId}/artifacts/${artifactId}/delete`, { method: "POST" });
}
