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

/** Each step with the running total before and after it. */
const ROWS = bridge.steps.map((step, index) => {
  const from =
    bridge.start.amount +
    bridge.steps.slice(0, index).reduce((sum, item) => sum + item.amount, 0);
  return { ...step, from, to: from + step.amount };
});

const GRID =
  "grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_4.5rem] items-center gap-3";

/**
 * The parts of the unexplained step. On the main scale they are about one
 * pixel wide, so they get their own scale, and the text says so.
 */
function UnexplainedParts({ parts }: { parts: readonly Part[] }) {
  const gross = parts.reduce((sum, part) => sum + Math.abs(part.amount), 0);
  const largest = Math.max(...parts.map((part) => Math.abs(part.amount)));
  return (
    <div className="mt-2 rounded-sm border border-dashed border-gray-500 p-2">
      <p className="text-xs text-gray-700">
        Not explained, gross:{" "}
        <Src
          kind="data"
          from={`${BRIDGE_FILE} steps[id=not-explained].parts (sum of absolute amounts)`}
          className="font-medium tabular-nums"
        >
          {formatMillion(gross)}
        </Src>
        . Bars in this box use their own scale: the longest is{" "}
        {formatMillion(largest)}.
      </p>
      <ul className="mt-2 space-y-1">
        {parts.map((part) => (
          <li key={part.label} className={`${GRID} text-xs`}>
            <span className="text-gray-700">{part.label}</span>
            <span aria-hidden="true" className="relative h-2">
              <span
                className="absolute top-0 h-2 rounded-sm border border-dashed border-gray-600"
                style={{
                  // Zero is in the middle: negative parts go left.
                  left: `${part.amount < 0 ? 50 - (Math.abs(part.amount) / largest) * 50 : 50}%`,
                  width: `${(Math.abs(part.amount) / largest) * 50}%`,
                }}
              />
            </span>
            <Src
              kind="data"
              from={`${BRIDGE_FILE} steps[id=not-explained].parts[${part.label}]`}
              className="text-end text-gray-800 tabular-nums"
            >
              {formatMillion(part.amount, true)}
            </Src>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * "How this compares": the 2024 bridge from the CEB Accounts of the
 * Secretariat to the Expenditure total of the Secretariat overview. It is the
 * `secretariat-bridge` embed of the FAQ "secretariat-three-totals".
 *
 * Bars use one scale from zero, so the steps look as small as they are. The
 * dashed style means "not explained yet" and is used for nothing else.
 */
export default function SecretariatFigureBridge() {
  const { start, end, extrabudgetary, year, unit } = bridge;
  const max = Math.max(start.amount, end.amount);
  const scale = (amount: number) => `${(amount / max) * 100}%`;

  return (
    <section
      aria-labelledby="secretariat-bridge-title"
      className="mt-3 space-y-3 text-sm"
    >
      <div>
        <h4 id="secretariat-bridge-title" className="font-medium text-gray-900">
          How this compares: {year}
        </h4>
        <p className="text-gray-600">
          From the Accounts (CEB) to Expenditure (Secretariat overview). {unit}.
          The bridge is for {year} only, the latest year with all inputs.
          Peacekeeping is the fiscal year {fiscalYearFromEnd(year).label}.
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
                .join(" + ")}{" "}
              = {formatMillion(start.amount, false, 2)}, shown rounded.
            </span>
          </span>
          <span aria-hidden="true" className="h-3">
            <span
              className="block h-3 rounded-sm bg-gray-500"
              style={{ width: scale(start.amount) }}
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
        {ROWS.map((step) => (
          <li key={step.id}>
            <div className={GRID}>
              <span>
                <span
                  className={
                    step.explained
                      ? "text-gray-900"
                      : "font-medium text-gray-900"
                  }
                >
                  {step.label}
                </span>
                <span className="block text-xs text-gray-600">
                  {step.detail} <SourceLinks sources={step.sources} />
                </span>
              </span>
              <span aria-hidden="true" className="relative h-3">
                <span
                  className={`absolute top-0 h-3 rounded-sm ${
                    step.explained
                      ? step.amount < 0
                        ? "border border-gray-600"
                        : "bg-gray-400"
                      : "border border-dashed border-gray-600"
                  }`}
                  style={{
                    left: scale(Math.min(step.from, step.to)),
                    width: `max(2px, ${scale(Math.abs(step.amount))})`,
                  }}
                />
              </span>
              <Src
                kind="data"
                from={`${BRIDGE_FILE} steps[id=${step.id}].amount · ${step.sources.map(sourceText).join("; ")}`}
                className="text-end text-gray-800 tabular-nums"
              >
                {formatMillion(step.amount, true)}
              </Src>
            </div>
            {"parts" in step && step.parts && (
              <UnexplainedParts parts={step.parts} />
            )}
          </li>
        ))}
        <li className={`${GRID} border-t border-gray-300 pt-2`}>
          <span>
            <span className="font-medium text-gray-900">{end.label}</span>
            <span className="block text-xs text-gray-600">{end.detail}</span>
          </span>
          <span aria-hidden="true" className="h-3">
            <span
              className="block h-3 rounded-sm bg-gray-700"
              style={{ width: scale(end.amount) }}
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
      </ol>
      <p className="text-xs text-gray-600">
        Filled bars add to the total; outlined bars take away from it. Dashed
        bars are differences that are not explained yet.
      </p>

      <div>
        <h4 className="font-medium text-gray-900">{extrabudgetary.label}</h4>
        <dl className="mt-1 space-y-1">
          {extrabudgetary.rows.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-[minmax(0,1fr)_4.5rem] gap-3"
            >
              <dt>
                <span className="text-gray-900">{row.label}</span>
                <span className="block text-xs text-gray-600">
                  {row.detail}
                </span>
              </dt>
              <dd className="text-end text-gray-800 tabular-nums">
                <Src
                  kind="data"
                  from={`${BRIDGE_FILE} extrabudgetary.rows[${row.label}] ← ${row.from}`}
                >
                  {formatMillion(row.amount)}
                </Src>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
