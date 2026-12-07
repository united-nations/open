import { ArrowUpRight } from "lucide-react";
import { ExternalLink } from "@un-eosg/ui/components/external-link";

/** Host name of a link without "www.", so readers know where it goes. */
function linkHost(href: string) {
  return new URL(href).hostname.replace(/^www\./, "");
}

/**
 * A compact card for an external resource, as on results.un.org: title
 * with an outward arrow, one or two lines of description and the site it
 * opens (in a new tab, announced to screen readers).
 */
export function ResourceLink({
  title,
  description,
  href,
}: {
  title: string;
  description: string;
  href: string;
}) {
  return (
    <ExternalLink
      href={href}
      className="group flex h-full flex-col rounded-xl border border-gray-200 bg-white px-4 py-3.5 transition-[border-color,box-shadow] hover:border-gray-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[0.9375rem] leading-5 font-semibold text-gray-900 group-hover:text-un-blue-dark">
          {title}
        </h3>
        <ArrowUpRight
          aria-hidden
          className="mt-0.5 size-4 shrink-0 text-gray-400 group-hover:text-un-blue-dark"
        />
      </div>
      <span className="mt-1 line-clamp-2 text-[0.8125rem] leading-[1.125rem] text-gray-600">
        {description}
      </span>
      <span className="mt-auto pt-2 text-[0.8125rem] font-medium text-gray-500">
        {linkHost(href)}
      </span>
    </ExternalLink>
  );
}
