import type { ComponentProps } from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Focusable tooltip trigger for a label or figure that explains itself.
 * A quiet info icon marks it, instead of a dotted underline.
 */
export function InfoHint({
  children,
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      tabIndex={0}
      {...props}
      className={cn("cursor-help whitespace-nowrap", className)}
    >
      {children}
      <Info
        aria-hidden="true"
        className="ms-1 inline size-3.5 align-[-0.15em] text-gray-400"
      />
    </span>
  );
}
