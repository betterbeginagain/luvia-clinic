type BadgeVariant =
  | "sage"
  | "slate"
  | "amber"
  | "terracotta"
  | "neutral";

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  sage: "border-sage-200 bg-sage-50 text-sage-700",
  slate: "border-slatec-200 bg-slatec-50 text-slatec-600",
  amber: "border-amberc-200 bg-amberc-50 text-amberc-600",
  terracotta: "border-terracotta-200 bg-terracotta-50 text-terracotta-600",
  neutral: "border-border bg-surface-muted text-ink-secondary",
};

export function Badge({
  children,
  variant = "neutral",
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
