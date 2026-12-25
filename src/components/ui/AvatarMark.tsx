interface AvatarMarkProps {
  initials: string;
  tone: "sage" | "slate";
  size?: "sm" | "md" | "lg";
}

const SIZE_CLASSES = {
  sm: "h-9 w-9 text-xs",
  md: "h-12 w-12 text-sm",
  lg: "h-16 w-16 text-lg",
};

const TONE_CLASSES = {
  sage: "border-sage-200 bg-sage-100/80 text-sage-700",
  slate: "border-slatec-200 bg-slatec-100/80 text-slatec-600",
};

export function AvatarMark({
  initials,
  tone,
  size = "md",
}: AvatarMarkProps) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-2xl border font-serif font-semibold ${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]}`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}
