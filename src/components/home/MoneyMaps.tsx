"use client";

import Link from "next/link";
import { useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Eyebrow, SectionTitle, longMoney } from "@/components/look";
import { PillToggle } from "@/components/look/PillToggle";
import { Src } from "@/components/look/SourceOverlay";
import { PpbPanel } from "@/components/zoom-treemap/PpbPanel";
import { useAtPath } from "@/components/zoom-treemap/ProgrammeBudgetZoom";
import { pathOf, type ZNode, type ZTrail } from "@/components/zoom-treemap/types";
import { ZoomTreemap } from "@/components/zoom-treemap/ZoomTreemap";
import panel from "@/components/zoom-treemap/panel.module.css";
import { formatBudget } from "@/lib/entities";
import type { MoneyMapSystem } from "@/lib/money-map";
import type { PpbZoomData } from "@/lib/ppb-zoom";

/** The UN Secretariat map of the home: priority areas → offices →
 * subprogrammes (`?at=`), sized by programme budget expenditure. */
export function SecretariatMap({ ppb }: { ppb: PpbZoomData }) {
  const [path, setPath] = useAtPath("at");
  return (
    <ZoomTreemap
      className="mt-6"
      root={ppb.byArea}
      path={path}
      onPathChange={setPath}
      label={`UN Secretariat programme budget expenditure ${ppb.year} by priority area`}
      rootLabel="All priority areas"
      format={formatBudget}
      height="clamp(22rem, 58vh, 36rem)"
      source={{
        from: `public/data/${ppb.file}: nodes[].amount`,
        note: "Areas: sums of their offices; office areas from src/data/sister-programmes-2027.json (UN Results).",
      }}
      cellNote={(node) => {
        if (!node.children?.length) return null;
        if ((node.data as { kind?: string })?.kind !== "area")
          return `${node.children.length} ${node.children.length === 1 ? "line" : "lines"}`;
        const offices = node.children.filter(
          (child) => (child.data as { special?: string })?.special !== "offset",
        ).length;
        const offset = node.children.length - offices;
        return `${offices} ${offices === 1 ? "office" : "offices"}${offset ? " + staff assessment" : ""}`;
      }}
      renderPanel={(trail) => (
        <PpbPanel
          trail={trail}
          year={ppb.year}
          file={`public/data/${ppb.file}`}
          document={ppb.document}
          rootTitle="All priority areas"
          onOpen={(child) => setPath([...pathOf(trail), child.key])}
          mapHref={(data) =>
            data.ppbPath
              ? `/secretariat/programme-budget/?view=zoom&at=${data.ppbPath
                  .split("/")
                  .map(encodeURIComponent)
                  .join("/")}`
              : null
          }
        />
      )}
    />
  );
}

type Lens = "chart" | "goals" | "functions";
const LENSES: { value: Lens; label: string; title: string }[] = [
  { value: "chart", label: "Chart", title: "by type, as in the system chart" },
  { value: "goals", label: "Goals", title: "by Sustainable Development Goal" },
  { value: "functions", label: "Functions", title: "by function" },
];

/** The UN System map of the home: one CEB expenditure in three lenses,
 * all three the same treemap in the same frame with the same heading
 * total. Chart: nested by the types of the system chart; Goals; Functions.
 * What a lens cannot draw is named in one line under it. `?sys=` holds the
 * lens, `?sysat=` the place in the map. */
