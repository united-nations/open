"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect } from "react";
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
import { useGlobalYear } from "@/lib/globalYear";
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

function useHostLink(kind: PanelKind) {
  const [link, setLink] = useDeepLink({ hashPrefix: kind });
  const close = useCallback(() => {
    setLink(null);
    clearSidebarHash();
  }, [setLink]);
  return { link, close, setLink };
}

/**
 * A link to an item without data opens no panel. Remove its hash (replace, no
 * history entry), so the invisible panel does not take a Back press.
 */
function useClearUnknown(
  unknown: boolean,
  setLink: (value: string | null) => void,
) {
  useEffect(() => {
    if (!unknown) return;
    setLink(null);
    clearSidebarHash("replace");
  }, [unknown, setLink]);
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
  const { link, close } = useHostLink("entity");
  const name = link ?? "";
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
  return <EntitySidebar key={name} entity={entity} onClose={close} />;
}

function DonorHost() {
  const ranges = useYearRanges();
  const { link, close, setLink } = useHostLink("donor");
  const name = link ?? "";
  // Only the contributor's identity is read here; the panel loads the data
  // of the page year itself. The identity comes from the page year, else
  // from the latest year.
  const pageYear = useGlobalYear();
  const latest = Math.max(...ranges.donors.years);
  const year = ranges.donors.years.includes(pageYear) ? pageYear : latest;
  const load = useCallback(async (): Promise<Contributor | null> => {
    const find = async (dataYear: number) => {
      const data = await loadYearData<Record<string, ContributorData>>(
        "donors",
        dataYear,
      );
      return Object.hasOwn(data, name) ? data[name] : undefined;
    };
    const info =
      (await find(year)) ?? (year === latest ? undefined : await find(latest));
    if (!info) return null;
    return {
      ...info,
      name,
      category:
        info.category ||
        (isGovernmentDonor(info.status) ? "Government" : "Non-Government"),
    };
  }, [name, year, latest]);
  const {
    value: contributor,
    error,
    loading,
  } = useYearResource<Contributor | null>(name, null, !name, load, null);
  useClearUnknown(!!name && !loading && !error && !contributor, setLink);
  if (error) return <LoadError what="Contributor" />;
  if (!name || !contributor) return null;
  return (
    <ContributorSidebar key={name} contributor={contributor} onClose={close} />
  );
}

function GoalHost() {
  const { link, close, setLink } = useHostLink("sdg");
  const number = link ? Number(link) : NaN;
  const load = useCallback(() => loadStaticData<SDG[]>("sdgs.json"), []);
  const { value: goals, error } = useYearResource<SDG[] | null>(
    "sdgs",
    null,
    Number.isNaN(number),
    load,
    null,
  );
  const sdg =
    goals && !Number.isNaN(number) ? getSDGDetail(number, goals) : undefined;
  useClearUnknown(
    link !== null && (Number.isNaN(number) || (goals !== null && !sdg)),
    setLink,
  );
  if (error) return <LoadError what="Goal" />;
  if (!sdg) return null;
  return (
    <SDGModal
      key={sdg.number}
      sdg={sdg}
      color={getSDGColor(sdg.number)}
      onClose={close}
    />
  );
}

function FunctionHost() {
  const { data, error } = useFunctionExpenses();
  const { link, close, setLink } = useHostLink("function");
  const definition = UN_FUNCTIONS.find((item) => item.key === link);
  useClearUnknown(link !== null && !definition, setLink);
  if (error && link) return <LoadError what="Function" />;
  if (!link || !data) return null;
  if (!definition) return null;
  return (
    <FunctionSidebar
      key={definition.key}
      functionKey={definition.key}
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
