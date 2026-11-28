"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function BuildsRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin/projects");
  }, [router]);
  return <main className="px-6 py-10 text-sm text-[var(--muted)]">进展已经并入项目，正在前往项目…</main>;
}
