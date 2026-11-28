"use client";

import Link from "next/link";
import { AnchorHTMLAttributes, ReactNode } from "react";
import { HTMLMotionProps, motion } from "motion/react";
import { cn } from "@/lib/utils";
import { buttonPress } from "@/components/home/motionConfig";

type ButtonProps = HTMLMotionProps<"button"> & {
  children: ReactNode;
  icon?: ReactNode;
  variant?: ButtonVariant;
};

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const variants = {
  primary: "bg-[var(--blue)] text-[var(--background)] shadow-[var(--shadow-tight)] hover:brightness-110",
  secondary: "border border-[var(--border)] bg-[var(--surface)] text-[var(--text-strong)] hover:border-[var(--text-strong)] hover:bg-[var(--surface-raised)]",
  ghost: "text-[var(--muted)] hover:bg-[var(--surface-field)] hover:text-[var(--text-strong)]",
  danger: "bg-[var(--danger)] text-white hover:brightness-110",
};

const baseClass =
  "inline-flex h-11 items-center justify-center gap-2 rounded-[var(--radius)] px-4 text-sm font-semibold transition-[background,border-color,color,filter,transform] duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45";

export function Button({ children, icon, variant = "secondary", className, type = "button", ...props }: ButtonProps) {
  return (
    <motion.button
      className={cn(baseClass, variants[variant], className)}
      type={type}
      {...buttonPress}
      {...props}
    >
      {icon}
      <span>{children}</span>
    </motion.button>
  );
}

type ButtonLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  children: ReactNode;
  icon?: ReactNode;
  variant?: ButtonVariant;
};

export function ButtonLink({ children, href, icon, variant = "secondary", className, ...props }: ButtonLinkProps) {
  return (
    <motion.div {...buttonPress} className="inline-flex">
      <Link className={cn(baseClass, variants[variant], className)} href={href} {...props}>
        {icon}
        <span>{children}</span>
      </Link>
    </motion.div>
  );
}
