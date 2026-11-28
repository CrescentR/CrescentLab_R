"use client";

import { useRouter } from "next/navigation";
import { ArticleEditorWorkspace } from "@/components/admin/articleEditorWorkspace";

export default function NewPostPage() {
  const router = useRouter();
  return <ArticleEditorWorkspace initialArticleId={null} onBack={() => router.push("/admin/postManagement")} />;
}
