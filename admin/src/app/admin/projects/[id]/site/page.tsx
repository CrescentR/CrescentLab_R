"use client";

import { FormEvent, useState } from "react";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteProjectArtifact, getAdminProject, listProjectArtifacts, publishProjectArtifact, unpublishProjectArtifact, uploadProjectArtifact, type ProjectArtifact } from "@/lib/api/projects";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { cn, errorMessage } from "@/lib/utils";

const publicSiteUrl = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function ProjectSitePage() {
  const id = Number(useParams<{ id: string }>().id);
  const project = useQuery({ queryKey: ["admin", "project", id], queryFn: () => getAdminProject(id), enabled: id > 0 });
  const artifacts = useQuery({ queryKey: ["admin", "project", id, "artifacts"], queryFn: () => listProjectArtifacts(id), enabled: id > 0 });
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { push } = useToast();
  const [label, setLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const items = artifacts.data?.items ?? [];
  const selected = items.find((item) => item.id === selectedId) ?? items.find((item) => item.is_published) ?? items[0];

  async function refresh(nextId?: number) {
    await queryClient.invalidateQueries({ queryKey: ["admin", "project", id, "artifacts"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", "project", id] });
    await queryClient.invalidateQueries({ queryKey: ["admin", "projects"] });
    if (nextId) setSelectedId(nextId);
  }

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const artifact = await uploadProjectArtifact(id, file, label);
      setLabel("");
      setFile(null);
      await refresh(artifact.id);
      push("已上传，尚未上线", "success");
    } catch (err) {
      push(errorMessage(err, "上传失败"), "error");
    } finally {
      setUploading(false);
    }
  }

  async function run(action: () => Promise<unknown>, success: string) {
    try {
      await action();
      await refresh();
      push(success, "success");
    } catch (err) {
      push(errorMessage(err, "操作失败"), "error");
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <form className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--border-soft)] bg-[var(--surface)] p-4" onSubmit={handleUpload}>
          <h2 className="font-semibold text-[var(--text-strong)]">上传页面</h2>
          <p className="text-sm text-[var(--muted)]">单个 HTML，或根目录包含 index.html 的 ZIP。上传后先预览，再单独上线。</p>
          <Field label="说明" onChange={setLabel} placeholder="第一版" value={label} />
          <input accept=".html,.htm,.zip,text/html,application/zip" className="text-sm text-[var(--muted)]" onChange={(event) => setFile(event.target.files?.[0] ?? null)} type="file" />
          <Button disabled={!file || uploading} type="submit" variant="primary">{uploading ? "正在上传…" : "上传"}</Button>
        </form>
        <ul className="flex flex-col gap-2">
          {artifacts.isPending && <li className="text-sm text-[var(--muted)]">正在读取版本…</li>}
          {artifacts.isError && <li className="text-sm text-[var(--danger)]">{errorMessage(artifacts.error, "版本加载失败")}</li>}
          {items.map((artifact) => (
            <ArtifactRow
              artifact={artifact}
              key={artifact.id}
              onDelete={async () => {
                if (!(await confirm({ title: `删除 v${artifact.version}？`, confirmLabel: "删除", danger: true }))) return;
                await run(() => deleteProjectArtifact(id, artifact.id), "版本已删除");
              }}
              onPreview={() => setSelectedId(artifact.id)}
              onPublish={() => run(() => publishProjectArtifact(id, artifact.id), "页面已上线")}
              onUnpublish={() => run(() => unpublishProjectArtifact(id), "页面已下线")}
              selected={selected?.id === artifact.id}
            />
          ))}
        </ul>
      </div>
      <section className="flex min-h-[480px] flex-col overflow-hidden rounded-[var(--radius)] border border-[var(--border-soft)] bg-[var(--surface)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-soft)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">{selected ? `预览 v${selected.version}` : "还没有可预览的版本"}</span>
          {project.data?.status === "published" && project.data.has_page && (
            <a className="text-[var(--blue)]" href={`${publicSiteUrl}/p/${project.data.slug}/`} rel="noreferrer" target="_blank">打开页面</a>
          )}
        </div>
        {selected ? (
          <iframe className="min-h-[440px] flex-1 bg-white" sandbox="allow-scripts allow-forms" src={`/api/project-artifacts/${selected.public_id}/index.html`} title={`v${selected.version} 预览`} />
        ) : (
          <p className="grid flex-1 place-items-center text-sm text-[var(--muted)]">上传一个版本后在这里检查效果。</p>
        )}
      </section>
    </div>
  );
}

function ArtifactRow({ artifact, selected, onPreview, onPublish, onUnpublish, onDelete }: {
  artifact: ProjectArtifact;
  selected: boolean;
  onPreview: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onDelete: () => void;
}) {
  return (
    <li className={cn("rounded-[var(--radius)] border bg-[var(--surface)] p-3", selected ? "border-[var(--text-strong)]" : "border-[var(--border-soft)]")}>
      <button className="w-full text-left" onClick={onPreview} type="button">
        <strong className="text-sm text-[var(--text-strong)]">v{artifact.version} {artifact.label}</strong>
        <p className="mt-1 text-xs text-[var(--muted)]">
          {formatSize(artifact.size_bytes)} · {new Date(artifact.created_at).toLocaleDateString("zh-CN")} · {artifact.is_published ? "在线" : "未上线"}
        </p>
      </button>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button className="h-8 px-3 text-xs" onClick={onPreview}>预览</Button>
        {artifact.is_published ? (
          <Button className="h-8 px-3 text-xs" onClick={onUnpublish}>下线</Button>
        ) : (
          <>
            <Button className="h-8 px-3 text-xs" onClick={onPublish} variant="primary">上线</Button>
            <Button className="h-8 px-3 text-xs" onClick={onDelete} variant="danger">删除</Button>
          </>
        )}
      </div>
    </li>
  );
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
