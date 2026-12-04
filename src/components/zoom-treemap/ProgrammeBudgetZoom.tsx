"use client";

import { useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import {
  DisplayTitle,
  Eyebrow,
  LookScope,
  longMoney,
  otherAreaColor,
  otherAreaName,
  priorityAreas,
} from "@/components/look";
import { Src } from "@/components/look/SourceOverlay";
import { formatBudget } from "@/lib/entities";
import type { PpbZoomData } from "@/lib/ppb-zoom";
import { PpbPanel } from "./PpbPanel";
import { pathOf, resolvePath } from "./types";
import { ZoomTreemap } from "./ZoomTreemap";

/** The path in the URL: `?at=VI/24/OHCHR/3` (part, section, office,
 * subprogramme). */
export function useAtPath(param = "at") {
  const params = useSearchParams();
  const path = useMemo(
    () => (params.get(param) ?? "").split("/").filter(Boolean),
    [params, param],
  );
  const setPath = useCallback(
    (next: string[]) => {
      const url = new URL(window.location.href);
      if (next.length) url.searchParams.set(param, next.join("/"));
      else url.searchParams.delete(param);
      // Next.js keeps useSearchParams in step with pushState; Back zooms out.
      window.history.pushState(null, "", url);
    },
    [param],
  );
  return [path, setPath] as const;
}

/** Version "Zoomable map" of /secretariat/programme-budget: the programme
 * budget as one treemap you can zoom into, part → section → office →
 * subprogramme, with a panel for each level. */
export function ProgrammeBudgetZoom({ data }: { data: PpbZoomData }) {
  const [rawPath, setPath] = useAtPath();
  // Keep only the valid part of the path (an old link still opens).
  const trail = resolvePath(data.structure, rawPath);
  const path = pathOf(trail);
  const usedAreas = new Set<string>();
  const walk = (node: typeof data.structure) => {
    const area = (node.data as { area?: string } | undefined)?.area;
    if (area) usedAreas.add(area);
    node.children?.forEach(walk);
  };
  walk(data.structure);

  return (
    <LookScope className="mx-auto max-w-7xl px-6 pt-10 pb-16 md:px-12 md:pt-14 lg:px-16">
      <Eyebrow>
        <Src kind="agent" from="Copy of the Zoomable map version">
          UN Secretariat · Programme budget
        </Src>
      </Eyebrow>
      <DisplayTitle
        as="h1"
        lead={
          <Src kind="agent" from="Copy of the Zoomable map version">
            The programme budget,
          </Src>
        }
        className="mt-3 max-w-4xl"
      >
        <Src kind="agent" from="Copy of the Zoomable map version">
          {" "}
          from parts to subprogrammes
        </Src>
      </DisplayTitle>
      <p className="mt-5 max-w-3xl text-[0.9375rem] leading-relaxed text-muted-foreground">
        <Src
          kind="agent"
          from="Copy of the Zoomable map version"
          note={`Figures: public/data/${data.file} (meta.total, meta.documentSymbol)`}
        >
          {longMoney(formatBudget(data.structure.value))} of expenditure in{" "}
          {data.year}, from the regular budget, other assessed contributions and
          voluntary (extrabudgetary) contributions, as the proposed programme
          budget for {data.edition} reports it ({data.document.symbol}). Each
          box is as large as its expenditure. Select a box to see what is
          inside: the sections of a part, the offices of a section, the
          subprogrammes of an office.
        </Src>
      </p>
      <ul
        className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground"
        aria-label="Colour: the main priority area of the money in a box"
      >
        <li className="font-semibold text-foreground">
          <Src kind="agent" from="Copy of the Zoomable map version">
            Colour = main priority area of the money in the box
          </Src>
        </li>
        {[...priorityAreas.map((area) => ({ name: area.name, short: area.shortName, color: area.color })), { name: otherAreaName, short: otherAreaName, color: otherAreaColor }]
          .filter((area) => usedAreas.has(area.name))
          .map((area) => (
            <li key={area.name} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block size-2.5 rounded-[3px]"
                style={{ background: area.color }}
              />
              <Src
                kind="repo"
                from="src/components/look/priority-areas.json (Results areas)"
              >
                {area.short}
              </Src>
            </li>
          ))}
        <li className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="inline-block size-2.5 rounded-[3px] [background:repeating-linear-gradient(135deg,#8a857d_0_2px,#e8e4dc_2px_4px)]"
          />
          <Src kind="agent" from="src/lib/ppb-zoom.ts: SPECIAL_SECTIONS">
            Hatched = separately administered (UNHCR, UNRWA) or offset by
            income (staff assessment)
          </Src>
        </li>
      </ul>
      <ZoomTreemap
        className="mt-6"
        root={data.structure}
        path={path}
        onPathChange={setPath}
        label={`Programme budget expenditure ${data.year}`}
        rootLabel={`All parts of the budget · ${data.year}`}
        format={formatBudget}
        height="clamp(24rem, 66vh, 42rem)"
        source={{
          from: `public/data/${data.file}: nodes[].amount`,
          note: "Offices and lines from src/lib/ppb-areas-model.ts (twins merged, a remainder line for other costs); parts and sections are sums of their offices.",
        }}
        cellNote={(node) =>
          node.children?.length
            ? `${node.children.length} inside`
            : null
        }
        renderPanel={(panelTrail) => (
          <PpbPanel
            trail={panelTrail}
            year={data.year}
            file={`public/data/${data.file}`}
            document={data.document}
            onOpen={(child) => setPath([...pathOf(panelTrail), child.key])}
          />
        )}
      />
      <p className="mt-6 max-w-3xl text-xs leading-relaxed text-muted-foreground">
        <Src kind="agent" from="Copy of the Zoomable map version">
          Keyboard: Tab to the map, arrow keys to move, Enter to open a box,
          Escape to go up. The address of the page keeps the place in the map,
          so you can share it.
          {data.gap
            ? ` The offices add up to ${formatBudget(data.structure.value)}; the total printed in ${data.document.symbol} is ${formatBudget(data.printedTotal)}. The difference of ${formatBudget(Math.abs(data.gap.amount))} is in the source itself, in ${data.gap.sections.length === 1 ? "section" : "sections"} ${data.gap.sections.slice(0, 4).join(", ")}${data.gap.sections.length > 4 ? " and others" : ""}.`
            : ""}{" "}
          Priority areas of the offices come from UN Results; the budget itself
          does not split expenditure by priority area.
        </Src>
      </p>
    </LookScope>
  );
}
