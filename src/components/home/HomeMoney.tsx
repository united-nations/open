import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  DisplayTitle,
  Eyebrow,
  LookScope,
  SectionTitle,
  longMoney,
  splitMoney,
} from "@/components/look";
import { formatBudget } from "@/lib/entities";
import {
  FINANCING_INSTRUMENT_ORDER,
  getFinancingInstrumentColor,
} from "@/lib/financingInstruments";
import { UN_FUNCTIONS } from "@/lib/functions";
import {
  functionLabel,
  groupColor,
  groupLabel,
  revenueTypeLabel,
} from "@/lib/money-labels";
import styles from "@/components/look/home.module.css";
import { AcrossSites } from "./AcrossSites";
import type { AmountRow, HomeData } from "./home-data";
import { MoneyFlow } from "./MoneyFlow";
import { TwoFiguresNote } from "./TwoFiguresNote";

type Row = AmountRow & { color: string };

/** "Follow the money" home: the UN System in one year as three stages
 * (where the money comes from, which organizations receive and use it, what
 * it is used for), each opening its page, then the whole flow as one
 * diagram. All figures are CEB data for one year. */
export function HomeMoney({ data }: { data: HomeData }) {
  const { system } = data;
  const revenue: Row[] = system.revenue.byType
    .map((row) => ({
      ...row,
      label: revenueTypeLabel(row.key),
      color: getFinancingInstrumentColor(row.key),
    }))
    .sort(
      (a, b) =>
        FINANCING_INSTRUMENT_ORDER.indexOf(a.key as never) -
        FINANCING_INSTRUMENT_ORDER.indexOf(b.key as never),
    );
  const groups: Row[] = system.byGroup.map((row) => {
    return { ...row, label: groupLabel(row.key), color: groupColor(row.key) };
  });
  const functions: Row[] = UN_FUNCTIONS.flatMap((fn) => {
    const row = system.functions.find((item) => item.key === fn.key);
    return row ? [{ ...row, label: functionLabel(fn.key), color: fn.color }] : [];
  });
  return (
    <LookScope className="mx-auto max-w-6xl px-6 pt-10 pb-16 md:px-12 md:pt-14 lg:px-16">
      <section aria-labelledby="money-title">
        <Eyebrow>United Nations · Transparency Portal</Eyebrow>
        <DisplayTitle
          as="h1"
          id="money-title"
          size="hero"
          lead="Follow the money"
          className="mt-4 max-w-4xl"
        >
          {" "}
          through the UN System in {system.year}
        </DisplayTitle>
        <p className={`${styles.lead} mt-6 max-w-2xl`}>
          Where the money of {system.organizations} UN organizations comes from,
          which organizations use it, and what for. The organizations report
          revenue and expenditure separately, so the two sides do not match, and
          no dollar is traced from a contributor to a country.
        </p>
      </section>

      <ol className="mt-12 grid gap-4 lg:grid-cols-3">
        <Stage
          step={1}
          eyebrow="Where it comes from"
          amount={system.revenue.total}
          caption={`revenue in ${system.revenue.year}, by type of contribution`}
          rows={revenue}
          href="/system/contributors/"
          action="Who gives the money"
        />
        <Stage
          step={2}
          eyebrow="Who uses it"
          amount={system.expenditure}
          caption={`expenditure of ${system.organizations} organizations in ${system.year}, by group of the UN System Chart`}
          rows={groups}
          href="/system/organizations/"
          action="The organizations"
        />
        <Stage
          step={3}
          eyebrow="What it is used for"
          amount={system.expenditure}
          caption={`the same expenditure in ${system.year}, by function`}
          rows={functions}
          href="/system/functions/"
          action="The functions"
        />
      </ol>
      <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground">
        Also by{" "}
        <Link href="/system/goals/" className={styles.more}>
          Sustainable Development Goal
        </Link>{" "}
        and by{" "}
        <Link href="/system/locations/" className={styles.more}>
          country and region
        </Link>
        .
      </p>

      <p className="mt-8 text-sm leading-relaxed text-muted-foreground sm:hidden">
        On a wider screen, the three steps are also shown as one flow diagram.
      </p>
      <section
        aria-labelledby="money-flow"
        className={`${styles.band} mt-16 hidden px-4 py-6 sm:block sm:px-8 sm:py-8 xl:-mx-8`}
      >
        <SectionTitle id="money-flow" light=" in one picture">
          The whole flow
        </SectionTitle>
        <p className="mt-3 mb-6 max-w-2xl text-[0.9375rem] leading-relaxed text-muted-foreground">
          Left: revenue by type of contribution. Middle: the organizations, by
          group. Right: their expenditure. Select a band to follow it.
        </p>
        <MoneyFlow year={system.year} />
      </section>

      <section aria-labelledby="money-secretariat" className="mt-16">
        <Eyebrow>And the UN Secretariat</Eyebrow>
        <SectionTitle
          id="money-secretariat"
          className="mt-2"
          light={` in ${data.secretariat.year}, office by office`}
        >
          {longMoney(formatBudget(data.secretariat.expenditure))}
        </SectionTitle>
        <p className="mt-3 max-w-2xl text-[0.9375rem] leading-relaxed text-muted-foreground">
          The Secretariat is inside the flow above, in two CEB lines. Its own
          reports show where its money goes in more detail.
        </p>
        <TwoFiguresNote data={data} className="mt-3 max-w-3xl" />
        <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
          <li>
            <Link href="/secretariat/" className={styles.more}>
              By priority area <ArrowRight aria-hidden />
            </Link>
          </li>
          <li>
            <Link href="/secretariat/programme-budget/" className={styles.more}>
              The programme budget <ArrowRight aria-hidden />
            </Link>
          </li>
          <li>
            <Link
              href="/secretariat/peacekeeping-budget/"
              className={styles.more}
            >
              The peacekeeping budget <ArrowRight aria-hidden />
            </Link>
          </li>
        </ul>
      </section>

      <AcrossSites />
    </LookScope>
  );
}

function Stage({
  step,
  eyebrow,
  amount,
  caption,
  rows,
  href,
  action,
}: {
  step: number;
  eyebrow: string;
  amount: number;
  caption: string;
  rows: Row[];
  href: string;
  action: string;
}) {
  const money = splitMoney(formatBudget(amount));
  const max = Math.max(...rows.map((row) => row.amount));
  return (
    <li className={`${styles.card} flex flex-col p-5 sm:p-6`}>
      <Eyebrow>
        {step} · {eyebrow}
      </Eyebrow>
      <p className={`${styles.figure} mt-3`}>
        {money.value}
        <span className={styles.figureUnit}> {money.unit}</span>
      </p>
      <p className="mt-1 text-[0.8125rem] leading-snug text-muted-foreground">
        {caption}
      </p>
      <ul className="mt-5 grid gap-3">
        {rows.map((row) => (
          <li key={row.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm leading-snug">
              <span className="min-w-0">{row.label}</span>
              <span className="shrink-0 tabular-nums">
                {formatBudget(row.amount)}
              </span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-[var(--data-track)]">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max(0, (row.amount / max) * 100)}%`,
                  background: row.color,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      <Link href={href} className={`${styles.more} mt-auto pt-5 text-sm`}>
        {action} <ArrowRight aria-hidden />
      </Link>
    </li>
  );
}
