"use client";

import { useQuery } from "@tanstack/react-query";
import { SelectField } from "@/components/ui/field";
import { listAdminProjects } from "@/lib/api/projects";
import { errorMessage } from "@/lib/utils";

export function ProjectAssociationField({ value, onChange }: { value: number | null; onChange: (id: number | null) => void }) {
  const projects = useQuery({ queryKey: ["admin", "projects"], queryFn: listAdminProjects });
  return (
    <SelectField
      disabled={projects.isError}
      label="关联项目"
      meta={projects.isError && <span className="text-[var(--danger)]" role="alert">{errorMessage(projects.error, "关联项目加载失败")}</span>}
      onChange={(id) => onChange(id ? Number(id) : null)}
      options={[{ value: "", label: "不关联项目" }, ...(projects.data?.items ?? []).map((project) => ({ value: String(project.id), label: project.name }))]}
      value={value === null ? "" : String(value)}
    />
  );
}
