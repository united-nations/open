"use client";

import { usePanelLink } from "@/hooks/usePanelLink";
import { DetailDrawer, DrawerTitle } from "./DetailDrawer";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelTotalRow,
  FinancialPanelHeading,
  FinancialPanelRankedRow,
  FinancialPanelBar,
} from "@un-eosg/ui/components/financial-panel-parts";
import { SidebarControls } from "./SidebarControls";
import { PanelYearSelector } from "./PanelYearSelector";
import { YearNotice } from "./YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import { formatBudget } from "@/lib/entities";
import {
  geographicStyle,
  sidebarNotes,
  type GeographicExpense,
} from "@/lib/geographicExpenses";

/**
 * A region or other reporting level that is not a country. The panel shows
 * the page year; `row` is the location's data in that year, if any.
 */
export function GeographicSidebar({
  location,
  row,
  years,
  onClose,
}: {
  location: Pick<GeographicExpense, "name" | "level">;
  row: GeographicExpense | undefined;
  years: number[];
  onClose: () => void;
}) {
  const panelLink = usePanelLink();
  const year = useGlobalYear();
  const entries = Object.entries(row?.entities ?? {}).sort(
    (a, b) => b[1] - a[1],
  );
  const max = Math.max(1, ...entries.map(([, value]) => value));
  return (
    <DetailDrawer
      titleId="geographic-sidebar-title"
      onClose={onClose}
      className="sm:w-2/3 lg:w-1/3 lg:min-w-[500px]"
    >
      <FinancialDetailPanel
        title={<DrawerTitle>{location.name}</DrawerTitle>}
        titleId="geographic-sidebar-title"
        subtitle={geographicStyle(location.level).label}
        className="sm:w-full"
        controls={
          <>
            <PanelYearSelector years={years} />
            <SidebarControls onClose={onClose} closeLabel="Close sidebar" />
          </>
        }
      >
        {!years.includes(year) ? (
          <YearNotice
            year={year}
            years={years}
            what="Geographic expenditure data"
          />
        ) : !row ? (
          <p role="status" className="text-sm text-gray-500">
            No expenditure is shown for {location.name} in {year} with the
            selected organizations and reporting levels.
          </p>
        ) : (
          <div className="space-y-5">
            <FinancialPanelTotalRow
              label={`Expenditure in ${location.name}`}
              value={formatBudget(row.total)}
            />
            {sidebarNotes(row.notes).map((note) => (
              <p key={note} className="text-sm">
                {note}
              </p>
            ))}
            <div>
              <FinancialPanelHeading subheading className="mb-2">
                Expenditure by organization
              </FinancialPanelHeading>
              {entries.map(([entity, amount]) => (
                <FinancialPanelRankedRow
                  key={entity}
                  label={row.entityLabels?.[entity] ?? entity}
                  value={formatBudget(amount)}
                  {...panelLink({ drawer: "organization", value: entity })}
                >
                  <FinancialPanelBar
                    percent={(Math.max(0, amount) / max) * 100}
                    color={geographicStyle(row.level).color}
                  />
                </FinancialPanelRankedRow>
              ))}
            </div>
          </div>
        )}
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
