"use client";

import bridge from "../../data/secretariat-ceb-bridge-2024.json";
import { Src } from "@/components/sources/Sourced";
import { fiscalYearFromEnd } from "@/lib/fiscalYears";

const BRIDGE_FILE = "data/secretariat-ceb-bridge-2024.json";

interface BridgeSource {
  symbol: string;
  locator: string;
  /** PDF page (not the printed page number). */
  page?: number;
  url: string;
}

interface Part {
  label: string;
  amount: number;
}

function formatMillion(amount: number, signed = false, digits = 1) {
  const text = Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  if (!signed) return text;
  return `${amount < 0 ? "−" : "+"}${text}`;
}

function sourceText(source: BridgeSource) {
  return `${source.symbol}, ${source.locator}${source.page ? `, PDF p. ${source.page}` : ""}`;
}

function SourceLinks({ sources }: { sources: readonly BridgeSource[] }) {
  return (
    <span className="text-gray-500">
      {sources.map((source, index) => (
        <span key={sourceText(source)}>
          {index > 0 && "; "}
          <a
            href={
              source.page ? `${source.url}#page=${source.page}` : source.url
            }
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
          >
            {source.symbol}
          </a>
          , {source.locator}
          {source.page ? `, PDF p. ${source.page}` : ""}
        </span>
      ))}
    </span>
  );
}

const GRID =
  "grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_4.5rem] items-center gap-3";

/** Accounts minus Expenditure: what the steps must explain. */
const GAP = bridge.end.amount - bridge.start.amount;
const STEP_SUM = bridge.steps.reduce((sum, step) => sum + step.amount, 0);
if (Math.abs(STEP_SUM - GAP) > 0.1)
  throw new Error(
    `${BRIDGE_FILE}: the steps add to ${STEP_SUM}, but the gap is ${GAP}`,
  );

function partsText(parts: readonly Part[]) {
  return parts
    .map((part) => `${part.label} ${formatMillion(part.amount, true)}`)
    .join("; ");
}

/** A bar for a signed amount on a scale with zero in the middle. */
function SignedBar({
  amount,
  largest,
  explained,
}: {
  amount: number;
  largest: number;
  explained: boolean;
}) {
  const width = (Math.abs(amount) / largest) * 50;
  return (
    <span aria-hidden="true" className="relative h-3">
      <span className="absolute top-0 left-1/2 h-3 w-px bg-gray-400" />
      <span
        className={`absolute top-0 h-3 rounded-sm ${
          explained
            ? amount < 0
              ? "bg-gray-500"
              : "bg-gray-400"
            : "border border-dashed border-gray-600"
        }`}
        style={{
          left: `${amount < 0 ? 50 - width : 50}%`,
          // One pixel at least, so that a very small step is still there.
          width: `max(1px, ${width}%)`,
        }}
      />
    </span>
  );
}

/**
 * "How this compares": the 2024 gap between the CEB Accounts of the
 * Secretariat and the Expenditure total of the Secretariat overview, and the
 * steps that explain it. It is the `secretariat-bridge` embed of the FAQ
 * "secretariat-three-totals".
 *
 * All step bars use one scale, so the unexplained remainder looks as small
 * as it is. The dashed style means "not explained yet" and is used for
 * nothing else.
 */
export default function SecretariatFigureBridge() {
  const { start, end, year, unit } = bridge;
  const totalMax = Math.max(start.amount, end.amount);
  const stepMax = Math.max(
    ...bridge.steps.map((step) => Math.abs(step.amount)),
  );

  return (
    <section
      aria-labelledby="secretariat-bridge-title"
      className="mt-3 space-y-4 text-sm"
    >
      <div>
        <h4 id="secretariat-bridge-title" className="font-medium text-gray-900">
          Accounts and Expenditure, {year}
        </h4>
        <p className="text-gray-600">
          {unit}. For {year} only, the latest year with all inputs. Peacekeeping
          is the fiscal year {fiscalYearFromEnd(year).label}.
        </p>
      </div>

      <ol className="space-y-2">
        <li className={GRID}>
          <span>
            <span className="font-medium text-gray-900">{start.label}</span>
            <span className="block text-xs text-gray-600">
              {start.parts
                .map(
                  (part) =>
                    `${part.label} ${formatMillion(part.amount, false, 2)}`,
                )
                .join(" + ")}
            </span>
          </span>
          <span aria-hidden="true" className="h-3">
            <span
              className="block h-3 rounded-sm bg-gray-500"
              style={{ width: `${(start.amount / totalMax) * 100}%` }}
            />
          </span>
          <Src
            kind="data"
            from={`${BRIDGE_FILE} start.amount ← ${start.from} · ${start.sources.map(sourceText).join("; ")}`}
            className="text-end font-medium text-gray-900 tabular-nums"
          >
            {formatMillion(start.amount)}
          </Src>
        </li>
        <li className={GRID}>
          <span>
            <span className="font-medium text-gray-900">{end.label}</span>
            <span className="block text-xs text-gray-600">{end.detail}</span>
          </span>
          <span aria-hidden="true" className="h-3">
            <span
              className="block h-3 rounded-sm bg-gray-700"
              style={{ width: `${(end.amount / totalMax) * 100}%` }}
            />
          </span>
          <Src
            kind="data"
            from={`${BRIDGE_FILE} end.amount ← ${end.from}`}
            className="text-end font-medium text-gray-900 tabular-nums"
          >
            {formatMillion(end.amount)}
          </Src>
        </li>
        <li className={`${GRID} border-t border-gray-300 pt-2`}>
          <span className="font-medium text-gray-900">
            Gap: Expenditure less Accounts
          </span>
          <span />
          <span className="text-end font-medium text-gray-900 tabular-nums">
            {formatMillion(GAP, true)}
          </span>
        </li>
      </ol>

      <div>
        <h4 className="font-medium text-gray-900">What explains the gap</h4>
        <p className="text-xs text-gray-600">
          Bars to the right add to the Accounts; bars to the left take away from
          them. All bars use one scale. The dashed bar is the part that is not
          explained yet.
        </p>
      </div>
      <ol className="space-y-2">
        {bridge.steps.map((step) => (
          <li key={step.id} className={GRID}>
            <span>
              <span
                className={
                  step.explained ? "text-gray-900" : "font-medium text-gray-900"
                }
              >
                {step.label}
              </span>
              <span className="block text-xs text-gray-600">
                {step.detail}
                {"parts" in step && step.parts
                  ? ` ${partsText(step.parts)}.`
                  : ""}{" "}
                <SourceLinks sources={step.sources} />
              </span>
            </span>
            <SignedBar
              amount={step.amount}
              largest={stepMax}
              explained={step.explained}
            />
            <Src
              kind="data"
              from={`${BRIDGE_FILE} steps[id=${step.id}].amount · ${step.sources.map(sourceText).join("; ")}`}
              className="text-end text-gray-800 tabular-nums"
            >
              {formatMillion(step.amount, true)}
            </Src>
          </li>
        ))}
        <li className={`${GRID} border-t border-gray-300 pt-2`}>
          <span className="font-medium text-gray-900">
            Sum of the steps (the gap)
          </span>
          <span />
          <span className="text-end font-medium text-gray-900 tabular-nums">
            {formatMillion(STEP_SUM, true)}
          </span>
        </li>
      </ol>
    </section>
  );
}
