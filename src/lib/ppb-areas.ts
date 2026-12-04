import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../../public/data/manifest.json";
import { otherAreaName } from "@/components/look/area";
import sister from "@/data/sister-programmes-2027.json";
import {
  buildProgrammeBudgetAreas,
  officeKey,
  type PpbFile,
  type ProgrammeBudgetAreas,
  type SisterIndex,
  type SisterOffice,
  type SisterOfficeByKey,
  type SisterProgramme,
} from "@/lib/ppb-areas-model";

/* Server side of the "By priority area" programme budget: reads the default
 * year at build time and prepares the link index. Other years are built in
 * the browser from the same files (ppb-areas-model.ts). */

export type ProgrammeBudgetAreasPage = {
  initial: ProgrammeBudgetAreas;
  /** Years with expenditure in all funding sources (manifest). */
  years: number[];
  defaultYear: number;
  /** Office-level links for years outside the node-id snapshot. */
  byKey: Record<string, SisterOfficeByKey>;
  areaBySection: Record<string, string>;
  mandatesVersion: string;
  snapshotEdition: number;
};

const readYear = (year: number) =>
  JSON.parse(
    readFileSync(
      path.join(
        process.cwd(),
        "public",
        "data",
        `budget-ppb-expenditure-${year}.json`,
      ),
      "utf8",
    ),
  ) as PpbFile;

export function programmeBudgetAreas(): ProgrammeBudgetAreasPage {
  const year = manifest.budgetPpb.default;
  const file = readYear(year);
  const offices = sister.offices as Record<string, SisterOffice>;
  if (file.meta.edition !== sister.edition)
    throw new Error(
      `Budget edition ${file.meta.edition} differs from the link snapshot ${sister.edition}; run scripts/prepare-sister-programmes.mjs`,
    );
  // Office facts by acronym and by name, from the snapshot year. A key that
  // points to two different offices is dropped (no guessed link).
  const byKey: Record<string, SisterOfficeByKey> = {};
  const clash = new Set<string>();
  for (const node of file.nodes) {
    const office = offices[node.id];
    if (!node.entity || !office) continue;
    const facts: SisterOfficeByKey = {
      ...(office.results ? { results: office.results } : {}),
      ...(office.priority ? { priority: office.priority } : {}),
      ...(office.mandatesOffice
        ? { mandatesOffice: office.mandatesOffice }
        : {}),
    };
    for (const key of [node.entity.acronym, node.entity.name]
      .map(officeKey)
      .filter(Boolean)) {
      const seen = byKey[key];
      if (seen && JSON.stringify(seen) !== JSON.stringify(facts))
        clash.add(key);
      byKey[key] = facts;
    }
  }
  for (const key of clash) delete byKey[key];

  const index: SisterIndex = {
    edition: sister.edition,
    mandatesVersion: sister.sources.mandates.budgetVersion,
    offices,
    subprogrammes: sister.subprogrammes as Record<string, SisterProgramme>,
    byKey,
  };
  const partial = new Set(manifest.budgetPpb.earlierPartialYears ?? []);
  const initial = buildProgrammeBudgetAreas(file, index);
  // A section's area, when all its offices share one area in this year.
  const sectionAreas = new Map<string, Set<string>>();
  for (const area of initial.areas)
    for (const office of area.offices) {
      const set = sectionAreas.get(office.section.code) ?? new Set();
      set.add(area.name);
      sectionAreas.set(office.section.code, set);
    }
  const areaBySection = Object.fromEntries(
    [...sectionAreas]
      .filter(([, set]) => set.size === 1 && !set.has(otherAreaName))
      .map(([code, set]) => [code, [...set][0]!]),
  );
  return {
    initial,
    areaBySection,
    years: manifest.budgetPpb.years.filter((item) => !partial.has(item)),
    defaultYear: year,
    byKey,
    mandatesVersion: index.mandatesVersion,
    snapshotEdition: sister.edition,
  };
}
