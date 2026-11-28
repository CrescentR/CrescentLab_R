"use client";

import { useParams } from "next/navigation";
import { NoteEditor } from "@/components/admin/noteEditor";

export default function NotePage() {
  const id = Number(useParams<{ id: string }>().id);
  return (
    <main className="flex-1 overflow-auto px-4 py-6 md:px-8">
      {Number.isInteger(id) && id > 0 ? <NoteEditor noteId={id} /> : <p className="text-sm text-[var(--danger)]">札记不存在</p>}
    </main>
  );
}
