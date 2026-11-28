"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ObservatoryRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin/notes");
  }, [router]);
  return <main className="px-6 py-10 text-sm text-[var(--muted)]">札记已经独立成页，正在前往札记…</main>;
}