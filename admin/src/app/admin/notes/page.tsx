"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listAdminNotes, type NoteKind, type NoteStatus } from "@/lib/api/notes";
import { listAdminProjects } from "@/lib/api/projects";
import { ButtonLink } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filterChip";
import { errorMessage } from "@/lib/utils";

export default function NotesPage() {
  const [kind, setKind] = useState<"" | NoteKind>("");
  const [status, setStatus] = useState<"" | NoteStatus>("");
  const [projectId, setProjectId] = useState("");
  const [search, setSearch] = useState("");
  const notes = useQuery({
    queryKey: ["admin", "notes", { kind, status, projectId, search }],
    queryFn: () => listAdminNotes({ kind, status, search, project_id: projectId ? Number(projectId) : undefined }),
  });
  const projects = useQuery({ queryKey: ["admin", "projects"], queryFn: listAdminProjects });
  const names = new Map((projects.data?.items ?? []).map((project) => [project.id, project.name]));

  return (
    <main className="flex-1 overflow-auto px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-5">
        <header>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-lab-display text-3xl font-semibold text-[var(--text-strong)]">札记</h1>
            <ButtonLink href="/admin/notes/new" variant="primary">新建札记</ButtonLink>
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">札记和项目进展记在同一处。进展必须属于一个项目。</p>
        </header>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {([["", "全部"], ["note", "札记"], ["progress", "进展"]] as const).map(([value, label]) => (
              <FilterChip active={kind === value} key={value || "all-kind"} onClick={() => setKind(value)}>{label}</FilterChip>
            ))}
            {([["", "全部状态"], ["draft", "草稿"], ["published", "公开"]] as const).map(([value, label]) => (
              <FilterChip active={status === value} key={value || "all-status"} onClick={() => setStatus(value)}>{label}</FilterChip>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input className="field-surface h-10 min-w-48 flex-1 rounded-[var(--radius)] px-4 text-sm" onChange={(event) => setSearch(event.target.value)} placeholder="搜索标题或正文" value={search} />
            <select className="field-surface h-10 rounded-[var(--radius)] px-3 text-sm" onChange={(event) => setProjectId(event.target.value)} value={projectId}>
              <option value="">全部项目</option>
              {(projects.data?.items ?? []).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </div>
        </div>
        {notes.isPending && <p className="text-sm text-[var(--muted)]">正在读取札记…</p>}
        {notes.isError && <p className="text-sm text-[var(--danger)]" role="alert">{errorMessage(notes.error, "札记加载失败")}</p>}
        {notes.data && notes.data.items.length === 0 && <p className="text-sm text-[var(--muted)]">没有符合条件的札记。</p>}
        <ul className="overflow-hidden rounded-[var(--radius)] border border-[var(--border-soft)]">
          {notes.data?.items.map((note) => (
            <li className="border-t border-[var(--border-soft)] first:border-t-0" key={note.id}>
              <Link className="flex flex-col gap-1 bg-[var(--surface)] px-4 py-3 hover:bg-[var(--surface-field)] sm:flex-row sm:items-center sm:justify-between" href={`/admin/notes/${note.id}`}>
                <span className="min-w-0">
                  <strong className="text-[var(--text-strong)]">{note.title}</strong>
                  <span className="mt-1 block text-xs text-[var(--muted)]">
                    {note.kind === "progress" ? "进展" : "札记"}
                    {note.project_id ? ` · ${names.get(note.project_id) ?? "项目"}` : ""}
                    {note.status !== "published" ? " · 草稿" : ""}
                  </span>
                </span>
                <time className="text-xs text-[var(--muted-low)]">{new Date(note.happened_at).toLocaleDateString("zh-CN")}</time>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
