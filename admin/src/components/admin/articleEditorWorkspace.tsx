"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { CoverImageField } from "@/components/admin/coverImageField";
import { TipTapEditor } from "@/components/admin/tiptapEditor";
import {
  createAdminArticle,
  deleteAdminArticle,
  getAdminArticle,
  updateAdminArticle,
  publishAdminArticle,
  previewArticle,
  type ArticleInput,
  type ArticleStatus,
} from "@/lib/api/articles";
import { ProjectAssociationField } from "@/components/admin/projectAssociationField";
import { listAdminCollections, type CollectionItem as Collection } from "@/lib/api/collections";
import { highlightCodeBlocks } from "@/lib/codeHighlight";
import { errorMessage, escapeHtml } from "@/lib/utils";
import { useConfirm } from "@/components/ui/confirm";

type ArticleFormState = {
  project_id: number | null;
  title_emphasis: string;
  revisions: { date: string; summary: string }[];
  category_id: number | null;
  title: string;
  slug: string;
  excerpt: string;
  content_html: string;
  cover_url: string;
  tagText: string;
};

type SaveStatus = "idle" | "saving" | "saved";

const ALPHANUMERIC = "abcdefghijklmnopqrstuvwxyz0123456789";

function generateRandomSlug(): string {
  let result = "";
  for (let i = 0; i < 6; i++) {
    result += ALPHANUMERIC[Math.floor(Math.random() * ALPHANUMERIC.length)];
  }
  return result;
}

function createEmptyForm(): ArticleFormState {
  return {
    project_id: null,
    title_emphasis: "",
    revisions: [],
    category_id: null,
    title: "",
    slug: generateRandomSlug(),
    excerpt: "",
    content_html: "<p></p>",
    cover_url: "",
    tagText: "",
  };
}

function snapshotForm(form: ArticleFormState): string {
  return JSON.stringify(form);
}

