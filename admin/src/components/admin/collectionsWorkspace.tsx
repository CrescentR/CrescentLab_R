"use client";

import { FormEvent, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm";
import {
  createAdminCollection,
  deleteAdminCollection,
  listAdminCollections,
  updateAdminCollection,
  type CollectionItem,
} from "@/lib/api/collections";
import { errorMessage } from "@/lib/utils";

type EditorState = {
  id: number | null;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
};

const emptyEditor: EditorState = { id: null, name: "", slug: "", description: "", sort_order: 0 };

function slugify(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function CollectionsWorkspace() {
  const { push } = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const collections = useQuery({ queryKey: ["admin", "collections"], queryFn: () => listAdminCollections() });
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState<EditorState>(emptyEditor);
  const items = collections.data?.items ?? [];

  function startCreate() {
    setEditor({ ...emptyEditor });
  }

  function startEdit(item: CollectionItem) {
    setEditor({
      id: item.id,
      name: item.name,
      slug: item.slug,
      description: item.description,
      sort_order: item.sort_order,
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const name = editor.name.trim();
    const slug = (editor.slug.trim() || slugify(name)).trim();
    if (!name || !slug) {
      push("请填写名称与 slug", "error");
      return;
    }
    setSaving(true);
    try {
      if (editor.id) {
        await updateAdminCollection({
          id: editor.id,
          name,
          slug,
          description: editor.description.trim(),
          sort_order: editor.sort_order,
        });
        push("合集已更新", "success");
      } else {
        await createAdminCollection({
          name,
          slug,
          description: editor.description.trim(),
          sort_order: editor.sort_order,
        });
        push("合集已创建", "success");
      }
      setEditor(emptyEditor);
      await queryClient.invalidateQueries({ queryKey: ["admin", "collections"] });
    } catch (err) {
      push(errorMessage(err, "保存合集失败"), "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: CollectionItem) {
    if (
      !(await confirm({
        title: `删除「${item.name}」？`,
        description:
          item.article_count > 0
            ? `仍有 ${item.article_count} 篇文章引用此合集，无法删除。请先在文章中移除归属。`
            : "删除后不可恢复。",
        confirmLabel: item.article_count > 0 ? "知道了" : "删除",
        danger: item.article_count === 0,
      }))
    ) {
      return;
    }
    if (item.article_count > 0) return;
    try {
      await deleteAdminCollection(item.id);
      push("合集已删除", "success");
      if (editor.id === item.id) setEditor(emptyEditor);
      await queryClient.invalidateQueries({ queryKey: ["admin", "collections"] });
    } catch (err) {
      push(errorMessage(err, "删除失败"), "error");
    }
  }

  return (
    <main className="flex-1 overflow-auto px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-lab-display text-3xl font-semibold text-[var(--text-strong)]">合集</h1>
            <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">管理长文阅读系列。每篇文章最多归属一个合集。</p>
          </div>
          <Button icon={<Plus size={15} />} type="button" variant="primary" onClick={startCreate}>
            新建合集
          </Button>
        </header>

        <Panel className="lab-card p-5">
          <h2 className="font-lab-display text-lg font-semibold text-[var(--text-strong)]">
            {editor.id ? "编辑合集" : "新建合集"}
          </h2>
          <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={(event) => void handleSubmit(event)}>
            <Field label="名称" value={editor.name} onChange={(v) => setEditor((c) => ({ ...c, name: v, slug: c.slug || slugify(v) }))} />
            <Field label="Slug" value={editor.slug} onChange={(v) => setEditor((c) => ({ ...c, slug: v }))} />
            <Field
              className="md:col-span-2"
              label="说明"
              multiline
              value={editor.description}
              onChange={(v) => setEditor((c) => ({ ...c, description: v }))}
            />
            <Field
              label="排序"
              value={String(editor.sort_order)}
              onChange={(v) => setEditor((c) => ({ ...c, sort_order: Number(v) || 0 }))}
            />
            <div className="flex items-end gap-2">
              <Button disabled={saving} icon={saving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />} type="submit" variant="primary">
                {saving ? "保存中…" : "保存"}
              </Button>
              {editor.id || editor.name ? (
                <Button type="button" variant="secondary" onClick={() => setEditor(emptyEditor)}>
                  取消
                </Button>
              ) : null}
            </div>
          </form>
        </Panel>

        {collections.isPending && <p className="text-sm text-[var(--muted)]">正在加载…</p>}
        {collections.isError && <p className="text-sm text-[var(--danger)]">{errorMessage(collections.error, "加载合集失败")}</p>}
        <ul className="overflow-hidden rounded-[var(--radius)] border border-[var(--border-soft)]">
          {items.map((item) => (
            <li className="border-t border-[var(--border-soft)] bg-[var(--surface)] first:border-t-0" key={item.id}>
              <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <strong className="text-[var(--text-strong)]">{item.name}</strong>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    <span className="font-lab-mono">/{item.slug}</span>
                    <span className="mx-2">·</span>
                    {item.article_count} 篇文章
                    <span className="mx-2">·</span>
                    排序 {item.sort_order}
                  </p>
                  {item.description ? <p className="mt-2 text-sm text-[var(--muted)]">{item.description}</p> : null}
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button type="button" variant="secondary" onClick={() => startEdit(item)}>
                    编辑
                  </Button>
                  <Button
                    disabled={item.article_count > 0}
                    icon={<Trash2 size={14} />}
                    title={item.article_count > 0 ? "仍有文章引用" : "删除"}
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
          {!collections.isPending && items.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-[var(--muted)]">暂无合集</li>
          ) : null}
        </ul>
      </div>
    </main>
  );
}
