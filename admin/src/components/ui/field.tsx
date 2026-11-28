import { ReactNode } from "react";
import { cn } from "@/lib/utils";

const controlClassName = cn(
  "field-surface block w-full rounded-[var(--radius)] px-4 py-3 text-sm text-[var(--text)] outline-none transition-[border-color,background-color,box-shadow]",
  "focus:border-[var(--blue)] focus:bg-[var(--surface)] focus:shadow-[0_0_0_3px_var(--blue-soft)]",
);

type FieldProps = {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  multiline?: boolean;
  meta?: ReactNode;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
  placeholder?: string;
};

export function Field({
  label,
  value,
  onChange,
  multiline = false,
  meta,
  className,
  inputClassName,
  disabled = false,
  placeholder,
}: FieldProps) {
  const fieldClassName = cn(controlClassName, disabled && "cursor-not-allowed opacity-60", multiline && "min-h-28 leading-6", inputClassName);

  return (
    <label className={cn("flex w-full flex-col gap-2", className)}>
      <FieldLabel label={label} meta={meta} />
      {onChange ? (
        multiline ? (
          <textarea
            className={fieldClassName}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            value={value}
          />
        ) : (
          <input
            className={fieldClassName}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            value={value}
          />
        )
      ) : (
        <span className={fieldClassName}>{value}</span>
      )}
    </label>
  );
}

type SelectFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  meta?: ReactNode;
  className?: string;
  disabled?: boolean;
};

export function SelectField({ label, value, onChange, options, meta, className, disabled = false }: SelectFieldProps) {
  return (
    <label className={cn("flex w-full flex-col gap-2", className)}>
      <FieldLabel label={label} meta={meta} />
      <select
        className={cn(controlClassName, "h-[46px] py-0", disabled && "cursor-not-allowed opacity-60")}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function FieldLabel({ label, meta }: { label: string; meta?: ReactNode }) {
  return (
    <span className="flex items-center justify-between text-xs font-semibold text-[var(--muted)]">
      <span>{label}</span>
      {meta}
    </span>
  );
}
