"use client";

import { useSearchParams } from "next/navigation";
import { ProgrammePage } from "@/components/look/ProgrammePage";
import { Src } from "@/components/look/SourceOverlay";
import type { ProgrammeBackbone } from "@/components/look/programme-backbone";
import { priorityArea, withBasePath } from "@/components/look";
import { openProgrammeLinks } from "@/lib/programme-backbone";

const links = openProgrammeLinks;

/** Finds the record of `?entity=&sp=` (entity case-insensitive) and shows
 * the shared programme page with the Resources facet first. Mirrors
 * results/src/components/programme/ProgrammeRoute.tsx. */
export function ProgrammeRoute({ backbone }: { backbone: ProgrammeBackbone }) {
  const params = useSearchParams();
  const entityParam = params.get("entity")?.trim().toUpperCase() ?? "";
  const sp = params.get("sp")?.trim().toUpperCase() ?? "";
  const entity = backbone.entities[entityParam];
  if (!entity) return <Missing backbone={backbone} sp={sp} />;
  const subprogramme = sp
    ? backbone.subprogrammes[`${entity.key}:${sp}`]
    : undefined;
  if (sp && !subprogramme) return <Missing backbone={backbone} sp={sp} />;
  const record = subprogramme ?? entity;
  const photo = record.priority
    ? priorityArea(record.priority.name)?.photo
    : undefined;
  return (
    <ProgrammePage
      record={record}
      entity={entity}
      subprogrammes={
        subprogramme
          ? undefined
          : entity.subprogrammes.map((key) => backbone.subprogrammes[key])
      }
      meta={backbone}
      host="open"
      links={links}
      photo={
        photo ? { src: withBasePath(photo.src), credit: photo.credit } : undefined
      }
    />
  );
}

function Missing({
  backbone,
  sp,
}: {
  backbone: ProgrammeBackbone;
  sp: string;
}) {
  const candidates = sp ? (backbone.bySectionNumber[sp] ?? []) : [];
  const entities = Object.values(backbone.entities).sort((a, b) =>
    a.code.localeCompare(b.code),
  );
  return (
    <section className="max-w-3xl space-y-6">
      <Src as="h1" kind="agent" from="ProgrammeRoute.tsx" className="text-3xl font-light">
        Choose a programme
      </Src>
      <Src as="p" kind="agent" from="ProgrammeRoute.tsx" className="text-base text-foreground/80">
        This page shows one Secretariat entity or subprogramme of the programme
        budget {backbone.edition}: its mandates, resources and results. The
        address names none that the data knows.
      </Src>
      {candidates.length > 0 && (
        <ul className="space-y-1">
          {candidates.map((key) => {
            const record = backbone.subprogrammes[key];
            return (
              <li key={key}>
                <a
                  className="text-un-blue-text underline underline-offset-4"
                  href={links.programme(record.entity, record.sp)}
                >
                  {record.entity} · Subprogramme {record.number}: {record.title}
                </a>
              </li>
            );
          })}
        </ul>
      )}
      <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {entities.map((entity) => (
          <li key={entity.key}>
            <a className="text-un-blue-text hover:underline" href={links.programme(entity.key)}>
              <Src
                kind="data"
                from={`data/programme-backbone.json → entities["${entity.key}"].code, name`}
              >
                <b>{entity.code}</b> {entity.name}
              </Src>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
