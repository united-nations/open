import { splitMoney } from "@/components/look";
import { formatBudget } from "@/lib/entities";
import styles from "@/components/look/home.module.css";

/** One big light figure with its label (Results home figures). Money is
 * written with the scale as a word: "$64.4 billion". */
export function Figure({
  amount,
  count,
  children,
}: {
  amount?: number;
  count?: number;
  children: React.ReactNode;
}) {
  const money = amount === undefined ? null : splitMoney(formatBudget(amount));
  return (
    <div className={styles.figureItem}>
      <dt>{children}</dt>
      <dd className={styles.figure}>
        {money ? (
          <>
            {money.value}
            {money.unit && (
              <span className={styles.figureUnit}> {money.unit}</span>
            )}
          </>
        ) : (
          count?.toLocaleString("en")
        )}
      </dd>
    </div>
  );
}
