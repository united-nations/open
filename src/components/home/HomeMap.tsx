import { Suspense } from "react";
import {
  DisplayTitle,
  Eyebrow,
  LookScope,
  SectionTitle,
  longMoney,
} from "@/components/look";
import { Src } from "@/components/look/SourceOverlay";
import styles from "@/components/look/home.module.css";
import { formatBudget } from "@/lib/entities";
import type { MoneyMapSystem } from "@/lib/money-map";
import type { PpbZoomData } from "@/lib/ppb-zoom";
import { AcrossSites } from "./AcrossSites";
import { MemberStatePicker } from "./MemberStatePicker";
import { SecretariatMap, SystemMap } from "./MoneyMaps";

const GAP = "mt-14 sm:mt-20";

/** "Map of the money" home: the two sides of the UN as two maps, each box
 * as large as its money. UN Secretariat: the programme budget by priority
 * area (zoom to offices and subprogrammes). UN System: the system chart as
 * a mini-map sized by CEB expenditure, or the same expenditure by Goal or
 * by function. Then one Member State, then the sister sites. The two maps
 * are two datasets and are never added. */
export function HomeMap({
  ppb,
  system,
  memberStates,
}: {
  ppb: PpbZoomData;
  system: MoneyMapSystem;
  memberStates: string[];
}) {
  return (
    <LookScope className="mx-auto max-w-7xl px-6 pt-10 pb-16 md:px-12 md:pt-12 lg:px-16">
      <header className="grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-x-12">
        <div className="lg:col-span-8">
          <Eyebrow>
            <Src kind="agent" from="Copy of the Map of the money home">
              Open UN · United Nations
            </Src>
          </Eyebrow>
          <DisplayTitle
            as="h1"
            size="hero"
            className="mt-3"
            lead={
              <Src kind="agent" from="Copy of the Map of the money home">
                A map of the UN’s money.
              </Src>
            }
          >
            <Src kind="agent" from="Copy of the Map of the money home">
              {" "}
              Each box is as large as what it uses.
            </Src>
          </DisplayTitle>
        </div>
        <p className="text-[0.9375rem] leading-relaxed text-muted-foreground lg:col-span-4">
          <Src kind="agent" from="Copy of the Map of the money home">
            Select a box to zoom in: from the whole UN Secretariat to one
            subprogramme, from the whole UN System to one organization. The two
            maps come from two different reports and are not added.
          </Src>
        </p>
      </header>

      <section aria-labelledby="map-secretariat" className="mt-10 sm:mt-12">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <div>
            <Eyebrow>
              <Src kind="agent" from="Copy of the Map of the money home">
                UN Secretariat · programme budget
              </Src>
            </Eyebrow>
            <SectionTitle
              id="map-secretariat"
              className="mt-2"
              light={
                <Src kind="agent" from="Copy of the Map of the money home">
                  {" "}
                  in {ppb.year}, by priority area
                </Src>
              }
            >
              <Src
                kind="data"
                from={`public/data/${ppb.file}: sum of the offices (nodes[].amount)`}
              >
                {longMoney(formatBudget(ppb.byArea.value))}
              </Src>
            </SectionTitle>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
            <Src
              kind="agent"
              from="Copy of the Map of the money home"
              note={`public/data/${ppb.file}: meta.label, meta.documentSymbol`}
            >
              Expenditure {ppb.year}, all funding sources (regular budget,
              other assessed, voluntary), as reported in the proposed programme
              budget for {ppb.edition} ({ppb.document.symbol}). Offices are
              placed in the main priority area that UN Results gives them.
            </Src>
          </p>
        </div>
        <Suspense>
          <SecretariatMap ppb={ppb} />
        </Suspense>
        <p className="mt-4 max-w-4xl text-xs leading-relaxed text-muted-foreground">
          <Src
            kind="data"
            from={`public/data/${ppb.file}: sections ${ppb.separate.map((item) => item.section).join(", ")}; entity-spending-${system.year}.json: UN Secretariat`}
            note="Rule: src/lib/ppb-zoom.ts SPECIAL_SECTIONS"
          >
            Hatched boxes are in the budget total but are not like the rest.{" "}
            {ppb.separate
              .map((item) => `${item.code || item.label} (${formatBudget(item.amount)}, section ${item.section})`)
              .join(" and ")}{" "}
            are separately administered: the Secretary-General presents their
            budgets, but CEB reports them as organizations of their own. So
            the CEB line “UN Secretariat” in the UN System map below is
            {system.secretariatLine !== null ? ` ${formatBudget(system.secretariatLine)}` : " smaller"}.
            Staff assessment is offset by income; it is not a programme. The
            two maps are two reports: do not add them or compare them one to
            one.
          </Src>
        </p>
      </section>

      <section
        aria-labelledby="map-system"
        className={`${styles.band} ${GAP} px-4 py-6 sm:px-8 sm:py-8`}
      >
        <Suspense>
          <SystemMap system={system} />
        </Suspense>
      </section>

      <section
        aria-labelledby="map-member-state"
        className={`${GAP} grid gap-6 lg:grid-cols-12 lg:items-center lg:gap-x-12`}
      >
        <div className="lg:col-span-6">
          <Eyebrow>
            <Src kind="agent" from="Copy of the Map of the money home">
              Member States
            </Src>
          </Eyebrow>
          <SectionTitle
            id="map-member-state"
            className="mt-2"
            light={
              <Src kind="agent" from="Copy of the Map of the money home">
                {" "}
                across the UN Secretariat and the UN System
              </Src>
            }
          >
            <Src kind="agent" from="Copy of the Map of the money home">
              One Member State
            </Src>
          </SectionTitle>
          <p className="mt-4 max-w-xl text-[0.9375rem] leading-relaxed text-muted-foreground">
            <Src kind="agent" from="Copy of the Map of the money home">
              What it is assessed and whether it paid on time, what it gives to
              each organization and to trust funds, and the expenditure of the
              UN System in the country. Each figure keeps its own report and
              year.
            </Src>
          </p>
        </div>
        <div className="lg:col-span-6">
          <MemberStatePicker names={memberStates} />
        </div>
      </section>

      <AcrossSites />
    </LookScope>
  );
}
