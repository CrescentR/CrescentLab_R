"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText,
  PenLine,
  Pin,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import {
  deleteAdminArticle,
  listAdminArticles,
  type ArticleListItem,
  type ArticleStatus,
} from "@/lib/api/articles";
import { errorMessage } from "@/lib/utils";
import { useConfirm } from "@/components/ui/confirm";
import { FilterChip } from "@/components/ui/filterChip";

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function statusTone(status: ArticleStatus): "amber" | "green" | "neutral" | "cyan" {
  if (status === "published") return "green";
  if (status === "draft") return "amber";
  if (status === "scheduled") return "cyan";
  return "neutral";
}

function statusLabel(status: ArticleStatus): string {
  if (status === "published") return "已发布";
  if (status === "draft") return "草稿";
  if (status === "scheduled") return "定时";
  return "归档";
}

export function ArticleWorkspace() {
  const router = useRouter();
  const { push } = useToast();
  const confirm = useConfirm();
  const [articles, setArticles] = useState<ArticleListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<ArticleStatus | "">("");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchArticles = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listAdminArticles({
        page_size: 50,
        status: statusFilter || undefined,
        search: searchQuery || undefined,
      });
      setArticles(result.items);
    } catch (err) {
      push(errorMessage(err, "加载文章列表失败"), "error");
    } finally {
      setLoading(false);
    }
  }, [push, searchQuery, statusFilter]);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      try {
        const result = await listAdminArticles({
          page_size: 50,
          status: statusFilter || undefined,
          search: searchQuery || undefined,
        });
        if (active) setArticles(result.items);
      } catch (err) {
        if (active) push(errorMessage(err, "加载文章列表失败"), "error");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [push, searchQuery, statusFilter]);

  async function handleDelete(article: ArticleListItem) {
    if (!(await confirm({ title: `删除「${article.title || "未命名文章"}」？`, description: "删除后不可恢复。", confirmLabel: "删除", danger: true }))) return;
    try {
      await deleteAdminArticle(article.id);
      push("文章已删除", "success");
      await fetchArticles();
    } catch (err) {
      push(errorMessage(err, "删除失败"), "error");
    }
  }

  return (
    <main className="flex-1 overflow-auto px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <Panel className="lab-card p-6">
            <Badge tone="purple">内容</Badge>
            <h1 className="mt-4 font-lab-display text-3xl font-semibold text-[var(--text-strong)]">
              文章管理
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-[var(--muted)]">
              管理笔记草稿与已发布内容。从列表进入编辑页，保存草稿、发布或删除。
            </p>
            <ButtonLink className="mt-4" href="/admin/postManagement/new" icon={<Plus size={15} />} variant="primary">
              新建文章
            </ButtonLink>
          </Panel>

          <Panel className="lab-card p-5">
            <h2 className="font-lab-display text-lg font-semibold text-[var(--text-strong)]">筛选</h2>
            <div className="mt-4 flex items-center gap-2">
              <Search size={16} className="text-[var(--muted)]" />
              <input
                className="field-surface h-10 flex-1 rounded-[var(--radius)] px-4 text-sm text-[var(--text)] outline-none"
                placeholder="搜索标题…"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {(["", "draft", "published", "archived"] as const).map((value) => (
                <FilterChip active={statusFilter === value} key={value || "all"} onClick={() => setStatusFilter(value)}>
                  {value === "" ? "全部" : statusLabel(value)}
                </FilterChip>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius)] border border-[var(--border-soft)] bg-[var(--surface-field)] p-3">
                <span className="font-lab-mono text-xs uppercase text-[var(--muted-low)]">合计</span>
                <strong className="mt-1 block text-2xl text-[var(--text-strong)]">{articles.length}</strong>
              </div>
              <div className="rounded-[var(--radius)] border border-[var(--border-soft)] bg-[var(--surface-field)] p-3">
                <span className="font-lab-mono text-xs uppercase text-[var(--muted-low)]">已发布</span>
                <strong className="mt-1 block text-2xl text-[var(--text-strong)]">
                  {articles.filter((item) => item.status === "published").length}
                </strong>
              </div>
            </div>
          </Panel>
        </header>

        <Panel className="lab-card overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-[var(--border-soft)] px-5 py-4">
            <div className="flex items-center gap-2 text-[var(--text-strong)]">
              <FileText size={16} />
              <h2 className="font-lab-display text-lg font-semibold">文章列表</h2>
            </div>
            <span className="font-lab-mono text-xs text-[var(--muted)]">
              {loading ? "加载中…" : `${articles.length} 条`}
            </span>
          </div>

          {loading ? (
            <div className="px-5 py-16 text-center font-lab-mono text-sm text-[var(--muted)]">正在读取文章…</div>
          ) : articles.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <p className="font-lab-mono text-sm text-[var(--muted)]">还没有文章，先写一篇吧。</p>
              <ButtonLink className="mt-4" href="/admin/postManagement/new" icon={<PenLine size={15} />} variant="secondary">
                开始写作
              </ButtonLink>
            </div>
          ) : (
            <ul className="article-admin-list">
              {articles.map((article) => (
                <li className="article-admin-item" key={article.id}>
                  <Link className="article-admin-item-main" href={`/admin/postManagement/${article.id}`}>
                    <div className="article-admin-item-tags">
                      <Badge tone={statusTone(article.status)}>{statusLabel(article.status)}</Badge>
                      {article.is_pinned && (
                        <Badge tone="cyan">
                          <Pin className="mr-1 inline" size={11} />
                          置顶
                        </Badge>
                      )}
                      <span className="article-admin-item-slug">/{article.slug}</span>
                    </div>
                    <h3 className="article-admin-item-title">{article.title || "未命名文章"}</h3>
                    {article.excerpt ? (
                      <p className="article-admin-item-excerpt">{article.excerpt}</p>
                    ) : null}
                    <p className="article-admin-item-meta">
                      <span>更新 {formatDate(article.updated_at)}</span>
                      {article.published_at ? <span>发布 {formatDate(article.published_at)}</span> : null}
                      <span>{article.reading_time_minutes || 1} 分钟</span>
                      <span>{article.view_count} 次阅读</span>
                    </p>
                  </Link>
                  <div className="article-admin-item-actions">
                    <button
                      className="article-admin-action article-admin-action-delete"
                      type="button"
                      onClick={() => void handleDelete(article)}
                    >
                      <Trash2 size={14} strokeWidth={2} />
                      删除
                    </button>
                    <button
                      className="article-admin-action article-admin-action-edit"
                      type="button"
                      onClick={() => router.push(`/admin/postManagement/${article.id}`)}
                    >
                      <PenLine size={14} strokeWidth={2} />
                      编辑
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </main>
  );
}
