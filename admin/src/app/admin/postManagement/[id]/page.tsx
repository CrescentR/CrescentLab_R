"use client";

import { useParams, useRouter } from "next/navigation";
import { ArticleEditorWorkspace } from "@/components/admin/articleEditorWorkspace";

export default function EditPostPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const articleId = Number(params.id);

  if (!Number.isInteger(articleId) || articleId < 1) {
    return (
      <main className="flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-center gap-4 bg-[var(--background-soft)] px-4 text-center">
        <p className="text-sm text-[var(--danger)]">文章不存在或链接无效。</p>
        <button
          className="text-sm text-[var(--blue)] underline-offset-2 hover:underline"
          onClick={() => router.push("/admin/postManagement")}
          type="button"
        >
          返回文章列表
        </button>
      </main>
    );
  }

  return (
    <ArticleEditorWorkspace
      initialArticleId={articleId}
      onBack={() => router.push("/admin/postManagement")}
    />
  );
}
