import { cn } from "@/lib/utils";

interface TabBadgeProps {
  count: number;
  className?: string;
  maxCount?: number;
}

export function TabBadge({ count, className, maxCount = 99 }: TabBadgeProps) {
  if (count === 0) return null;

  const displayCount = count > maxCount ? `${maxCount}+` : count.toString();

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center",
        "h-5 min-w-[1.25rem] px-1.5",
        "text-xs font-medium text-white",
        "rounded-full bg-destructive",
        "ml-2 border-2 border-background",
        "duration-200 animate-in fade-in-0 zoom-in-95",
        className
      )}
      data-testid={`badge-count-${count}`}
    >
      {displayCount}
    </span>
  );
}
