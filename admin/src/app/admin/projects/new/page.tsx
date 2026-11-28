"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { createAdminProject, type ProjectPhase } from "@/lib/api/projects";
import { projectPhases } from "@/components/admin/projectPhase";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { errorMessage } from "@/lib/utils";

export default function NewProjectPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [phase, setPhase] = useState<Exclude<ProjectPhase, "">>("research");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function updateName(value: string) {
    setName(value);
    if (!slugTouched) setSlug(value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const project = await createAdminProject({ name, slug, phase });
      await queryClient.invalidateQueries({ queryKey: ["admin", "projects"] });
      router.push(`/admin/projects/${project.id}`);
    } catch (err) {
      setError(errorMessage(err, "创建失败"));
      setPending(false);
    }
  }

  return (
    <main className="flex-1 overflow-auto px-4 py-6 md:px-8">
      <form className="mx-auto flex max-w-xl flex-col gap-4" onSubmit={handleSubmit}>
        <header>
          <h1 className="font-lab-display text-3xl font-semibold text-[var(--text-strong)]">新建项目</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">先记下名称、地址和月相。目标、页面和进展在创建后填写。</p>
        </header>
        <Field label="名称" onChange={updateName} value={name} />
        <Field label="地址" meta={<span className="text-[var(--muted-low)]">小写字母、数字和连字符</span>} onChange={(value) => { setSlugTouched(true); setSlug(value); }} placeholder="lantern" value={slug} />
        <SelectField label="月相" onChange={(value) => setPhase(value as Exclude<ProjectPhase, "">)} options={projectPhases.map((item) => ({ value: item.value, label: `${item.name} · ${item.label}` }))} value={phase} />
        {error && <p className="text-sm text-[var(--danger)]" role="alert">{error}</p>}
        <div className="flex gap-2">
          <Button disabled={pending} type="submit" variant="primary">{pending ? "正在创建…" : "创建并进入档案"}</Button>
          <Button onClick={() => router.push("/admin/projects")} type="button">取消</Button>
        </div>
      </form>
    </main>
  );
}
