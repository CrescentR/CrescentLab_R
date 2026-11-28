import { apiJson } from "@/lib/api/client";

export type ProjectPhase = "" | "research" | "building" | "live" | "waning";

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
  closure_kind: "" | "archived" | "abandoned";
  closure_reason: string;
  repo_url: string;
  demo_url: string;
  has_page: boolean;
  latest_progress: LatestProgress | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export function listPublicProjects() {
  return apiJson<{ items: Project[]; total: number }>("/api/projects", { cache: "no-store" });
}

export function getPublicProject(slug: string) {
  return apiJson<Project>(`/api/projects/${encodeURIComponent(slug)}`, { cache: "no-store" });
}
