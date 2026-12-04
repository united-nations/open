import Link from "next/link";
import {
  DisplayTitle,
  Eyebrow,
  LookScope,
  SectionTitle,
  areaStyle,
  goalColors,
  goalShortNames,
  inkOn,
  withBasePath,
} from "@/components/look";
import { formatBudget } from "@/lib/entities";
import styles from "@/components/look/home.module.css";
import { AcrossSites } from "./AcrossSites";
import { Figure } from "./Figure";
import type { HomeData } from "./home-data";
import { HomeEntry } from "./HomeEntry";
import { HomeQuestions } from "./HomeQuestions";
import { TwoFiguresNote } from "./TwoFiguresNote";

const photoReport = "https://www.un.org/en/annualreport";

/** "Headline" home: one sentence and three big figures, then the UN
 * Secretariat by priority area (photo mosaic) and the UN System by Goal
 * (warm band), common questions and the two sister sites. */
export function HomeHeadline({ data }: { data: HomeData }) {
  return (
    <LookScope className="mx-auto max-w-6xl px-6 pt-10 pb-16 md:px-12 md:pt-14 lg:px-16">
      <Hero data={data} />
      <SecretariatBand data={data} />
      <SystemBand data={data} />
      <HomeQuestions data={data} />
      <AcrossSites />
    </LookScope>
  );
}

function Hero({ data }: { data: HomeData }) {
  const { system, secretariat } = data;
  return (
    <section aria-labelledby="home-title">
      <Eyebrow>United Nations · Transparency Portal</Eyebrow>
      <DisplayTitle
        as="h1"
        id="home-title"
        size="hero"
        lead="Where the UN’s money comes from,"
        className="mt-4 max-w-4xl"
      >
        {" "}
        and where it goes
      </DisplayTitle>
      <p className={`${styles.lead} mt-6 max-w-2xl`}>
        Revenue, expenditure and staff of the organizations of the UN System,
        and the budgets of the UN Secretariat, year by year, from the official
        reports.
      </p>
      <dl className="mt-8 grid gap-6 border-t pt-6 sm:grid-cols-3 sm:gap-8">
        <Figure amount={system.expenditure}>
          expenditure of {system.organizations} UN System organizations in{" "}
          {system.year}
        </Figure>
        <Figure amount={secretariat.expenditure}>
          expenditure of the UN Secretariat in {secretariat.year}, from all
          funding sources
        </Figure>
        <Figure count={system.memberStates.count}>
          Member States gave money to UN System organizations in{" "}
          {system.memberStates.year}
        </Figure>
      </dl>
      <TwoFiguresNote data={data} className="mt-5 max-w-3xl" />
    </section>
  );
}

