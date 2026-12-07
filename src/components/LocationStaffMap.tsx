"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { PersonnelMap } from "@/components/PersonnelMap";
import type { LocationView } from "@/components/LocationViewControl";
import {
  PersonnelSidebar,
  type PersonnelDetail,
} from "@/components/PersonnelSidebar";
import { YearNotice } from "@/components/YearNotice";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { ChartHeader } from "@un-eosg/ui/components/chart-header";
import {
  OrganizationHierarchySelect,
  organizationHierarchyGroups,
} from "@/components/OrganizationHierarchySelect";
import {
  clearSidebarHash,
  replaceToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import { useYearResource } from "@/hooks/useYearResource";
import { loadYearData } from "@/lib/data";
import { setGlobalYear, useGlobalYear } from "@/lib/globalYear";
import type { PersonnelData } from "@/lib/personnel";
import { useYearRanges } from "@/lib/useYearRanges";
import type { Entity } from "@/types";

export function LocationStaffMap({
  active,
  controls,
  view,
  query,
  onQueryChange,
  metadata,
  organization,
  onOrganizationChange,
}: {
  active: boolean;
  controls: ReactNode;
  view: LocationView;
  query: string;
  onQueryChange: (value: string) => void;
  metadata: Entity[] | null;
  organization: string;
  onOrganizationChange: (value: string) => void;
}) {
  const personnelYears = useYearRanges().personnel;
  if (!personnelYears)
    throw new Error("Staff years are missing: the staff flag is off");
  const { years } = personnelYears;
  const year = useGlobalYear();
  const hasYearData = years.includes(year);
  const [retry, setRetry] = useState(0);
  const [detail, setDetail] = useState<{
    selection: PersonnelDetail;
    initialData: PersonnelData;
  } | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useDeepLink({
    hashPrefix: "personnel",
    onNavigateAway: () => setDetail(null),
  });
  const load = useCallback(
    () => loadYearData<PersonnelData>("personnel", year),
    [year],
  );
  const {
    value: data,
    loading,
    error,
  } = useYearResource<PersonnelData | null>(
    `${year}-${retry}`,
    null,
    !hasYearData,
    load,
    null,
  );
  const groupData = data ?? detail?.initialData;
  const groups = useMemo(
    () =>
      organizationHierarchyGroups(
        groupData?.dutyStations.map(({ org }) => org) ?? [],
        metadata ?? [],
      ),
    [groupData, metadata],
  );
  const group = groups.find(({ id }) => id === organization);
  const organizationCodes = group?.children;

  useEffect(() => {
    if (!active || !pending) return;
    const frame = requestAnimationFrame(() => {
      const [kind, key, scopeAndYear] = pending.split("|");
      const [scope, rawYear] = scopeAndYear?.split("@") ?? [];
      const requestedYear = Number(rawYear);
      if (kind === "duty" && key && scope && years.includes(requestedYear)) {
        if (year !== requestedYear) {
          setGlobalYear(requestedYear, "replace");
          return;
        }
        if (!data || metadata === null) return;
        // A shared link can point to a year where this scope has no records.
        // Keep the sidebar available to explain the missing coverage.
        onOrganizationChange(scope);
        setDetail({
          selection: { kind: "duty", key, scope },
          initialData: data,
        });
        setPending(null);
        return;
      }
      setDetail(null);
      setPending(null);
      clearSidebarHash();
    });
    return () => cancelAnimationFrame(frame);
  }, [
    active,
    data,
    metadata,
    onOrganizationChange,
    pending,
    setPending,
    year,
    years,
  ]);

  const close = () => {
    setDetail(null);
    setPending(null);
    clearSidebarHash();
  };
  const changeYear = (next: number) => {
    setGlobalYear(next);
    if (detail)
      replaceToSidebar(
        "personnel",
        `duty|${detail.selection.key}|${detail.selection.scope}@${next}`,
      );
  };
  const retryLoad = () => setRetry((value) => value + 1);
  const organizationControl = (
    <OrganizationHierarchySelect
      allLabel="All organizations"
      groups={groups}
      selected={organization}
      onChange={onOrganizationChange}
    />
  );

  return (
    <div ref={container} className="space-y-3">
      {!hasYearData ? (
        <ChartFrame header={<ChartHeader controls={controls} />}>
          <YearNotice year={year} years={years} what="Staff data" />
        </ChartFrame>
      ) : (
        <PersonnelMap
          data={data && metadata !== null ? data : null}
          year={year}
          loadError={error}
          onRetry={retryLoad}
          org={organization}
          controls={controls}
          view={view}
          query={query}
          onQueryChange={onQueryChange}
          organizationCodes={organizationCodes}
          organizationControl={organizationControl}
          onOpen={(key) => {
            if (!data) return;
            if (document.activeElement instanceof HTMLElement)
              opener.current = document.activeElement;
            setDetail({
              selection: { kind: "duty", key, scope: organization },
              initialData: data,
            });
            replaceToSidebar(
              "personnel",
              `duty|${key}|${organization}@${year}`,
            );
          }}
        />
      )}
      {active && detail && (
        <PersonnelSidebar
          data={data ?? detail.initialData}
          selectedYear={year}
          loading={loading}
          error={error}
          onRetry={retryLoad}
          detail={detail.selection}
          organizationCodes={organizationCodes}
          scopeLabel={
            group?.label ??
            (organization.startsWith("group:")
              ? organization.slice("group:".length)
              : undefined)
          }
          years={years}
          onYearChange={changeYear}
          onClose={close}
          restoreFocusRef={opener}
        />
      )}
    </div>
  );
}
