"use client";

import { ReactNode } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteAdminProject, getAdminProject, publishAdminProject, unpublishAdminProject } from "@/lib/api/projects";
import { MoonGlyph, phaseMeta } from "@/components/admin/projectPhase";
import { ProjectDirtyProvider, useProjectDirty } from "@/components/admin/projectDirty";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/utils";
import { cn } from "@/lib/utils";

const publicSiteUrl = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function ProjectLayout({ children }: { children: ReactNode }) {
  return (
    <ProjectDirtyProvider>
      <ProjectFrame>{children}</ProjectFrame>
    </ProjectDirtyProvider>
  );
}

function ProjectFrame({ children }: { children: ReactNode }) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const id = Number(params.id);
  const confirm = useConfirm();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { dirty } = useProjectDirty();
  const project = useQuery({ queryKey: ["admin", "project", id], queryFn: () => getAdminProject(id), enabled: Number.isInteger(id) && id > 0 });
  const base = `/admin/projects/${id}`;
  const tabs = [
    { href: base, label: "档案", active: pathname === base },
    { href: `${base}/site`, label: "页面", active: pathname.startsWith(`${base}/site`) },
    { href: `${base}/process`, label: "过程", active: pathname.startsWith(`${base}/process`) },
  ];

  async function leave(href: string) {
    if (dirty && !(await confirm({ title: "有未保存的修改", description: "离开后这些修改会丢失。", confirmLabel: "离开" }))) return;
    router.push(href);
  }

  async function togglePublish() {
    if (!project.data) return;
    const published = project.data.status === "published";
    if (!(await confirm({ title: published ? "撤回这个项目？" : "公开这个项目？", confirmLabel: published ? "撤回" : "公开" }))) return;
    try {
      const next = published ? await unpublishAdminProject(id) : await publishAdminProject(id);
      queryClient.setQueryData(["admin", "project", id], next);
      await queryClient.invalidateQueries({ queryKey: ["admin", "projects"] });
      push(published ? "已撤回" : "已公开", "success");
    } catch (err) {
      push(errorMessage(err, "操作失败"), "error");
    }
  }

  async function remove() {
    if (!(await confirm({ title: "删除这个项目？", description: "进展会一并隐藏。札记和文章会保留，只是不再关联。", confirmLabel: "删除", danger: true }))) return;
    try {
      await deleteAdminProject(id);
      await queryClient.invalidateQueries({ queryKey: ["admin", "projects"] });
      router.push("/admin/projects");
    } catch (err) {
      push(errorMessage(err, "删除失败"), "error");
    }
  }

  const meta = phaseMeta(project.data?.phase ?? "");

  return (
    <main className="flex-1 overflow-auto px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <header className="flex flex-col gap-4 border-b border-[var(--border-soft)] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <button className="text-xs text-[var(--muted)] hover:text-[var(--text-strong)]" onClick={() => leave("/admin/projects")} type="button">返回项目</button>
            <h1 className="mt-1 flex items-center gap-2 font-lab-display text-2xl font-semibold text-[var(--text-strong)]">
              {meta && <MoonGlyph phase={meta.moon} />}
              {project.data?.name ?? (project.isPending ? "正在读取…" : "项目")}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              {project.data && <Badge tone={project.data.status === "published" ? "green" : "amber"}>{project.data.status === "published" ? "已公开" : "草稿"}</Badge>}
              {meta && <span>{meta.name} · {meta.label}</span>}
              {project.data?.status === "published" && (
                <a className="text-[var(--blue)]" href={`${publicSiteUrl}/p/${project.data.slug}/`} rel="noreferrer" target="_blank">/p/{project.data.slug}/</a>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!project.data} onClick={togglePublish} variant="primary">{project.data?.status === "published" ? "撤回" : "公开"}</Button>
            <Button disabled={!project.data} onClick={remove} variant="danger">删除</Button>
          </div>
        </header>
        {project.isError && <p className="text-sm text-[var(--danger)]" role="alert">{errorMessage(project.error, "项目加载失败")}</p>}
        <nav aria-label="项目页面" className="flex gap-2">
          {tabs.map((tab) => (
            <button className={cn("h-9 rounded-[var(--radius)] px-4 text-sm font-semibold", tab.active ? "bg-[var(--text-strong)] text-[var(--background)]" : "text-[var(--muted)] hover:bg-[var(--surface-field)]")} key={tab.href} onClick={() => leave(tab.href)} type="button">
              {tab.label}
            </button>
          ))}
        </nav>
        {children}
      </div>
    </main>
  );
}
