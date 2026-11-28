import { ReactNode } from "react";
import { cn } from "@/lib/utils";

type BadgeProps = {
  children: ReactNode;
  tone?: "cyan" | "purple" | "neutral" | "green" | "amber" | "rose";
  className?: string;
};

export function Badge({ children, tone = "neutral", className }: BadgeProps) {
  const tones = {
    cyan: "border-[color-mix(in_srgb,var(--cyan)_32%,transparent)] bg-[var(--cyan-soft)] text-[var(--cyan)]",
    purple: "border-[color-mix(in_srgb,var(--purple)_32%,transparent)] bg-[var(--purple-soft)] text-[var(--purple)]",
    neutral: "border-[var(--border)] bg-transparent text-[var(--muted)]",
    green: "border-[color-mix(in_srgb,var(--success)_32%,transparent)] bg-[var(--success-soft)] text-[var(--success)]",
    amber: "border-[color-mix(in_srgb,var(--amber)_32%,transparent)] bg-[var(--amber-soft)] text-[var(--amber)]",
    rose: "border-[color-mix(in_srgb,var(--rose)_32%,transparent)] bg-[var(--rose-soft)] text-[var(--rose)]",
  };

  return (
    <span
      className={cn(
        "inline-flex h-6 items-center whitespace-nowrap rounded-[4px] px-2 font-lab-mono text-xs uppercase",
        "border",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
