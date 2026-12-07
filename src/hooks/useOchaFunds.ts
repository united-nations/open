"use client";

import { useCallback } from "react";
import { useYearResource } from "@/hooks/useYearResource";
import { loadStaticData, loadYearData } from "@/lib/data";
import { useYearRanges } from "@/lib/useYearRanges";
import type { OchaIndex, OchaYear } from "@/types/ocha";

let indexRequest: Promise<OchaIndex> | undefined;
const years = new Map<number, Promise<OchaYear>>();
const loadIndex = () => {
  indexRequest ??= loadStaticData<OchaIndex>("ocha-funds.json").catch(
    (error: unknown) => {
      indexRequest = undefined;
      throw error;
    },
  );
  return indexRequest;
};
export function useOchaFunds() {
  return useYearResource<OchaIndex | null>(
    "ocha-funds",
    null,
    false,
    loadIndex,
    null,
  );
}
export function useOchaFundYear(year: number) {
  const available = useYearRanges().ochaFunds.years.includes(year);
  const load = useCallback(() => {
    if (!years.has(year))
      years.set(
        year,
        loadYearData<OchaYear>("ocha-funds", year).catch((error: unknown) => {
          years.delete(year);
          throw error;
        }),
      );
    return years.get(year)!;
  }, [year]);
  return {
    ...useYearResource<OchaYear | null>(
      String(year),
      null,
      !available,
      load,
      null,
    ),
    available,
  };
}
