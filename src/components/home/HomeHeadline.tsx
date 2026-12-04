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
  longMoney,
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
/** One gap between the sections of the home page. */
const SECTION_GAP = "mt-16 sm:mt-20";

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
      {/* The Results hero grid: lead, figures and the primary ways in on
          the left (4 columns), the photo mosaic on the right (8). */}
      <div className="mt-6 grid gap-8 sm:gap-10 lg:mt-12 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-0">
        <p className={`${styles.lead} max-w-xl lg:col-span-4`}>
          Revenue, expenditure and staff of the organizations of the UN System,
          and the budgets of the UN Secretariat, year by year, from the
          official reports.
        </p>
        <div className="max-w-md lg:col-span-4 lg:col-start-1 lg:row-start-2 lg:mt-6">
          <dl className="grid gap-4 border-t pt-5 sm:grid-cols-3 lg:grid-cols-1 lg:content-start">
            <Figure amount={system.expenditure}>
              expenditure of {system.organizations} UN System organizations
              in {system.year}
            </Figure>
            <Figure amount={secretariat.expenditure}>
              expenditure of the UN Secretariat in {secretariat.year}, from
              all funding sources (annual report data)
            </Figure>
            <Figure count={system.memberStates.count}>
              {system.memberStates.count === system.memberStates.of
                ? "Member States (all of them)"
                : `of the ${system.memberStates.of} Member States`}{" "}
              appear in the {system.memberStates.year} revenue of UN System
              organizations: assessed and voluntary contributions and other
              revenue
            </Figure>
          </dl>
          <TwoFiguresNote data={data} className="mt-5" />
          <ul className="mt-6 grid gap-2">
            <HomeEntry
              primary
              href="/secretariat/"
              title="Explore the Secretariat"
              text="Offices and missions by priority area, and how this changes over time"
            />
          </ul>
        </div>
        <Mosaic data={data} />
      </div>
    </section>
  );
}

/** The nine priority areas as photo tiles with the Secretariat's
 * expenditure (annual report data). The Overview has no link to one area,
 * so every tile opens it. */
function Mosaic({ data }: { data: HomeData }) {
  const { secretariat } = data;
  return (
    <figure className="lg:col-span-8 lg:col-start-5 lg:row-span-2 lg:row-start-1">
      <p className="mb-3 text-[0.8125rem] leading-snug text-muted-foreground">
        <span className="font-semibold text-foreground">
          UN Secretariat expenditure {secretariat.year} by priority area
        </span>{" "}
        · annual report data
      </p>
      <ul
        className={styles.mosaic}
        aria-label={`Expenditure of the UN Secretariat in ${secretariat.year} by priority area (annual report data)`}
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
              loading="eager"
              decoding="async"
            />
            <span className={styles.tileShade} aria-hidden />
            <span className={styles.tileCredit} aria-hidden>
              {area.photo.credit}
            </span>
            <Link
              href="/secretariat/"
              className={styles.tileLink}
              title={area.name}
              aria-label={`${area.name}: ${formatBudget(area.amount)} expenditure in ${secretariat.year} (annual report data). Photo: ${area.photo.caption} ${area.photo.credit}`}
            >
              <span className={styles.tileName}>{area.shortName}</span>
              <span className={styles.tileCount}>
                <b>{formatBudget(area.amount)}</b> in {secretariat.year}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <figcaption className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Expenditure {secretariat.year} by priority area, from the
        Secretary-General’s annual report data; the programme budget page has
        another scope. Photos:{" "}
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
  );
}

function SecretariatBand({ data }: { data: HomeData }) {
  const { secretariat } = data;
  return (
    <section
      aria-labelledby="home-secretariat"
      className={`${SECTION_GAP} grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-x-12`}
    >
      <div className="lg:col-span-7">
        <Eyebrow>UN Secretariat</Eyebrow>
        <SectionTitle
          id="home-secretariat"
          className="mt-2"
          light=" in nine priority areas"
        >
          {longMoney(formatBudget(secretariat.expenditure))}
        </SectionTitle>
        <p className="mt-4 max-w-xl text-[0.9375rem] leading-relaxed text-muted-foreground">
          The Secretariat’s departments, offices, peacekeeping operations and
          political missions, by the priority areas of the Organization. Its
          expenditure in {secretariat.year}, from the regular budget,
          peacekeeping assessments and voluntary contributions (annual report
          data).
        </p>
      </div>
      <ul className="grid auto-rows-fr gap-2 lg:col-span-5">
        <HomeEntry
          primary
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
    </section>
  );
}

function SystemBand({ data }: { data: HomeData }) {
  const { system } = data;
  return (
    <section
      aria-labelledby="home-system"
      className={`${styles.band} ${SECTION_GAP} px-4 py-6 sm:px-8 sm:py-8`}
    >
      <Eyebrow>UN System</Eyebrow>
      <div className="mt-2 grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-x-12">
        <div className="lg:col-span-7">
          <SectionTitle
            id="home-system"
            light=" by Sustainable Development Goal"
          >
            {longMoney(formatBudget(system.expenditure))}
          </SectionTitle>
          <p className="mt-4 max-w-xl text-[0.9375rem] leading-relaxed text-muted-foreground">
            What {system.organizations} organizations, from UNICEF to the World
            Health Organization, report to the UN System Chief Executives Board
            for Coordination (CEB) for {system.year}. Organizations report part
            of their expenditure under no Goal.
          </p>
        </div>
        <ul className="grid auto-rows-fr gap-2 lg:col-span-5">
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
