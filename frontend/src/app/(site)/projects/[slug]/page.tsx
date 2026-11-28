import { notFound, redirect } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { getPublicProject } from "@/lib/api/projects";

export default async function LegacyProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const project = await getPublicProject(slug);
    redirect(project.has_page ? `/p/${project.slug}/` : `/projects#${project.slug}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
