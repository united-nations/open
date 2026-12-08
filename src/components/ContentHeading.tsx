import type { HTMLAttributes, ReactNode } from "react";
import { Link as LinkIcon } from "lucide-react";
import { typography } from "@un-eosg/ui/typography";
import { cn } from "@/lib/utils";

/** Peer chart titles share a visual tier; their level follows their nesting. */
export function ChartHeading({
  as: Heading = "h2",
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement> & { as?: "h2" | "h3" }) {
  return (
    <Heading
      {...props}
      data-content-heading="chart"
      className={cn(
        typography.sectionTitle,
        "text-lg font-medium tracking-normal text-gray-900",
        className,
      )}
    />
  );
}

/** A quiet label that groups items in a list, such as related-page cards. */
export function GroupHeading({
  as: Heading = "h3",
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement> & { as?: "h3" | "h4" }) {
  return (
    <Heading
      {...props}
      className={cn("text-sm font-medium text-gray-600", className)}
    />
  );
}

export function SubsectionHeading({
  as: Heading = "h3",
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement> & { as?: "h3" | "h4" }) {
  return (
    <Heading
      {...props}
      className={cn(typography.subTitle, "text-gray-900", className)}
    />
  );
}

/**
 * Major page sections (Financial flows, Questions about this page, Related
 * pages) share one tier: one step above chart titles, well below the page
 * title. An optional link points to their existing anchor.
 */
export function SectionHeading({
  anchor,
  children,
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement> & {
  anchor?: string;
  children: ReactNode;
}) {
  return (
    <h2
      {...props}
      data-content-heading="section"
      className={cn(
        typography.sectionTitle,
        "text-gray-900",
        anchor && "group",
        className,
      )}
    >
      {anchor ? (
        <a
          href={`#${anchor}`}
          className="underline-offset-4 hover:underline focus-visible:underline"
        >
          {children}
          <LinkIcon
            aria-hidden="true"
            className="ml-2 inline size-4 align-baseline text-gray-400 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          />
        </a>
      ) : (
        children
      )}
    </h2>
  );
}
