"use client";

import { createContext, ReactNode, useContext, useEffect, useState } from "react";

type ProjectDirtyValue = {
  dirty: boolean;
  setDirty: (dirty: boolean) => void;
};

const ProjectDirtyContext = createContext<ProjectDirtyValue | null>(null);

/** 项目档案有未保存修改时，拦截刷新和页签切换。 */
export function ProjectDirtyProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  return <ProjectDirtyContext.Provider value={{ dirty, setDirty }}>{children}</ProjectDirtyContext.Provider>;
}

export function useProjectDirty() {
  const value = useContext(ProjectDirtyContext);
  if (!value) throw new Error("useProjectDirty must be used within ProjectDirtyProvider");
  return value;
}
