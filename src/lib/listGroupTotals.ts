import {
  foldForFilter,
  type RankedDetailItem,
  type RankedDetailFilter,
} from "@un-eosg/ui/components/ranked-detail-list";
import { listItemMatches } from "@/lib/listFilter";

/**
 * Adds to each named group and subgroup of a list the sum of the rows it
 * shows (with the list filter applied, as the list applies it). The sum is
 * labelled as a sum of the listed rows, not as a reported total. A subgroup
 * with one row shows no sum: the row is its own amount.
 */
export function withListedTotals(
  items: RankedDetailItem[],
  filter: RankedDetailFilter | undefined,
  format: (amount: number) => string,
): RankedDetailItem[] {
  const query = filter?.value.trim() ? foldForFilter(filter.value) : "";
  const matches = filter?.matches ?? listItemMatches;
  const shown = query ? items.filter((item) => matches(item, query)) : items;
  const sums = new Map<string, { amount: number; rows: number }>();
  const add = (key: string, amount: number) => {
    const sum = sums.get(key) ?? { amount: 0, rows: 0 };
    sums.set(key, { amount: sum.amount + amount, rows: sum.rows + 1 });
  };
  for (const item of shown) {
    if (item.group) add(JSON.stringify([item.group.key]), item.amount);
    if (item.subgroup)
      add(JSON.stringify([item.group?.key, item.subgroup.key]), item.amount);
  }
  const label = (text: string, key: string) => {
    const sum = sums.get(key);
    return sum && sum.rows > 1
      ? `${text} · Total of listed amounts: ${format(sum.amount)}`
      : text;
  };
  return items.map((item) => ({
    ...item,
    group: item.group && {
      ...item.group,
      label: label(item.group.label, JSON.stringify([item.group.key])),
    },
    subgroup: item.subgroup && {
      ...item.subgroup,
      label: label(
        item.subgroup.label,
        JSON.stringify([item.group?.key, item.subgroup.key]),
      ),
    },
  }));
}