function parseTags(tagText: string): string[] {
  return tagText
    .split(/[,，]/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function buildApiInput(form: ArticleFormState, status: ArticleStatus): ArticleInput {
  return {
    project_id: form.project_id,
    title_emphasis: form.title_emphasis,
    revisions: form.revisions,
    category_id: form.category_id,
    tags: parseTags(form.tagText),
    title: form.title,
    slug: form.slug,
    excerpt: form.excerpt,
    content_html: form.content_html,
    cover_url: form.cover_url,
    source_format: "tiptap",
    status,
  };
}

type ArticleEditorWorkspaceProps = {
  initialArticleId?: number | null;
  onBack?: () => void;
};

export function ArticleEditorWorkspace({
  initialArticleId = null,
  onBack,
}: ArticleEditorWorkspaceProps) {
  const router = useRouter();
  const { push } = useToast();
  const confirm = useConfirm();
  const [form, setForm] = useState<ArticleFormState>(createEmptyForm);
  const [articleId, setArticleId] = useState<number | null>(initialArticleId);
  const [status, setStatus] = useState<ArticleStatus>("draft");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [isPublishing, setIsPublishing] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isLoading, setIsLoading] = useState(() => Boolean(initialArticleId));
  const [isDeleting, setIsDeleting] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionsError, setCollectionsError] = useState<string | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState(() => (initialArticleId ? "" : snapshotForm(createEmptyForm())));
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedIdRef = useRef<number | null>(null);
  const dirty = savedSnapshot !== "" && snapshotForm(form) !== savedSnapshot;

  useEffect(() => {
    void listAdminCollections()
      .then((result) => {
        setCollections(result.items);
        setCollectionsError(null);
      })
      .catch((err) => {
        setCollectionsError(errorMessage(err, "加载合集失败"));
        push(errorMessage(err, "加载合集失败"), "error");
      });
  }, [push]);

  useEffect(() => {
    if (!initialArticleId) return;
    if (loadedIdRef.current === initialArticleId) return;
    let active = true;
    void (async () => {
      setIsLoading(true);
      try {
        const detail = await getAdminArticle(initialArticleId);
        if (!active) return;
        loadedIdRef.current = detail.id;
        setArticleId(detail.id);
        setStatus(detail.status);
        const nextForm: ArticleFormState = {
          project_id: detail.project_id,
          title_emphasis: detail.title_emphasis,
          revisions: detail.revisions || [],
          category_id: detail.category_id,
          title: detail.title,
          slug: detail.slug,
          excerpt: detail.excerpt || "",
          content_html: detail.content_html || "<p></p>",
          cover_url: detail.cover_url || "",
          tagText: (detail.tags ?? []).join(", "),
        };
        setForm(nextForm);
        setSavedSnapshot(snapshotForm(nextForm));
      } catch (err) {
        if (!active) return;
        push(errorMessage(err, "加载文章失败"), "error");
        onBack?.();
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialArticleId, onBack, push]);

  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  const updateField = useCallback(<K extends keyof ArticleFormState>(key: K, value: ArticleFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const markSaved = useCallback((nextForm: ArticleFormState) => {
    setSavedSnapshot(snapshotForm(nextForm));
    setSaveStatus("saved");
    window.setTimeout(() => setSaveStatus("idle"), 2000);
  }, []);

  const handleSaveDraft = useCallback(async () => {
    if (!form.title.trim()) {
      push("标题为必填项", "error");
      return;
    }
    if (status !== "draft") {
      push("已发布文章请使用「更新发布」", "info");
      return;
    }

    setSaveStatus("saving");
    try {
      const input = buildApiInput(form, "draft");
      if (articleId) {
        const result = await updateAdminArticle(articleId, input);
        setStatus(result.status);
        markSaved(form);
        push("草稿已保存", "success");
      } else {
        const result = await createAdminArticle(input);
        setArticleId(result.id);
        setStatus(result.status);
        markSaved(form);
        router.replace(`/admin/postManagement/${result.id}`);
        push("文章已创建", "success");
      }
    } catch (err) {
      push(errorMessage(err, "保存失败"), "error");
      setSaveStatus("idle");
    }
  }, [articleId, form, markSaved, push, router, status]);

  const handleUpdatePublished = useCallback(async () => {
    if (!form.title.trim()) {
      push("标题为必填项", "error");
      return;
    }
    if (!articleId) {
      push("请先保存草稿再发布", "error");
      return;
    }

    setSaveStatus("saving");
    try {
      const result = await updateAdminArticle(articleId, buildApiInput(form, "published"));
      setStatus(result.status);
      markSaved(form);
      push("文章已更新", "success");
    } catch (err) {
      push(errorMessage(err, "更新失败"), "error");
      setSaveStatus("idle");
    }
  }, [articleId, form, markSaved, push]);

  const handlePublish = useCallback(async () => {
    if (!form.title.trim()) {
      push("标题为必填项", "error");
      return;
    }

    setIsPublishing(true);
    try {
      let targetId = articleId;
      if (!targetId) {
        const created = await createAdminArticle(buildApiInput(form, "draft"));
        targetId = created.id;
        setArticleId(created.id);
        router.replace(`/admin/postManagement/${created.id}`);
      }
      const result = await publishAdminArticle(targetId, buildApiInput(form, "published"));
      setStatus(result.status);
      markSaved(form);
      push("文章已发布", "success");
    } catch (err) {
      push(errorMessage(err, "发布失败"), "error");
    } finally {
      setIsPublishing(false);
    }
  }, [articleId, form, markSaved, push, router]);

  const handleDelete = useCallback(async () => {
    if (!articleId) return;
    if (!(await confirm({ title: "删除这篇文章？", description: "删除后不可恢复。", confirmLabel: "删除", danger: true }))) return;
    setIsDeleting(true);
    try {
      await deleteAdminArticle(articleId);
      push("文章已删除", "success");
      onBack?.();
    } catch (err) {
      push(errorMessage(err, "删除失败"), "error");
    } finally {
      setIsDeleting(false);
    }
  }, [articleId, confirm, onBack, push]);

  const handlePreview = useCallback(async () => {
    setIsPreviewing(true);
    try {
      const result = await previewArticle(form.content_html);
      const previewTitle = escapeHtml(form.title || "无标题");
      const previewWindow = window.open("", "_blank");
      if (previewWindow) {
        previewWindow.document.write(`<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${previewTitle} — Crescent Index</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: "Noto Serif SC", "Songti SC", serif;
      max-width: 720px;
      margin: 0 auto;
      padding: 56px 24px 48px;
      color: #1a1a18;
      line-height: 1.85;
      background: #f4f1ea;
    }
    h1, h2, h3, h4, h5, h6 { margin-top: 1.8em; margin-bottom: 0.6em; line-height: 1.35; }
    h1 { font-size: 2em; }
    h2 { font-size: 1.5em; }
    h3 { font-size: 1.25em; }
    p { margin: 1em 0; }
    code { background: #e8e4db; padding: 2px 6px; border-radius: 3px; font-size: 0.9em; }
    pre { background: #1e293b; color: #e2e8f0; padding: 16px; border-radius: 8px; overflow-x: auto; }
    pre code { background: transparent; color: inherit; padding: 0; }
    .article-codeblock { overflow: hidden; margin: 1.5em 0; border: 1px solid #d8ddd9; border-radius: 12px; background: #1e293b; }
    .article-codeblock-header { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; min-height: 44px; border-bottom: 1px solid #d8ddd9; background: #f1f2ed; padding: 7px 11px; }
    .article-codeblock-dots { display: inline-flex; gap: 5px; }
    .article-codeblock-dot { display: block; width: 9px; height: 9px; border-radius: 50%; background: #ff5f57; }
    .article-codeblock-dot:nth-child(2) { background: #febc2e; }
    .article-codeblock-dot:nth-child(3) { background: #28c840; }
    .article-codeblock-language { color: #526159; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; }
    .article-codeblock-copy { border: 1px solid #d8ddd9; border-radius: 7px; background: #fff; color: #526159; cursor: pointer; padding: 5px 9px; }
    .article-codeblock pre { margin: 0; border-radius: 0; }
    blockquote { border-left: 4px solid #3442e0; margin: 1em 0; padding: 0.5em 1em; background: #ebe7de; }
    img { max-width: 100%; height: auto; border-radius: 8px; }
    a { color: #3442e0; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #d4cfc4; padding: 8px 12px; }
    .preview-banner {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      background: #1a1a18;
      color: #f4f1ea;
      text-align: center;
      padding: 8px;
      font-size: 14px;
      z-index: 100;
    }
  </style>
</head>
<body>
  <div class="preview-banner">预览模式 · ${previewTitle}</div>
  <article>
    <h1>${previewTitle}</h1>
    ${result.content_html}
  </article>
</body>
</html>`);
        previewWindow.document.close();
        highlightCodeBlocks(previewWindow.document);
      }
      push(`预览已生成（${result.word_count} 字，约 ${result.reading_time_minutes} 分钟阅读）`, "info");
    } catch (err) {
      push(errorMessage(err, "预览失败"), "error");
    } finally {
      setIsPreviewing(false);
    }
  }, [form.content_html, form.title, push]);

  useEffect(() => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    if (status !== "draft" || !articleId || !form.title.trim() || !dirty) return;
    autoSaveTimer.current = setTimeout(() => {
      void handleSaveDraft();
    }, 30000);
    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
  }, [articleId, dirty, form, handleSaveDraft, status]);

  const goBack = useCallback(async () => {
    if (dirty && !(await confirm({ title: "有未保存的修改", description: "离开后这些修改会丢失。", confirmLabel: "离开" }))) return;
    if (onBack) onBack();
    else router.push("/admin/postManagement");
  }, [confirm, dirty, onBack, router]);

  const metadataFields: ReactNode = (
    <>
      <Field
        className="article-meta-field"
        inputClassName="article-meta-input"
        label="标题"
        placeholder="给文章起一个清晰的标题"
        value={form.title}
        onChange={(v) => updateField("title", v)}
      />
      <Field
        className="article-meta-field"
        inputClassName="article-meta-input"
        label="链接别名"
        placeholder="6 位字母数字"
        value={form.slug}
        onChange={(v) => updateField("slug", v.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 64))}
      />
      <div className="article-meta-field">
        <span className="article-meta-label-row">
          <span>随机别名</span>
          <button className="article-meta-link-btn" onClick={() => updateField("slug", generateRandomSlug())} type="button">
            重新生成
          </button>
        </span>
        <span className="article-meta-slug">/articles/{form.slug}</span>
      </div>
      <ProjectAssociationField value={form.project_id} onChange={(value) => updateField("project_id", value)} />
      <Field
        label="标题划重点"
        placeholder="从标题中原样复制要强调的短语，可留空"
        value={form.title_emphasis}
        onChange={(value) => updateField("title_emphasis", value)}
      />
      <section className="article-meta-field">
        <h3>修订记录</h3>
        {form.revisions.map((revision, index) => (
          <div key={index} className="grid gap-2 border-t border-[var(--border-soft)] py-3">
            <label>
              日期
              <input
                aria-label={`修订日期 ${index + 1}`}
                className="article-meta-input"
                type="date"
                value={revision.date}
                onChange={(event) =>
                  updateField(
                    "revisions",
                    form.revisions.map((item, position) => (position === index ? { ...item, date: event.target.value } : item)),
                  )
                }
              />
            </label>
            <Field
              label={`修订说明 ${index + 1}`}
              multiline
              value={revision.summary}
              onChange={(value) =>
                updateField(
                  "revisions",
                  form.revisions.map((item, position) => (position === index ? { ...item, summary: value } : item)),
                )
              }
            />
            <button type="button" onClick={() => updateField("revisions", form.revisions.filter((_, position) => position !== index))}>
              移除此条修订
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            updateField("revisions", [
              ...form.revisions,
              { date: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" }), summary: "" },
            ])
          }
        >
          添加修订记录
        </button>
      </section>
      <CoverImageField value={form.cover_url} onChange={(v) => updateField("cover_url", v)} />
      <label className="article-meta-field">
        <span className="article-meta-label-row">
          <span>合集</span>
        </span>
        <select
          className="article-meta-input"
          value={form.category_id ?? ""}
          onChange={(event) => updateField("category_id", event.target.value ? Number(event.target.value) : null)}
        >
          <option value="">未归入合集</option>
          {collections.map((collection) => (
            <option key={collection.id} value={collection.id}>
              {collection.name}
            </option>
          ))}
        </select>
        {collectionsError ? <p className="mt-2 text-xs text-[var(--danger)]">{collectionsError}</p> : null}
      </label>
      <Field
        className="article-meta-field"
        inputClassName="article-meta-input"
        label="标签"
        meta={<span className="text-xs text-[var(--muted)]">与札记共用，逗号分隔</span>}
        placeholder="例如：方法, 随笔"
        value={form.tagText}
        onChange={(v) => updateField("tagText", v)}
      />
      <Field
        className="article-meta-field"
        inputClassName="article-meta-input article-meta-textarea"
        label="摘要"
        meta={<span className="article-meta-counter">{form.excerpt.length}/500</span>}
        multiline
        placeholder="一两句话概括文章要点，用于列表与分享预览"
        value={form.excerpt}
        onChange={(v) => updateField("excerpt", v.slice(0, 500))}
      />
      <div className="article-meta-field">
        <span className="article-meta-label-row">
          <span>状态</span>
        </span>
        <div className="article-meta-status">
          <Badge tone={status === "draft" ? "amber" : status === "published" ? "green" : "neutral"}>{statusLabel(status)}</Badge>
          {dirty ? <Badge tone="amber">未保存</Badge> : null}
        </div>
      </div>
    </>
  );

  if (isLoading) {
    return (
      <main className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-[var(--background-soft)] text-[var(--muted)]">
        <Loader2 className="animate-spin" size={22} />
        <span className="ml-3 font-lab-mono text-sm">正在加载文章…</span>
      </main>
    );
  }

  const saveIndicator =
    saveStatus === "saving" ? (
      <>
        <Loader2 size={12} className="animate-spin" />
        保存中…
      </>
    ) : saveStatus === "saved" ? (
      <>
        <CheckCircle2 size={12} className="text-[var(--success)]" />
        已保存
      </>
    ) : dirty ? (
      <>
        <Clock size={12} />
        未保存
      </>
    ) : (
      <>
        <CheckCircle2 size={12} className="text-[var(--success)]" />
        {status === "draft" && articleId ? "草稿将自动保存" : "已同步"}
      </>
    );

  return (
    <main className="article-editor flex min-h-[calc(100dvh-4rem)] flex-col bg-[var(--background-soft)] lg:h-[calc(100dvh-4rem)] lg:min-h-[700px] lg:overflow-hidden">
      <header className="article-editor-header flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border-soft)] bg-[var(--surface)] px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Button icon={<ArrowLeft size={15} />} variant="ghost" onClick={() => void goBack()}>
            返回列表
          </Button>
          <span className="hidden h-6 w-px bg-[var(--border-soft)] sm:block" />
          <div className="min-w-0">
            <span className="block text-xs font-medium text-[var(--muted)]">{statusLabel(status)}</span>
            <strong className="block truncate text-sm text-[var(--text-strong)]">{form.title || "未命名文章"}</strong>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-[var(--border-soft)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs text-[var(--muted)]">
          {saveIndicator}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {articleId ? (
            <Button
              disabled={isDeleting}
              icon={isDeleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
              variant="secondary"
              onClick={() => void handleDelete()}
            >
              删除
            </Button>
          ) : null}
          <Button
            disabled={isPreviewing}
            icon={isPreviewing ? <Loader2 size={15} className="animate-spin" /> : <Eye size={15} />}
            variant="secondary"
            onClick={() => void handlePreview()}
          >
            预览
          </Button>
          {status === "draft" ? (
            <Button
              disabled={saveStatus === "saving"}
              icon={saveStatus === "saving" ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              variant="secondary"
              onClick={() => void handleSaveDraft()}
            >
              保存草稿
            </Button>
          ) : (
            <Button
              disabled={saveStatus === "saving"}
              icon={saveStatus === "saving" ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              variant="secondary"
              onClick={() => void handleUpdatePublished()}
            >
              更新发布
            </Button>
          )}
          {status === "draft" ? (
            <Button
              disabled={isPublishing}
              icon={isPublishing ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              variant="primary"
              onClick={() => void handlePublish()}
            >
              发布
            </Button>
          ) : null}
        </div>
      </header>

      <section className="grid min-h-0 flex-1 bg-[var(--background-soft)] lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="article-editor-aside max-h-[46vh] overflow-y-auto border-b border-[var(--border-soft)] lg:max-h-none lg:border-b-0">
          <div className="article-meta-head">
            <h2>元数据</h2>
            <p>完善标题、合集与摘要，移动端也可以直接编辑。</p>
          </div>
          <div className="article-meta-stack">{metadataFields}</div>
        </aside>

        <div className="article-editor-main min-h-0 overflow-hidden p-3 md:p-5">
          <TipTapEditor content={form.content_html} onChange={(html) => updateField("content_html", html)} onSave={() => void (status === "draft" ? handleSaveDraft() : handleUpdatePublished())} />
        </div>
      </section>
    </main>
  );
}

function statusLabel(status: string): string {
  switch (status) {
    case "published":
      return "已发布";
    case "archived":
      return "已归档";
    case "scheduled":
      return "定时发布";
    default:
      return "草稿";
  }
}
