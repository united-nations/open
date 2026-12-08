/**
 * Sources overlay adapter for the pooled funds snapshot of the MPTF Office
 * Gateway (pooled-funds-<year>.json): a total as the sum of its funds.
 */
import type { Aggregate, StatedTotal } from "@/lib/sources/parts";

export const MPTF_SOURCE = "https://mptf.undp.org";

export function pooledFundsAggregate(
  year: number,
  metric: string,
  snapshotAt: string,
  funds: readonly { id: string; name?: string; amount: number }[],
  total: number,
  stated?: StatedTotal,
): Aggregate {
  return {
    label: `Pooled funds ${metric} ${year}`,
    total,
    unit: "USD",
    parts: funds.map((fund) => ({
      label: fund.name ? `${fund.id} · ${fund.name}` : fund.id,
      value: fund.amount,
      from: `MPTF Office Gateway snapshot ${snapshotAt} → pooled-funds-${year}.json · funds[${fund.id}].${metric}`,
      url: MPTF_SOURCE,
    })),
    from: `MPTF Office Gateway snapshot ${snapshotAt}`,
    stated,
  };
}
