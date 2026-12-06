/**
 * Sources overlay adapter for the Secretariat overview exports
 * (secretariat-overview-<year>.json). Each record names its input CSV, row
 * ordinal and the reference it was taken from.
 */
import type { SecretariatRecord } from "@/lib/secretariatFlows";
import type { Aggregate, StatedTotal } from "@/lib/sources/parts";

/** The export carries these provenance fields; SecretariatRecord omits them. */
type WithInput = SecretariatRecord & { input?: string; ordinal?: number };

export function secretariatRecordFrom(record: WithInput): string {
  const input = record.input
    ? `data/${record.input} row ${record.ordinal ?? "?"}`
    : "input row not in export";
  return `${input} · ${record.reference} → secretariat-overview-${record.year}.json records[id=${record.id}].amount`;
}

export function secretariatAggregate(
  label: string,
  records: readonly SecretariatRecord[],
  total: number,
  stated?: StatedTotal,
): Aggregate {
  return {
    label,
    total,
    unit: "USD",
    parts: records.map((record) => ({
      label: [record.code, record.funding_source, record.arrangement?.label]
        .filter(Boolean)
        .join(" · "),
      value: record.amount,
      from: secretariatRecordFrom(record),
    })),
    stated,
  };
}
