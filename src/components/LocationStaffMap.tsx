"use client";
import { withStaffOrganizations } from "@/lib/personnel";
import { createUncategorizedEntity } from "@/lib/entities";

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
import { useGlobalYear } from "@/lib/globalYear";
import type { PersonnelData } from "@/lib/personnel";
import { useYearRanges } from "@/lib/useYearRanges";
import type { Entity } from "@/types";

export function LocationStaffMap({
  active,
  controls,
  view,
  regions,
  onRegionsChange,
  metadata,
  organization,
  onOrganizationChange,
}: {
  active: boolean;
  controls: ReactNode;
  view: LocationView;
  regions: string[];
  onRegionsChange: (regions: string[]) => void;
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
  const [detail, setDetail] = useState<PersonnelDetail | null>(null);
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
  const groups = useMemo(
    () =>
      organizationHierarchyGroups(
        data?.dutyStations.map(({ org }) => org) ?? [],
        withStaffOrganizations(metadata ?? [], createUncategorizedEntity),
      ),
    [data, metadata],
  );
  const group = groups.find(({ id }) => id === organization);
  const organizationCodes = group?.children;

  useEffect(() => {
    if (!active || !pending) return;
    const frame = requestAnimationFrame(() => {
      const [kind, key, scope] = pending.split("|");
      if (kind === "duty" && key && scope) {
        // Without staff data for the year, the panel opens with a year notice.
        if (hasYearData && (!data || metadata === null)) return;
        // A shared link can point to a year where this scope has no records.
        // Keep the sidebar available to explain the missing coverage.
        onOrganizationChange(scope);
        setDetail({ kind: "duty", key, scope });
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
    hasYearData,
    metadata,
    onOrganizationChange,
    pending,
    setPending,
  ]);

  const close = () => {
    setDetail(null);
    setPending(null);
    clearSidebarHash();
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
          regions={regions}
          onRegionsChange={onRegionsChange}
          organizationCodes={organizationCodes}
          organizationControl={organizationControl}
          onOpen={(key) => {
            if (!data) return;
            if (document.activeElement instanceof HTMLElement)
              opener.current = document.activeElement;
            setDetail({ kind: "duty", key, scope: organization });
            replaceToSidebar("personnel", `duty|${key}|${organization}`);
          }}
        />
      )}
      {active && detail && (
        <PersonnelSidebar
          data={hasYearData ? data : null}
          loading={loading}
          error={error}
          onRetry={retryLoad}
          detail={detail}
          organizationCodes={organizationCodes}
          scopeLabel={
            group?.label ??
            (organization.startsWith("group:")
              ? organization.slice("group:".length)
              : undefined)
          }
          years={years}
          onClose={close}
          restoreFocusRef={opener}
        />
      )}
    </div>
  );
}
