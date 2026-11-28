import { ReactNode } from "react";
import { cn } from "@/lib/utils";

type FilterChipProps = {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
};

/** 列表筛选用的胶囊按钮；选中态与公开站标签一致，墨色实底。 */
export function FilterChip({ active, onClick, children }: FilterChipProps) {
  return (
    <button
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-3 text-xs font-semibold transition-colors",
        active
          ? "border-[var(--text-strong)] bg-[var(--text-strong)] text-[var(--background)]"
          : "border-[var(--border)] text-[var(--muted)] hover:border-[var(--text-strong)] hover:text-[var(--text-strong)]",
      )}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}