function SecretariatBand({ data }: { data: HomeData }) {
  const { secretariat } = data;
  return (
    <section
      aria-labelledby="home-secretariat"
      className="mt-16 grid gap-8 sm:mt-20 lg:grid-cols-12 lg:gap-x-12"
    >
      <div className="lg:col-span-4">
        <Eyebrow>UN Secretariat</Eyebrow>
        <SectionTitle
          id="home-secretariat"
          className="mt-2"
          light=" in nine priority areas"
        >
          {formatBudget(secretariat.expenditure)}
        </SectionTitle>
        <p className="mt-4 text-[0.9375rem] leading-relaxed text-muted-foreground">
          The Secretariat’s departments, offices, peacekeeping operations and
          political missions, by the priority areas of the Organization. Its
          expenditure in {secretariat.year}, from the regular budget,
          peacekeeping assessments and voluntary contributions.
        </p>
        <ul className="mt-6 grid gap-2">
          <HomeEntry
            primary
            href="/secretariat/"
            title="Explore the Secretariat"
            text="Offices and missions by priority area, and how this changes over time"
          />
          <HomeEntry
            href="/secretariat/programme-budget/"
            title="The programme budget"
            text="Sections, offices and subprogrammes, with their mandates and results"
          />
          <HomeEntry
            href="/secretariat/peacekeeping-budget/"
            title="The peacekeeping budget"
            text="Missions, support offices and the support account"
          />
        </ul>
      </div>
      <figure className="lg:col-span-8">
        <ul
          className={styles.mosaic}
          aria-label="Expenditure of the UN Secretariat by priority area"
        >
          {secretariat.areas.map((area) => (
            <li
              key={area.name}
              className={styles.tile}
              style={areaStyle(area.name)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- static export, unoptimized images */}
              <img
                src={withBasePath(area.photo.src)}
                alt=""
                className={styles.tileImage}
                loading="lazy"
                decoding="async"
              />
              <span className={styles.tileShade} aria-hidden />
              <span className={styles.tileCredit} aria-hidden>
                {area.photo.credit}
              </span>
              <Link
                href="/secretariat/"
                className={styles.tileLink}
                aria-label={`${area.name}: ${formatBudget(area.amount)} expenditure in ${secretariat.year}. Photo: ${area.photo.caption} ${area.photo.credit}`}
              >
                <span className={styles.tileName}>{area.name}</span>
                <span className={styles.tileCount}>
                  <b>{formatBudget(area.amount)}</b> in {secretariat.year}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <figcaption className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Expenditure {secretariat.year} by priority area, from the
          Secretary-General’s annual report data. Photos:{" "}
          <a
            href={photoReport}
            className="underline underline-offset-2 hover:text-foreground"
          >
            Secretary-General’s Annual Report 2026
          </a>
          .
          <details className={`${styles.credits} mt-1`}>
            <summary>Photo credits</summary>
            <p className="mt-1">
              {secretariat.areas
                .map((area) => `${area.shortName} ${area.photo.credit}`)
                .join(" · ")}
            </p>
          </details>
        </figcaption>
      </figure>
    </section>
  );
}

function SystemBand({ data }: { data: HomeData }) {
  const { system } = data;
  return (
    <section
      aria-labelledby="home-system"
      className={`${styles.band} mt-16 px-4 py-6 sm:mt-20 sm:px-8 sm:py-8`}
    >
      <Eyebrow>UN System</Eyebrow>
      <div className="mt-2 grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-x-12">
        <div className="lg:col-span-7">
          <SectionTitle
            id="home-system"
            light=" by Sustainable Development Goal"
          >
            {formatBudget(system.expenditure)}
          </SectionTitle>
          <p className="mt-4 max-w-xl text-[0.9375rem] leading-relaxed text-muted-foreground">
            What {system.organizations} organizations, from UNICEF to the World
            Health Organization, report to the UN System Chief Executives Board
            for Coordination (CEB) for {system.year}. Organizations report part
            of their expenditure under no Goal.
          </p>
        </div>
        <ul className="grid gap-2 lg:col-span-5">
          <HomeEntry
            primary
            href="/system/organizations/"
            title="Explore the organizations"
            text="Revenue, expenditure and staff, organization by organization"
          />
          <HomeEntry
            href="/system/contributors/"
            title="Who gives the money"
            text="Member States and other contributors, by type of contribution"
          />
          <HomeEntry
            href="/system/locations/"
            title="Where the money is used"
            text="Expenditure and staff by country and region"
          />
        </ul>
      </div>
      <ul
        className={`${styles.goals} mt-8`}
        aria-label="Expenditure of UN System organizations by Sustainable Development Goal"
      >
        {system.goals.rows.map((goal) => {
          const color = goalColors[goal.number];
          return (
            <li key={goal.number}>
              <Link
                href={`/system/goals/#sdg=${goal.number}`}
                className={styles.goal}
                style={
                  {
                    "--goal": color,
                    "--goal-ink": inkOn(color),
                  } as React.CSSProperties
                }
                aria-label={`Goal ${goal.number}, ${goalShortNames[goal.number]}: ${formatBudget(goal.amount)} expenditure in ${system.goals.year}`}
              >
                <span className={styles.goalNumber}>{goal.number}</span>
                <span className={styles.goalAmount}>
                  {formatBudget(goal.amount)}
                </span>
                <span className={styles.goalName}>
                  {goalShortNames[goal.number]}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
