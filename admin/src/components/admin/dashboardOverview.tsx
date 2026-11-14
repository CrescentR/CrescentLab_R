"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FileText, Flame, PenLine } from "lucide-react";
import { listAdminArticles, type ArticleListItem } from "@/lib/api/articles";
import { listAdminNotes } from "@/lib/api/notes";
import { listAdminProjects } from "@/lib/api/projects";
import { getAuthUser } from "@/lib/api/client";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { errorMessage } from "@/lib/utils";

const createLinks = [
  { label: "新建文章", href: "/admin/postManagement/new", icon: FileText },
  { label: "新建札记", href: "/admin/notes/new", icon: PenLine },
  { label: "新建项目", href: "/admin/projects/new", icon: Flame },
] as const;

function greetingLabel(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "早上好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
}

function statusLabel(status: ArticleListItem["status"]): string {
  if (status === "published") return "已发布";
  if (status === "draft") return "草稿";
  if (status === "scheduled") return "定时";
  return "归档";
}

export function DashboardOverview() {
  const user = getAuthUser();
  const displayName = user?.nickname || user?.username || "管理员";
  const articles = useQuery({ queryKey: ["admin", "articles", "total"], queryFn: () => listAdminArticles({ page_size: 5 }) });
  const notes = useQuery({ queryKey: ["admin", "notes", "total"], queryFn: () => listAdminNotes() });
  const projects = useQuery({ queryKey: ["admin", "projects"], queryFn: listAdminProjects });
  const stats = [
    { label: "文章", query: articles },
    { label: "札记", query: notes },
    { label: "项目", query: projects },
  ];
  const statsError = stats.find((item) => item.query.isError);

  return (
    <main className="flex-1 overflow-auto px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="grid gap-5 lg:grid-cols-[1fr_auto]">
          <Panel className="lab-card p-6 md:p-7">
            <Badge tone="cyan">管理控制台</Badge>
            <h1 className="mt-4 font-lab-display text-3xl font-semibold leading-tight text-[var(--text-strong)]">
              {greetingLabel()}，{displayName}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">从这里写文章、札记，或登记一个新项目。</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {createLinks.map((item) => (
                <ButtonLink href={item.href} icon={<item.icon size={15} />} key={item.href} variant="primary">
                  {item.label}
                </ButtonLink>
              ))}
            </div>
          </Panel>

          <Panel className="lab-card grid min-w-[240px] grid-cols-3 gap-4 p-5 sm:min-w-[320px]">
            {stats.map((item) => (
              <div key={item.label}>
                <span className="block text-xs text-[var(--muted-low)]">{item.label}</span>
                <strong className="mt-2 block text-3xl font-semibold text-[var(--text-strong)]">
                  {item.query.isPending || item.query.isError ? "—" : item.query.data.total}
                </strong>
              </div>
            ))}
            {statsError && (
              <p className="col-span-3 text-sm text-[var(--danger)]" role="alert">
                {errorMessage(statsError.query.error, "统计加载失败")}
              </p>
            )}
          </Panel>
        </header>

        <Panel className="lab-card overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-[var(--border-soft)] px-5 py-4">
            <h2 className="font-lab-display text-lg font-semibold text-[var(--text-strong)]">最近文章</h2>
            <Link className="text-xs text-[var(--muted)] transition-colors hover:text-[var(--blue)]" href="/admin/postManagement">
              查看全部
            </Link>
          </div>
          {articles.isPending ? (
            <div className="px-5 py-14 text-center text-sm text-[var(--muted)]">正在读取最近内容…</div>
          ) : articles.isError ? (
            <p className="px-5 py-14 text-center text-sm text-[var(--danger)]" role="alert">
              {errorMessage(articles.error, "文章加载失败")}
            </p>
          ) : articles.data.items.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <p className="text-sm text-[var(--muted)]">还没有文章</p>
              <ButtonLink className="mt-4" href="/admin/postManagement/new" icon={<PenLine size={15} />} variant="secondary">
                去写第一篇
              </ButtonLink>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-soft)]">
              {articles.data.items.map((article) => (
                <li key={article.id}>
                  <Link className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-[var(--surface-field)] sm:flex-row sm:items-center sm:justify-between" href={`/admin/postManagement/${article.id}`}>
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-semibold text-[var(--text-strong)]">{article.title || "未命名文章"}</h3>
                      <p className="mt-1 text-xs text-[var(--muted-low)]">更新 {formatDate(article.updated_at)}</p>
                    </div>
                    <Badge tone={article.status === "published" ? "green" : "amber"}>{statusLabel(article.status)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </main>
  );
}
