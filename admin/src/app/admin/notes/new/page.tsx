"use client";

import { NoteEditor } from "@/components/admin/noteEditor";

export default function NewNotePage() {
  return (
    <main className="flex-1 overflow-auto px-4 py-6 md:px-8">
      <NoteEditor noteId={null} />
    </main>
  );
}
