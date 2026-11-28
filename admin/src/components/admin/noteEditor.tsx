"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createAdminNote, deleteAdminNote, getAdminNote, updateAdminNote, type NoteInput, type NoteKind, type NoteStatus } from "@/lib/api/notes";
import { listAdminProjects } from "@/lib/api/projects";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/utils";

type NoteForm = NoteInput & { tagText: string };

const emptyForm: NoteForm = {
  project_id: null, kind: "note", title: "", body_md: "", next_step: "", tags: [], status: "draft", happened_at: "", tagText: "",
};

export function NoteEditor({ noteId }: { noteId: number | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { push } = useToast();
  const note = useQuery({ queryKey: ["admin", "note", noteId], queryFn: () => getAdminNote(noteId!), enabled: noteId !== null });
  const projects = useQuery({ queryKey: ["admin", "projects"], queryFn: listAdminProjects });
  const [form, setForm] = useState<NoteForm>(() => ({ ...emptyForm, happened_at: new Date().toISOString().slice(0, 10) }));
  const [saved, setSaved] = useState("");
  const [appliedKey, setAppliedKey] = useState("");
  const [pending, setPending] = useState(false);
  const loadedKey = note.data ? `${note.data.id}:${note.data.updated_at}` : "";
  if (noteId === null && saved === "" && appliedKey === "") {
    setAppliedKey("new");
    setSaved(JSON.stringify(form));
  }
  if (note.data && loadedKey !== appliedKey) {
    const next = { ...inputOf(note.data), happened_at: note.data.happened_at.slice(0, 10), tagText: (note.data.tags ?? []).join(", ") };
    setAppliedKey(loadedKey);
    setForm(next);
    setSaved(JSON.stringify(next));
  }

  const dirty = saved !== "" && JSON.stringify(form) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  function update<K extends keyof NoteForm>(key: K, value: NoteForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function goBack() {
    if (dirty && !(await confirm({ title: "有未保存的修改", description: "离开后这些修改会丢失。", confirmLabel: "离开" }))) return;
    router.push("/admin/notes");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const input: NoteInput = {
      ...form,
      project_id: form.project_id,
      next_step: form.kind === "progress" ? form.next_step : "",
      tags: form.tagText.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean),
      happened_at: `${form.happened_at}T12:00:00+08:00`,
    };
    setPending(true);
    try {
      const savedNote = noteId === null ? await createAdminNote(input) : await updateAdminNote(noteId, input);
      await queryClient.invalidateQueries({ queryKey: ["admin", "notes"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", "projects"] });
      push(noteId === null ? "札记已创建" : "札记已保存", "success");
      if (noteId === null) router.replace(`/admin/notes/${savedNote.id}`);
      else {
        const next = { ...inputOf(savedNote), happened_at: savedNote.happened_at.slice(0, 10), tagText: (savedNote.tags ?? []).join(", ") };
        setForm(next);
        setSaved(JSON.stringify(next));
      }
    } catch (err) {
      push(errorMessage(err, "保存失败"), "error");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (noteId === null) return;
    if (!(await confirm({ title: "删除这条札记？", confirmLabel: "删除", danger: true }))) return;
    try {
      await deleteAdminNote(noteId);
      await queryClient.invalidateQueries({ queryKey: ["admin", "notes"] });
      router.push("/admin/notes");
    } catch (err) {
      push(errorMessage(err, "删除失败"), "error");
    }
  }

  if (noteId !== null && note.isPending) return <p className="text-sm text-[var(--muted)]">正在读取札记…</p>;
  if (note.isError) return <p className="text-sm text-[var(--danger)]" role="alert">{errorMessage(note.error, "札记加载失败")}</p>;

  return (
    <form className="mx-auto flex max-w-3xl flex-col gap-4" onSubmit={handleSubmit}>
      <button className="self-start text-xs text-[var(--muted)]" onClick={goBack} type="button">返回札记</button>
      <h1 className="font-lab-display text-3xl font-semibold text-[var(--text-strong)]">{noteId === null ? "新建札记" : "编辑札记"}</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <SelectField label="类型" onChange={(value) => update("kind", value as NoteKind)} options={[{ value: "note", label: "札记" }, { value: "progress", label: "进展" }]} value={form.kind} />
        <SelectField label="状态" onChange={(value) => update("status", value as NoteStatus)} options={[{ value: "draft", label: "草稿" }, { value: "published", label: "公开" }]} value={form.status} />
        <Field className="md:col-span-2" label="标题" onChange={(value) => update("title", value)} value={form.title} />
        <SelectField
          label="项目"
          onChange={(value) => update("project_id", value ? Number(value) : null)}
          options={[{ value: "", label: form.kind === "progress" ? "必须选择项目" : "不关联项目" }, ...(projects.data?.items ?? []).map((project) => ({ value: String(project.id), label: project.name }))]}
          value={form.project_id === null ? "" : String(form.project_id)}
        />
        <label className="flex flex-col gap-2 text-sm">
          <span className="text-[var(--muted)]">日期</span>
          <input className="field-surface h-[46px] rounded-[var(--radius)] px-4" onChange={(event) => update("happened_at", event.target.value)} type="date" value={form.happened_at} />
        </label>
        <Field className="md:col-span-2" label="正文" multiline onChange={(value) => update("body_md", value)} value={form.body_md} />
        {form.kind === "progress" && <Field className="md:col-span-2" label="下一步" onChange={(value) => update("next_step", value)} value={form.next_step} />}
        <Field className="md:col-span-2" label="标签" meta={<span className="text-[var(--muted-low)]">用逗号分隔</span>} onChange={(value) => update("tagText", value)} value={form.tagText} />
      </div>
      <div className="flex gap-2">
        <Button disabled={pending || !dirty} type="submit" variant="primary">{pending ? "正在保存…" : "保存"}</Button>
        {noteId !== null && <Button onClick={remove} type="button" variant="danger">删除</Button>}
      </div>
    </form>
  );
}

function inputOf(note: { project_id: number | null; kind: NoteKind; title: string; body_md: string; next_step: string; tags: string[] | null; status: NoteStatus }): NoteInput {
  return {
    project_id: note.project_id,
    kind: note.kind,
    title: note.title,
    body_md: note.body_md,
    next_step: note.next_step,
    tags: note.tags ?? [],
    status: note.status,
    happened_at: "",
  };
}
