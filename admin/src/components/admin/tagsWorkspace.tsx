"use client";

import { FormEvent, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Save, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm";
import { createAdminTag, deleteAdminTag, listAdminTags, updateAdminTag, type AdminTag } from "@/lib/api/tags";
import { errorMessage } from "@/lib/utils";

type EditorState = { id: number | null; name: string; slug: string };

const emptyEditor: EditorState = { id: null, name: "", slug: "" };

export function TagsWorkspace() {
  const { push } = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState<EditorState>(emptyEditor);

  const tags = useQuery({
    queryKey: ["admin", "tags", search],
    queryFn: () => listAdminTags(search),
  });
  const items = tags.data?.items ?? [];

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const name = editor.name.trim();
    if (!name) {
      push("请填写标签名", "error");
      return;
    }
    setSaving(true);
    try {
      if (editor.id) {
        await updateAdminTag({ id: editor.id, name, slug: editor.slug.trim() || undefined });
        push("标签已更新", "success");
      } else {
        await createAdminTag({ name, slug: editor.slug.trim() || undefined });
        push("标签已创建", "success");
      }
      setEditor(emptyEditor);
      await queryClient.invalidateQueries({ queryKey: ["admin", "tags"] });
    } catch (err) {
      push(errorMessage(err, "保存标签失败"), "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: AdminTag) {
    const refs = item.article_count + item.note_count;
    if (
      !(await confirm({
        title: `删除「${item.name}」？`,
        description:
          refs > 0
            ? `仍被 ${item.article_count} 篇长文与 ${item.note_count} 条札记/进展引用，无法删除。`
            : "删除后不可恢复。",
        confirmLabel: refs > 0 ? "知道了" : "删除",
        danger: refs === 0,
      }))
    ) {
      return;
    }
    if (refs > 0) return;
    try {
      await deleteAdminTag(item.id);
      push("标签已删除", "success");
      if (editor.id === item.id) setEditor(emptyEditor);
      await queryClient.invalidateQueries({ queryKey: ["admin", "tags"] });
    } catch (err) {
      push(errorMessage(err, "删除失败"), "error");
    }
  }

  return (
    <main className="flex-1 overflow-auto px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header>
          <h1 className="font-lab-display text-3xl font-semibold text-[var(--text-strong)]">标签</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">长文与札记共用标签库。编辑文章或札记时可选用已有标签。</p>
        </header>

        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" size={16} />
          <input
            className="field-surface h-10 w-full rounded-[var(--radius)] pl-9 pr-3 text-sm"
            placeholder="搜索标签"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <Panel className="lab-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-lab-display text-lg font-semibold text-[var(--text-strong)]">
              {editor.id ? "编辑标签" : "新建标签"}
            </h2>
            <Button icon={<Plus size={15} />} type="button" variant="secondary" onClick={() => setEditor(emptyEditor)}>
              清空表单
            </Button>
          </div>
          <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={(event) => void handleSubmit(event)}>
            <Field label="名称" value={editor.name} onChange={(v) => setEditor((c) => ({ ...c, name: v }))} />
            <Field
              label="Slug（可选）"
              placeholder="留空则自动生成"
              value={editor.slug}
              onChange={(v) => setEditor((c) => ({ ...c, slug: v }))}
            />
            <Button
              className="md:col-span-2 w-fit"
              disabled={saving}
              icon={saving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
              type="submit"
              variant="primary"
            >
              {saving ? "保存中…" : "保存"}
            </Button>
          </form>
        </Panel>

        {tags.isPending && <p className="text-sm text-[var(--muted)]">正在加载…</p>}
        {tags.isError && <p className="text-sm text-[var(--danger)]">{errorMessage(tags.error, "加载标签失败")}</p>}
        <ul className="overflow-hidden rounded-[var(--radius)] border border-[var(--border-soft)]">
          {items.map((item) => (
            <li className="border-t border-[var(--border-soft)] bg-[var(--surface)] first:border-t-0" key={item.id}>
              <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <strong className="text-[var(--text-strong)]">{item.name}</strong>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    <span className="font-lab-mono">{item.slug}</span>
                    <span className="mx-2">·</span>
                    长文 {item.article_count}
                    <span className="mx-2">·</span>
                    札记/进展 {item.note_count}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" onClick={() => setEditor({ id: item.id, name: item.name, slug: item.slug })}>
                    编辑
                  </Button>
                  <Button
                    disabled={item.article_count + item.note_count > 0}
                    icon={<Trash2 size={14} />}
                    type="button"
                    variant="secondary"
                    onClick={() => void handleDelete(item)}
                  >
                    删除
                  </Button>
                </div>
              </div>
            </li>
          ))}
          {!tags.isPending && items.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-[var(--muted)]">没有匹配的标签</li>
          ) : null}
        </ul>
      </div>
    </main>
  );
}
