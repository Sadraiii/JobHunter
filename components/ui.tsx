import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type BtnVariant = "primary" | "secondary" | "ghost" | "danger";
const btnBase =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none select-none";
const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-accent text-white hover:bg-accent-2",
  secondary: "border border-line-2 bg-card text-ink hover:bg-paper-2",
  ghost: "text-ink-2 hover:text-ink hover:bg-paper-2",
  danger: "border border-rust/30 text-rust hover:bg-rust-soft",
};
const btnSizes = { sm: "h-7 px-2.5 text-[13px]", md: "h-9 px-3.5 text-[13.5px]" };

export function btn(variant: BtnVariant = "secondary", size: "sm" | "md" = "md", extra?: string) {
  return clsx(btnBase, btnVariants[variant], btnSizes[size], extra);
}

export function Button({ variant = "secondary", size = "md", className, ...props }: ComponentProps<"button"> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return <button className={btn(variant, size, className)} {...props} />;
}

export function ButtonLink({ variant = "secondary", size = "md", className, ...props }: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return <Link className={btn(variant, size, className)} {...props} />;
}

const field = "w-full rounded-[var(--radius-md)] border border-line-2 bg-card px-3 text-[14px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={clsx(field, "h-9", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={clsx(field, "py-2 leading-relaxed", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={clsx(field, "h-9 pr-8", className)} {...props} />;
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={clsx("block", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12.5px] text-ink-3">{hint}</span>}
    </label>
  );
}

export function Checkbox({ label, className, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={clsx("inline-flex cursor-pointer items-center gap-2 text-[13.5px] text-ink", className)}>
      <input type="checkbox" className="size-4 rounded-sm border-line-2 accent-[var(--color-accent)]" {...props} />
      {label}
    </label>
  );
}

type Tone = "neutral" | "accent" | "amber" | "rust" | "slate";
const tones: Record<Tone, string> = {
  neutral: "bg-paper-2 text-ink-2",
  accent: "bg-accent-soft text-accent",
  amber: "bg-amber-soft text-amber",
  rust: "bg-rust-soft text-rust",
  slate: "bg-slate-soft text-slate",
};

export function Tag({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={clsx("inline-flex items-center rounded-[3px] px-1.5 py-px text-[12px] font-medium", tones[tone], className)}>{children}</span>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="h-page">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx("mb-10", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="h-section">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-md)] border border-dashed border-line-2 px-6 py-10 text-center">
      <p className="font-serif text-[19px] text-ink">{title}</p>
      {children && <div className="mx-auto mt-1.5 max-w-md text-ink-2">{children}</div>}
      {action && <div className="mt-5 flex justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "amber", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <div className={clsx("rounded-[var(--radius-md)] px-4 py-3 text-[13.5px]", tones[tone], className)}>{children}</div>;
}

export function scoreTone(score: number | null | undefined): Tone {
  if (score == null) return "neutral";
  if (score >= 75) return "accent";
  if (score >= 55) return "slate";
  if (score >= 35) return "amber";
  return "rust";
}

export function Score({ value, size = "md" }: { value: number | null | undefined; size?: "md" | "lg" }) {
  if (value == null) return <span className="text-[12.5px] text-ink-3">Not analysed</span>;
  const tone = scoreTone(value);
  const color = { accent: "bg-accent", slate: "bg-slate", amber: "bg-amber", rust: "bg-rust", neutral: "bg-ink-3" }[tone];
  return (
    <span className={clsx("inline-flex items-center gap-2", size === "lg" && "gap-3")}>
      <span className={clsx("num font-semibold", size === "lg" ? "font-serif text-[34px] font-normal leading-none" : "text-[14px]")}>
        {value}
        <span className={clsx("text-ink-3", size === "lg" ? "text-[20px]" : "text-[12px] font-normal")}>%</span>
      </span>
      <span className={clsx("relative h-1 overflow-hidden rounded-full bg-line", size === "lg" ? "w-24" : "w-12")}>
        <span className={clsx("absolute inset-y-0 left-0", color)} style={{ width: `${value}%` }} />
      </span>
    </span>
  );
}
