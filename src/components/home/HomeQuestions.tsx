import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  HandCoins,
  Landmark,
  MapPinned,
  PiggyBank,
  Shapes,
  type LucideIcon,
} from "lucide-react";
import { SectionTitle, areaColor } from "@/components/look";
import { formatBudget } from "@/lib/entities";
import styles from "@/components/look/home.module.css";
import type { HomeData } from "./home-data";

type Question = {
  href: string;
  title: string;
  text: string;
  icon: LucideIcon;
  accent: string;
};

const share = (part: number, whole: number) =>
  `${Math.round((part / whole) * 100)}%`;

/** Common questions, each opening the page that answers it, with one
 * figure where the data gives a plain answer (Results "Start with a
 * question"). */
export function HomeQuestions({ data }: { data: HomeData }) {
  const { system, programmeBudget } = data;
  const revenue = system.revenue;
  const earmarked =
    revenue.byType.find((row) => row.key === "Voluntary earmarked")?.amount ??
    0;
  const fn = (key: string) =>
    system.functions.find((row) => row.key === key)?.amount ?? 0;
  const navy = "#19486a";
  const questions: Question[] = [
    {
      href: "/system/contributors/",
      title: "Who pays for the UN?",
      text: `${share(earmarked, revenue.total)} of the ${formatBudget(revenue.total)} revenue of UN System organizations in ${revenue.year} was given for a set purpose (earmarked)`,
      icon: HandCoins,
      accent: navy,
    },
    {
      href: "/system/functions/",
      title: "What is the money used for?",
      text: `${formatBudget(fn("humanitarian"))} for humanitarian assistance and ${formatBudget(fn("development"))} for development in ${system.year}`,
      icon: Shapes,
      accent: navy,
    },
    {
      href: "/system/locations/",
      title: "Where is the money used?",
      text: "Expenditure and staff by country, region and duty station",
      icon: MapPinned,
      accent: navy,
    },
    {
      // The current page opens on regular-budget expenditure of the latest
      // year: the same figure as this card.
      href: "/secretariat/programme-budget/?view=current",
      title: "How is the regular budget used?",
      text: `${formatBudget(programmeBudget.regular)} regular budget expenditure in ${programmeBudget.year}, by section, office and subprogramme`,
      icon: Landmark,
      accent: areaColor("Effective functioning of the organization"),
    },
    {
      href: "/secretariat/programme-budget/contributors/",
      title: "Who paid on time?",
      text: "Member States that paid their regular budget assessment in full and on time: the honour roll",
      icon: BadgeCheck,
      accent: areaColor("Effective functioning of the organization"),
    },
    {
      href: "/secretariat/trust-funds/",
      title: "How are trust funds used?",
      text: "Money given to the Secretariat for a set purpose, fund by fund",
      icon: PiggyBank,
      accent: areaColor("Effective functioning of the organization"),
    },
  ];
  return (
    <section aria-labelledby="home-questions" className="mt-16 sm:mt-20">
      <SectionTitle id="home-questions" light=" a question">
        Start with
      </SectionTitle>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        {questions.map(({ href, title, text, icon: Icon, accent }) => (
          <li key={href} className="grid">
            <Link
              href={href}
              className={`${styles.card} ${styles.lift} ${styles.shortcut} flex items-start gap-4 p-5`}
              style={{ "--accent": accent } as React.CSSProperties}
            >
              <span className={styles.shortcutIcon} aria-hidden>
                <Icon />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg leading-snug font-bold">
                  {title}
                </span>
                <span className="mt-1 block text-sm leading-snug text-muted-foreground">
                  {text}
                </span>
              </span>
              <ArrowRight aria-hidden className={styles.shortcutArrow} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
