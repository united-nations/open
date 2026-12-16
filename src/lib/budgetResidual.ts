/** Differences up to this amount (USD) are rounding in the source tables. */
export const RESIDUAL_TOLERANCE = 5000;

export interface ChildLayout {
  /** Published parent amount minus the drawn children (signed). */
  residual: number;
  /** Draw a tile for the positive residual. */
  drawResidual: boolean;
  /** The children add up to more than the published parent. */
  exceeds: boolean;
  /** Factor for the children's tile areas. */
  scale: number;
}

/**
 * How positive children fill a published parent tile. A residual above the
 * rounding tolerance gets its own tile, so children keep their true share.
 * Children that exceed the parent are scaled down to fit and reported.
 */
export function childLayout(
  parentAmount: number,
  childAmounts: readonly number[],
): ChildLayout {
  if (!Number.isFinite(parentAmount))
    throw new Error("Parent amount is not a number");
  const total = childAmounts.reduce((sum, amount) => {
    if (!Number.isFinite(amount))
      throw new Error("Child amount is not a number");
    return sum + amount;
  }, 0);
  const residual = parentAmount - total;
  if (total <= 0)
    return {
      residual,
      drawResidual: parentAmount > 0,
      exceeds: false,
      scale: 1,
    };
  if (residual > RESIDUAL_TOLERANCE)
    return { residual, drawResidual: true, exceeds: false, scale: 1 };
  return {
    residual,
    drawResidual: false,
    exceeds: residual < -RESIDUAL_TOLERANCE,
    scale: parentAmount / total,
  };
}

export interface ExceedingParent {
  label: string;
  excess: number;
}

/**
 * Parents whose children add up to more than the published amount, in the
 * programme-budget treemap (parts → sections → budget units).
 */
export function exceedingParents(
  nodes: readonly {
    id: string;
    parentId: string | null;
    tier: string;
    code: string | null;
    label: string;
    amount: number;
  }[],
): ExceedingParent[] {
  const childTier: Record<string, string> = {
    part: "section",
    section: "budget_unit",
  };
  const result: ExceedingParent[] = [];
  for (const parent of nodes) {
    const tier = childTier[parent.tier];
    if (!tier || !(parent.amount > 0)) continue;
    const children = nodes.filter(
      (node) =>
        node.parentId === parent.id && node.tier === tier && node.amount > 0,
    );
    const layout = childLayout(
      parent.amount,
      children.map((node) => node.amount),
    );
    if (layout.exceeds)
      result.push({
        label: `${parent.tier === "part" ? "Part" : "Section"} ${parent.code ?? ""}: ${parent.label}`,
        excess: -layout.residual,
      });
  }
  return result;
}
