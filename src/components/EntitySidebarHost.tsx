"use client";

import { useCallback } from "react";
import { EntitySidebar } from "@/components/EntitySidebar";
import { clearSidebarHash, useDeepLink } from "@/hooks/useDeepLink";
import { useYearResource } from "@/hooks/useYearResource";
import { loadStaticData } from "@/lib/data";
import {
  createUncategorizedEntity,
  normalizeEntityForDisplay,
} from "@/lib/entities";
import { useYearRanges } from "@/lib/useYearRanges";
import type { Entity } from "@/types";

/**
 * Opens the organization panel (`#entity=name@year`) on the page that holds
 * this host, so a click on an organization keeps the reader on that page.
 * The panel loads its own figures for the year.
 */
export function EntitySidebarHost() {
  const ranges = useYearRanges();
  const [link, setLink] = useDeepLink({ hashPrefix: "entity" });
  const [name, rawYear] = (link ?? "").split("@");
  const years = [
    ...new Set([...ranges.entitySpending.years, ...ranges.entityRevenue.years]),
  ];
  const year = years.includes(Number(rawYear))
    ? Number(rawYear)
    : Math.max(...years);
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
  const close = useCallback(() => {
    setLink(null);
    clearSidebarHash();
  }, [setLink]);

  if (error)
    return (
      <p
        role="alert"
        className="fixed right-4 bottom-4 z-50 rounded border border-gray-200 bg-white p-3 text-sm shadow"
      >
        Organization details could not be loaded.
      </p>
    );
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
