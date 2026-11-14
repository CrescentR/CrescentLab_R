"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createAdminNote } from "@/lib/api/notes";
import { getProjectProcess, type LinkedArticle } from "@/lib/api/projects";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/utils";

const publicSiteUrl = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function ProjectProcessPage() {
  const id = Number(useParams<{ id: string }>().id);
  const process = useQuery({ queryKey: ["admin", "project", id, "process"], queryFn: () => getProjectProcess(id), enabled: id > 0 });
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      await createAdminNote({
        project_id: id,
        kind: "progress",
        title,
        body_md: body,
        next_step: nextStep,
        tags: [],
        status,
        happened_at: `${date}T12:00:00+08:00`,
      });
      setTitle("");
      setBody("");
      setNextStep("");
      await queryClient.invalidateQueries({ queryKey: ["admin", "project", id, "process"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", "projects"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", "notes"] });
      push("进展已记下", "success");
    } catch (err) {
      push(errorMessage(err, "记录失败"), "error");
    } finally {
      setPending(false);
    }
  }

  const timeline = [
    ...(process.data?.notes ?? []).map((note) => ({ kind: note.kind, title: note.title, status: note.status, date: note.happened_at, href: `/admin/notes/${note.id}`, hint: note.kind === "progress" ? "进展" : "札记" })),
    ...(process.data?.articles ?? []).map((article) => ({
      kind: "article" as const,
      title: article.title,
      status: article.status,
      date: article.date,
      href: articleHref(article),
      editHref: `/admin/postManagement/${article.id}`,
      hint: "长文",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="flex flex-col gap-6">
      <form className="grid gap-3 rounded-[var(--radius)] border border-[var(--border-soft)] bg-[var(--surface)] p-4 md:grid-cols-2" onSubmit={handleSubmit}>
        <h2 className="font-semibold text-[var(--text-strong)] md:col-span-2">记一条进展</h2>
        <Field label="标题" onChange={setTitle} value={title} />
        <label className="flex flex-col gap-2 text-sm">
          <span className="text-[var(--muted)]">日期</span>
          <input className="field-surface h-[46px] rounded-[var(--radius)] px-4" onChange={(event) => setDate(event.target.value)} type="date" value={date} />
        </label>
        <Field className="md:col-span-2" label="正文" multiline onChange={setBody} value={body} />
        <Field label="下一步" onChange={setNextStep} value={nextStep} />
        <SelectField label="状态" onChange={(value) => setStatus(value as "draft" | "published")} options={[{ value: "draft", label: "草稿" }, { value: "published", label: "公开" }]} value={status} />
        <div className="md:col-span-2">
          <Button disabled={pending || title.trim() === ""} type="submit" variant="primary">{pending ? "正在记录…" : "记录进展"}</Button>
        </div>
      </form>

      {process.isPending && <p className="text-sm text-[var(--muted)]">正在读取过程…</p>}
      {process.isError && <p className="text-sm text-[var(--danger)]" role="alert">{errorMessage(process.error, "过程加载失败")}</p>}
      {process.data && timeline.length === 0 && <p className="text-sm text-[var(--muted)]">还没有进展、札记或关联长文。</p>}
      <ol className="flex flex-col gap-3">
        {timeline.map((item) => (
          <li className="rounded-[var(--radius)] border border-[var(--border-soft)] bg-[var(--surface)] px-4 py-3" key={`${item.hint}-${item.href}-${item.date}`}>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              <span>{item.hint}</span>
              <time>{new Date(item.date).toLocaleDateString("zh-CN")}</time>
              {item.status !== "published" && <span>草稿</span>}
            </div>
            {item.href.startsWith("http") ? (
              <a className="mt-1 block font-semibold text-[var(--text-strong)] hover:text-[var(--blue)]" href={item.href} rel="noreferrer" target="_blank">{item.title || "未命名"}</a>
            ) : item.href ? (
              <Link className="mt-1 block font-semibold text-[var(--text-strong)] hover:text-[var(--blue)]" href={item.href}>{item.title || "未命名"}</Link>
            ) : (
              <p className="mt-1 font-semibold text-[var(--text-strong)]">
                {item.title || "未命名"}{" "}
                {"editHref" in item && item.editHref ? (
                  <Link className="text-xs font-normal text-[var(--blue)]" href={item.editHref}>
                    在文章中编辑
                  </Link>
                ) : null}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function articleHref(article: LinkedArticle) {
  if (article.status === "published" && article.slug) return `${publicSiteUrl}/articles/${article.slug}`;
  return "";
}
