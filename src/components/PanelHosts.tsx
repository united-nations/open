"use client";

import { usePathname } from "next/navigation";
import { useCallback } from "react";
import { ContributorSidebar } from "@/components/ContributorSidebar";
import { EntitySidebar } from "@/components/EntitySidebar";
import { FunctionSidebar } from "@/components/FunctionsChart";
import SDGModal from "@/components/SDGModal";
import { clearSidebarHash, useDeepLink } from "@/hooks/useDeepLink";
import { useFunctionExpenses } from "@/hooks/useFunctionExpenses";
import { useYearResource } from "@/hooks/useYearResource";
import {
  isGovernmentDonor,
  type Contributor,
  type ContributorData,
} from "@/lib/contributors";
import { loadStaticData, loadYearData } from "@/lib/data";
import { splitPanelYear } from "@/lib/panelHistory";
import {
  createUncategorizedEntity,
  normalizeEntityForDisplay,
} from "@/lib/entities";
import { UN_FUNCTIONS } from "@/lib/functions";
import { getSDGColor, getSDGDetail, type SDG } from "@/lib/sdgs";
import { useYearRanges } from "@/lib/useYearRanges";
import type { Entity } from "@/types";

type PanelKind = "entity" | "donor" | "sdg" | "function";

/**
 * The page that opens each panel kind itself. Elsewhere in the UN System
 * section, PanelHosts opens it, so a link from one panel to another keeps
 * the reader on the page they are on.
 */
const OWNERS: Record<string, readonly PanelKind[]> = {
  "/system": ["entity"],
  "/system/organizations": ["entity"],
  "/system/contributors": ["donor"],
  "/system/contributors/assessments": ["entity"],
  "/system/goals": ["sdg"],
  "/system/functions": ["function"],
};

/** `value@year` from a panel hash; the year falls back to `?year`, then the latest. */
function splitYear(link: string, years: readonly number[]) {
  const { value, year: hashYear } = splitPanelYear(link);
  const queryYear = Number(
    new URLSearchParams(window.location.search).get("year"),
  );
  const year = [hashYear, queryYear].find(
    (candidate) => candidate !== undefined && years.includes(candidate),
  );
  return { value, year: year ?? Math.max(...years) };
}

function useHostLink(kind: PanelKind) {
  const [link, setLink] = useDeepLink({ hashPrefix: kind });
  const close = useCallback(() => {
    setLink(null);
    clearSidebarHash();
  }, [setLink]);
  return { link, close };
}

function LoadError({ what }: { what: string }) {
  return (
    <p
      role="alert"
      className="fixed right-4 bottom-4 z-50 rounded border border-gray-200 bg-white p-3 text-sm shadow"
    >
      {what} details could not be loaded.
    </p>
  );
}

function EntityHost() {
  const ranges = useYearRanges();
  const { link, close } = useHostLink("entity");
  const years = [
    ...new Set([...ranges.entitySpending.years, ...ranges.entityRevenue.years]),
  ];
  const { value: name, year } = link
    ? splitYear(link, years)
    : { value: "", year: 0 };
  const load = useCallback(async () => {
    const directory = await loadStaticData<Entity[]>("entities.json");
    return normalizeEntityForDisplay(
      directory.find(({ entity }) => entity === name) ??
        createUncategorizedEntity(name),
    );
  }, [name]);
  const { value: entity, error } = useYearResource<Entity | null>(
    name,
    null,
    !name,
    load,
    null,
  );
  if (error) return <LoadError what="Organization" />;
  if (!name || !entity) return null;
  return (
    <EntitySidebar
      key={`${name}@${year}`}
      entity={entity}
      spending={null}
      revenue={null}
      initialDataComplete={false}
      initialYear={year}
      onClose={close}
    />
  );
}

function DonorHost() {
  const ranges = useYearRanges();
  const { link, close } = useHostLink("donor");
  const { value: name, year } = link
    ? splitYear(link, ranges.donors.years)
    : { value: "", year: 0 };
  const load = useCallback(async (): Promise<Contributor | null> => {
    const data = await loadYearData<Record<string, ContributorData>>(
      "donors",
      year,
    );
    const info = data[name];
    if (!info) return null;
    return {
      ...info,
      name,
      category:
        info.category ||
        (isGovernmentDonor(info.status) ? "Government" : "Non-Government"),
    };
  }, [name, year]);
  const { value: contributor, error } = useYearResource<Contributor | null>(
    `${name}@${year}`,
    null,
    !name,
    load,
    null,
  );
  if (error) return <LoadError what="Contributor" />;
  if (!name || !contributor) return null;
  return (
    <ContributorSidebar
      key={`${name}@${year}`}
      contributor={contributor}
      initialYear={year}
      onClose={close}
    />
  );
}

function GoalHost() {
  const ranges = useYearRanges();
  const { link, close } = useHostLink("sdg");
  const { value, year } = link
    ? splitYear(link, ranges.sdgExpenses.years)
    : { value: "", year: 0 };
  const number = value === "" ? NaN : Number(value);
  const load = useCallback(() => loadStaticData<SDG[]>("sdgs.json"), []);
  const { value: goals, error } = useYearResource<SDG[] | null>(
    "sdgs",
    null,
    Number.isNaN(number),
    load,
    null,
  );
  if (error) return <LoadError what="Goal" />;
  const sdg =
    goals && !Number.isNaN(number) ? getSDGDetail(number, goals) : undefined;
  if (!sdg) return null;
  return (
    <SDGModal
      key={`${sdg.number}@${year}`}
      sdg={sdg}
      color={getSDGColor(sdg.number)}
      initialYear={year}
      onClose={close}
    />
  );
}

function FunctionHost() {
  const { data, error } = useFunctionExpenses();
  const { link, close } = useHostLink("function");
  if (error && link) return <LoadError what="Function" />;
  if (!link || !data) return null;
  const { value, year } = splitYear(link, data.meta.years);
  const definition = UN_FUNCTIONS.find((item) => item.key === value);
  if (!definition) return null;
  return (
    <FunctionSidebar
      key={`${value}@${year}`}
      functionKey={definition.key}
      initialYear={year}
      data={data}
      onClose={close}
    />
  );
}

/** Opens linked panels in place on every UN System page (see OWNERS). */
export function PanelHosts() {
  const path = usePathname().replace(/\/+$/, "") || "/";
  const owned = OWNERS[path] ?? [];
  return (
    <>
      {!owned.includes("entity") && <EntityHost />}
      {!owned.includes("donor") && <DonorHost />}
      {!owned.includes("sdg") && <GoalHost />}
      {!owned.includes("function") && <FunctionHost />}
    </>
  );
}
