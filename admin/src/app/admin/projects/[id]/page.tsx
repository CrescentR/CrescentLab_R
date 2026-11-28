"use client";

import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getAdminProject, updateAdminProject, type ClosureKind, type ProjectPhase, type UpdateProjectInput } from "@/lib/api/projects";
import { projectPhases } from "@/components/admin/projectPhase";
import { useProjectDirty } from "@/components/admin/projectDirty";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/utils";

const emptyForm: UpdateProjectInput = {
  name: "", slug: "", tagline: "", phase: "research", goal: "", boundary: "", closure_kind: "", closure_reason: "", repo_url: "", demo_url: "",
};

export default function ProjectProfilePage() {
  const id = Number(useParams<{ id: string }>().id);
  const project = useQuery({ queryKey: ["admin", "project", id], queryFn: () => getAdminProject(id), enabled: id > 0 });
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { push } = useToast();
  const { setDirty } = useProjectDirty();
  const [form, setForm] = useState<UpdateProjectInput>(emptyForm);
  const [saved, setSaved] = useState("");
  const [appliedKey, setAppliedKey] = useState("");
  const [pending, setPending] = useState(false);
  const loadedKey = project.data?.updated_at ?? "";
  if (project.data && loadedKey !== appliedKey) {
    const next = profileOf(project.data);
    setAppliedKey(loadedKey);
    setForm(next);
    setSaved(JSON.stringify(next));
  }

  const dirty = saved !== "" && JSON.stringify(form) !== saved;
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);

  function update<K extends keyof UpdateProjectInput>(key: K, value: UpdateProjectInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!project.data) return;
    if (project.data.status === "published" && form.slug !== project.data.slug) {
      if (!(await confirm({ title: "修改已公开项目的地址？", description: `旧地址 /p/${project.data.slug}/ 将失效。`, confirmLabel: "仍然保存" }))) return;
    }
    setPending(true);
    try {
      const next = await updateAdminProject(id, form);
      queryClient.setQueryData(["admin", "project", id], next);
      await queryClient.invalidateQueries({ queryKey: ["admin", "projects"] });
      push("档案已保存", "success");
    } catch (err) {
      push(errorMessage(err, "保存失败"), "error");
    } finally {
      setPending(false);
    }
  }

  if (project.isPending) return <p className="text-sm text-[var(--muted)]">正在读取档案…</p>;
  if (project.isError) return null;

  return (
    <form className="grid gap-4 lg:grid-cols-2" onSubmit={handleSubmit}>
      <Field label="名称" onChange={(value) => update("name", value)} value={form.name} />
      <Field label="标语" onChange={(value) => update("tagline", value)} value={form.tagline} />
      <Field label="地址" onChange={(value) => update("slug", value)} value={form.slug} />
      <SelectField
        label="月相"
        onChange={(value) => {
          const phase = value as ProjectPhase;
          setForm((current) => ({ ...current, phase, ...(phase === "waning" ? {} : { closure_kind: "", closure_reason: "" }) }));
        }}
        options={[...(form.phase === "" ? [{ value: "", label: "未设月相" }] : []), ...projectPhases.map((item) => ({ value: item.value, label: `${item.name} · ${item.label}` }))]}
        value={form.phase}
      />
      {form.phase === "waning" && (
        <>
          <SelectField label="退出类型" onChange={(value) => update("closure_kind", value as ClosureKind)} options={[{ value: "archived", label: "归档" }, { value: "abandoned", label: "放弃" }]} value={form.closure_kind} />
          <Field label="退出原因" onChange={(value) => update("closure_reason", value)} value={form.closure_reason} />
        </>
      )}
      <Field className="lg:col-span-2" label="目标" multiline onChange={(value) => update("goal", value)} value={form.goal} />
      <Field className="lg:col-span-2" label="边界" multiline onChange={(value) => update("boundary", value)} value={form.boundary} />
      <Field label="仓库" onChange={(value) => update("repo_url", value)} placeholder="https://" value={form.repo_url} />
      <Field label="站外链接" onChange={(value) => update("demo_url", value)} placeholder="https://" value={form.demo_url} />
      <div className="lg:col-span-2">
        <Button disabled={pending || !dirty} type="submit" variant="primary">{pending ? "正在保存…" : "保存档案"}</Button>
      </div>
    </form>
  );
}

function profileOf(project: { name: string; slug: string; tagline: string; phase: ProjectPhase; goal: string; boundary: string; closure_kind: ClosureKind; closure_reason: string; repo_url: string; demo_url: string }): UpdateProjectInput {
  return {
    name: project.name, slug: project.slug, tagline: project.tagline, phase: project.phase,
    goal: project.goal, boundary: project.boundary, closure_kind: project.closure_kind,
    closure_reason: project.closure_reason, repo_url: project.repo_url, demo_url: project.demo_url,
  };
}