export function SystemMap({ system }: { system: MoneyMapSystem }) {
  const params = useSearchParams();
  const raw = params.get("sys");
  const lens: Lens = raw === "goals" || raw === "functions" ? raw : "chart";
  const [path, setPath] = useAtPath("sysat");
  const setLens = useCallback((next: Lens) => {
    const url = new URL(window.location.href);
    if (next === "chart") url.searchParams.delete("sys");
    else url.searchParams.set("sys", next);
    url.searchParams.delete("sysat");
    window.history.replaceState(null, "", url);
  }, []);
  const tree =
    lens === "chart"
      ? system.typeTree
      : lens === "goals"
        ? system.goalTree
        : system.functionTree;
  const title = LENSES.find((item) => item.value === lens)!.title;
  const dataFile =
    lens === "goals"
      ? `public/data/sdg-expenses-${system.goalsYear}.json`
      : lens === "functions"
        ? "public/data/function-expenses.json"
        : `public/data/entity-spending-${system.year}.json`;
  const drawnDiff = tree.value - system.total;
  const unsizedTypes = system.types.filter((type) => type.amount === null);
  const unsizedCount = system.types.reduce((sum, type) => sum + type.unsized.length, 0);
  const negatives = system.notDrawn.negative.length;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <Eyebrow>
            <Src kind="agent" from="Copy of the Map of the money home">
              UN System · CEB financial statistics
            </Src>
          </Eyebrow>
          <SectionTitle
            id="map-system"
            className="mt-2"
            light={
              <Src kind="agent" from="Copy of the Map of the money home">
                {" "}
                in {system.year}, {title}
              </Src>
            }
          >
            <Src
              kind="data"
              from={`public/data/entity-spending-${system.year}.json: sum of amount (the same heading in all three lenses)`}
            >
              {longMoney(formatBudget(system.total))}
            </Src>
          </SectionTitle>
        </div>
        <PillToggle
          label="Show the UN System"
          options={LENSES.map((item) => ({ value: item.value, label: item.label }))}
          value={lens}
          onChange={setLens}
        />
      </div>
      <p className="mt-3 max-w-3xl text-[0.9375rem] leading-relaxed text-muted-foreground">
        <Src kind="agent" from="Copy of the Map of the money home">
          {lens === "chart"
            ? `The expenditure that the organizations report to the UN System Chief Executives Board for Coordination (CEB) for ${system.year}, in the types of the UN System chart (systemchart.un.org). Each box is as large as its expenditure.`
            : lens === "goals"
              ? `The same CEB expenditure, as the organizations link it to the 17 Sustainable Development Goals in ${system.goalsYear}.`
              : `The same CEB expenditure in ${system.year}, by the four functions of the CEB classification.`}
        </Src>
      </p>

      <ZoomTreemap
        key={lens}
        className="mt-6"
        root={tree}
        path={path}
        onPathChange={setPath}
        label={`UN System expenditure ${title}`}
        rootLabel={lens === "chart" ? "All types" : lens === "goals" ? "All Goals" : "All functions"}
        format={formatBudget}
        height="clamp(20rem, 52vh, 32rem)"
        source={{ from: `${dataFile}: amounts by organization` }}
        cellNote={(node) =>
          node.children?.length
            ? `${node.children.length} ${node.children.length === 1 ? "organization" : "organizations"}`
            : null
        }
        renderPanel={(trail) => (
          <SystemPanel
            trail={trail}
            system={system}
            lens={lens}
            dataFile={dataFile}
            onOpen={(child) => setPath([...pathOf(trail), child.key])}
          />
        )}
      />

      {lens === "chart" && path.length === 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <ul className="flex flex-wrap gap-2" aria-label="Not sized: outside the scale of the map">
            {unsizedTypes.map((type) => {
              const label = system.miniMap.groups.find((group) => group.id === type.id)?.label ?? type.id;
              return (
                <li key={type.id}>
                  <button
                    type="button"
                    className={hatchStrip}
                    onClick={() =>
                      document.getElementById("map-not-sized")?.setAttribute("open", "")
                    }
                  >
                    <Src kind="data" from="src/lib/money-map.ts: chart types without a CEB line">
                      <b>{label}</b> · {type.unsized.length} on the chart · not sized
                    </Src>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">
            <Src kind="agent" from="Copy of the Map of the money home">
              Hatched: outside the scale, no CEB expenditure line of its own.
            </Src>
          </p>
        </div>
      )}

      <ul className="mt-4 grid max-w-4xl gap-1 text-xs leading-relaxed text-muted-foreground">
        {lens === "chart" && (
          <li>
            <Src kind="data" from="src/lib/money-map.ts: lineCounts">
              {system.organizations} organizations report to CEB:{" "}
              {system.lineCounts.sizedOnChart} of the {system.chartEntities}{" "}
              entities of the chart have a line of their own,{" "}
              {system.lineCounts.aggregate} lines (“UN Secretariat”,
              “Peacekeeping Operations”) hold many entities of the chart, and{" "}
              {system.lineCounts.offChart.length} organizations are not on the
              chart ({system.lineCounts.offChart.join(", ")}). {unsizedCount}{" "}
              entities of the chart are not sized.
            </Src>
          </li>
        )}
        {lens === "goals" && (
          <li>
            <Src
              kind="data"
              from={`public/data/sdg-expenses-${system.goalsYear}.json: sdg_not_specified.total, negative entities`}
            >
              The map draws {formatBudget(tree.value)},{" "}
              {formatBudget(Math.abs(drawnDiff))}{" "}
              {drawnDiff >= 0 ? "more" : "less"} than the total: “Goal not
              specified” is a net amount of{" "}
              {formatBudget(system.notDrawn.goalNotSpecified)}, in the total but
              not drawn.{" "}
              {negatives === 0
                ? ""
                : negatives === 1
                  ? "One negative amount of one organization under a Goal is not drawn either. "
                  : `${negatives} negative amounts of single organizations under a Goal are not drawn either. `}
              A map cannot draw amounts below zero.
            </Src>
          </li>
        )}
        {lens === "functions" && (
          <li>
            <Src kind="data" from="public/data/function-expenses.json: functions.peace; entity-spending: Peacekeeping Operations">
              {Math.abs(drawnDiff) < 5e5
                ? "The map draws the same total. "
                : `The map draws ${formatBudget(tree.value)}, a difference of ${formatBudget(Math.abs(drawnDiff))} to the total. `}
              Peace operations is {formatBudget(system.peace.functions)} here
              and {formatBudget(system.peace.chart)} in the Chart lens: the
              function also holds the special political missions (inside the
              line “UN Secretariat”) and the peace work of other organizations;
              the chart type holds only the line “Peacekeeping Operations”.
            </Src>
          </li>
        )}
      </ul>
      {lens === "chart" && <NotSized system={system} />}
    </>
  );
}

const hatchStrip =
  "rounded-lg px-3 py-2 text-left text-xs text-[#3b3936] shadow-[inset_0_0_0_1px_#d9d4cc] [background:repeating-linear-gradient(135deg,#f7f5f1_0_6px,#e8e4dc_6px_9px)] hover:shadow-[inset_0_0_0_1px_#8a857d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]";

/** The chart entities without an own CEB amount, type by type. */
function NotSized({ system }: { system: MoneyMapSystem }) {
  const types = system.types.filter((type) => type.unsized.length);
  const count = types.reduce((sum, type) => sum + type.unsized.length, 0);
  return (
    <details id="map-not-sized" className="mt-5 text-sm">
      <summary className="cursor-pointer font-semibold">
        <Src kind="data" from="src/lib/money-map.ts: chart rows without a CEB line">
          {count} of {system.chartEntities} chart entities are not sized
        </Src>
      </summary>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {types.map((type) => {
          const label = system.miniMap.groups.find((group) => group.id === type.id)?.label;
          return (
            <div key={type.id}>
              <dt className="font-semibold">
                {label} · {type.unsized.length}
              </dt>
              <dd className="text-muted-foreground">
                <Src kind="agent" from="src/lib/money-map.ts: unsizedNote">
                  {type.unsizedNote}
                </Src>{" "}
                <Src kind="data" from="public/data/entities.json: entity (on_display)">
                  {type.unsized.map((item) => item.code).join(", ")}
                </Src>
              </dd>
            </div>
          );
        })}
      </dl>
    </details>
  );
}

function SystemPanel({
  trail,
  system,
  lens,
  dataFile,
  onOpen,
}: {
  trail: ZTrail;
  system: MoneyMapSystem;
  lens: Lens;
  dataFile: string;
  onOpen: (node: ZNode) => void;
}) {
  const node = trail[trail.length - 1];
  const root = trail[0];
  const children = [...(node.children ?? [])].sort((a, b) => b.value - a.value);
  const type =
    lens === "chart" && trail.length === 2
      ? system.types.find((item) => item.id === node.key)
      : undefined;
  const share = root.value > 0 ? Math.round((node.value / root.value) * 1000) / 10 : 0;
  const year = lens === "goals" ? system.goalsYear : system.year;
  return (
    <div className={panel.panel} style={{ ["--panel-color" as string]: node.color ?? "#19486a" }}>
      <p className={panel.eyebrow}>
        <span aria-hidden className={panel.dot} />
        <Src kind="agent" from="Copy of this panel">
          {trail.length === 1 ? `UN System · ${year}` : node.level}
        </Src>
      </p>
      <h3 className={panel.title}>
        <Src kind="data" from={`${dataFile} / public/data/entities.json: entity_long`}>
          {node.label}
        </Src>
      </h3>
      <p className={panel.figure}>
        <Src kind="data" from={`${dataFile}: amount`}>
          {formatBudget(node.value)}
        </Src>
      </p>
      <p className={panel.figureNote}>
        <Src kind="agent" from="Copy of this panel">
          expenditure in {year} reported to CEB
          {trail.length > 1 ? ` · ${share}% of the map` : ""}
        </Src>
      </p>
      {node.description && (
        <p className="mt-3 text-sm text-muted-foreground">
          <Src kind="repo" from="src/lib/functions.ts: UN_FUNCTIONS[].description">
            {node.description}
          </Src>
        </p>
      )}
      {node.note && (
        <p className="mt-3 text-sm text-muted-foreground">
          <Src kind="agent" from="src/lib/money-map.ts">
            {node.note}
          </Src>
        </p>
      )}
      {lens === "chart" && (node.key === "UN Secretariat" || node.key === "secretariat") && (
        <p className="mt-3">
          <a href="#map-secretariat" className={panel.inlineLink}>
            <Src kind="agent" from="Copy of this panel">
              The UN Secretariat in the programme budget map
            </Src>
            <ArrowRight aria-hidden className="size-3.5" />
          </a>
        </p>
      )}
      {node.href && (
        <p className="mt-3">
          <Link href={node.href} className={panel.inlineLink}>
            <Src kind="agent" from="Copy of this panel">
              {node.level === "Organization" || node.level?.startsWith("CEB")
                ? "Open the organization"
                : node.level === "Goal"
                  ? "Open the Goal"
                  : "Open the function"}
            </Src>
            <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        </p>
      )}
      {children.length > 0 && (
        <section className={panel.block} aria-label="Inside">
          <h4 className={panel.blockTitle}>Inside · {children.length}</h4>
          <ul className={panel.list}>
            {children.slice(0, 8).map((child) => (
              <li key={child.key}>
                <button
                  type="button"
                  className={panel.listButton}
                  onClick={() => onOpen(child)}
                >
                  <span aria-hidden className={panel.swatch} style={{ background: child.color }} />
                  <span className={panel.listLabel}>
                    <Src kind="data" from="public/data/entities.json: entity_long">
                      {child.label}
                    </Src>
                  </span>
                  <Src kind="data" from={`${dataFile}: amount`} className={panel.listValue}>
                    {formatBudget(child.value)}
                  </Src>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {type && type.unsized.length > 0 && (
        <section className={panel.block} aria-label="Not sized">
          <h4 className={panel.blockTitle}>Not sized · {type.unsized.length}</h4>
          <p className="text-sm text-muted-foreground">
            <Src kind="agent" from="src/lib/money-map.ts: unsizedNote">
              {type.unsizedNote}
            </Src>
          </p>
          <p className={panel.small}>
            <Src kind="data" from="public/data/entities.json: entity (on_display)">
              {type.unsized.slice(0, 24).map((item) => item.code).join(", ")}
              {type.unsized.length > 24 ? ` and ${type.unsized.length - 24} more` : ""}
            </Src>
          </p>
        </section>
      )}
    </div>
  );
}
