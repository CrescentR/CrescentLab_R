"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { listAdminProjects, type Project, type ProjectPhase } from "@/lib/api/projects";
import { MoonGlyph, phaseMeta } from "@/components/admin/projectPhase";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { errorMessage } from "@/lib/utils";

const phaseOrder: ProjectPhase[] = ["research", "building", "live", "waning", ""];

export default function ProjectsPage() {
  const projects = useQuery({ queryKey: ["admin", "projects"], queryFn: listAdminProjects });

  return (
    <main className="flex-1 overflow-auto px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-lab-display text-3xl font-semibold text-[var(--text-strong)]">项目</h1>
            <ButtonLink href="/admin/projects/new" variant="primary">新建项目</ButtonLink>
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">按月相分组。公开页是上传的独立页面，档案只保留这条线索本身。</p>
        </header>

        {projects.isPending && <p className="text-sm text-[var(--muted)]">正在读取项目…</p>}
        {projects.isError && <p className="text-sm text-[var(--danger)]" role="alert">{errorMessage(projects.error, "项目加载失败")}</p>}
        {projects.data && projects.data.items.length === 0 && (
          <Panel className="p-8 text-center">
            <strong className="text-[var(--text-strong)]">还没有项目</strong>
            <p className="mt-2 text-sm text-[var(--muted)]">先写下名称和月相，从研究阶段开始。</p>
          </Panel>
        )}
        {projects.data && phaseOrder.map((phase) => {
          const items = projects.data.items.filter((item) => item.phase === phase);
          if (items.length === 0) return null;
          const meta = phaseMeta(phase);
          return (
            <section className="flex flex-col gap-2" key={phase || "unset"}>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
                {meta && <MoonGlyph phase={meta.moon} />}
                {meta ? `${meta.name} · ${meta.label}` : "未设月相"}
                <span className="font-normal text-[var(--muted-low)]">{items.length}</span>
              </h2>
              <ul className="overflow-hidden rounded-[var(--radius)] border border-[var(--border-soft)]">
                {items.map((project) => <ProjectRow key={project.id} project={project} />)}
              </ul>
            </section>
          );
        })}
      </div>
    </main>
  );
}

function ProjectRow({ project }: { project: Project }) {
  const meta = phaseMeta(project.phase);
  return (
    <li className="border-t border-[var(--border-soft)] first:border-t-0">
      <Link className="flex flex-col gap-2 bg-[var(--surface)] px-4 py-4 transition-colors hover:bg-[var(--surface-field)] sm:flex-row sm:items-center sm:justify-between" href={`/admin/projects/${project.id}`}>
        <div className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            {meta && <MoonGlyph phase={meta.moon} size={14} />}
            <strong className="text-[var(--text-strong)]">{project.name}</strong>
            {project.status !== "published" && <Badge tone="amber">草稿</Badge>}
            <Badge tone={project.has_page ? "green" : "neutral"}>{project.has_page ? "有页面" : "无页面"}</Badge>
          </span>
          <p className="mt-1 truncate text-sm text-[var(--muted)]">
            {project.latest_progress ? `${project.latest_progress.title} · ${new Date(project.latest_progress.happened_at).toLocaleDateString("zh-CN")}` : project.tagline || "还没有进展"}
          </p>
        </div>
      </Link>
    </li>
  );
}
