/**
 * "Entities with separate budgets" in the programme budget.
 *
 * UN Women (section 17), UNHCR (section 25) and UNRWA (section 26) get a
 * regular-budget grant, so they are budget sections. The proposed programme
 * budget also prints their extrabudgetary expenditure. Their own accounts and
 * budgets cover that money. The download marks their rows.
 */

/** Budget section code → the entity with its own budget. */
export const SEPARATE_BUDGET_SECTIONS: Readonly<Record<string, string>> = {
  "17": "UN Women",
  "25": "UNHCR",
  "26": "UNRWA",
};
