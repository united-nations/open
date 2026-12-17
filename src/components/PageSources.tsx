import { SHOW_STAFF, SHOW_UNINFO } from "@/lib/featureFlags";
import { UNINFO_RETRIEVED } from "@/lib/uninfoSource";
import { srcAttrs } from "@/lib/sources/attrs";
import {
  PAGE_SOURCES,
  pageSourceHref,
  type PageSourceKey,
} from "@/lib/pageSourceLinks";

export { pageSourceHref, type PageSourceKey };

export function PageSourceLink({
  source,
  label,
}: {
  source: PageSourceKey;
  label?: string;
}) {
  const { href, label: defaultLabel } = PAGE_SOURCES[source];
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-2"
      {...srcAttrs("repo", href, "Page-level source link (PageSources.tsx)")}
    >
      {label ?? defaultLabel}
    </a>
  );
}

export function SystemPageSources({
  personnel = false,
  uninfo = false,
}: {
  personnel?: boolean;
  uninfo?: boolean;
}) {
  return (
    <>
      Financial data comes from <PageSourceLink source="ceb" />
      {personnel && SHOW_STAFF && (
        <>
          , and staff data comes from <PageSourceLink source="personnel" />
        </>
      )}
      .
      {SHOW_UNINFO && uninfo && (
        <>
          {" "}
          Country programme details come from <PageSourceLink source="uninfo" />{" "}
          (data retrieved{" "}
          <time dateTime={UNINFO_RETRIEVED.date}>{UNINFO_RETRIEVED.label}</time>
          ).
        </>
      )}
    </>
  );
}
