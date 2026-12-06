"use client";

import bridge from "../../data/secretariat-ceb-bridge-2024.json";
import { Src } from "@/components/sources/Sourced";

const BRIDGE_FILE = "data/secretariat-ceb-bridge-2024.json";

interface BridgeSource {
  symbol: string;
  locator: string;
  page?: number;
  url: string;
}

function formatMillion(amount: number, signed = false) {
  const text = Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  if (!signed) return text;
  return `${amount < 0 ? "−" : "+"}${text}`;
}

function sourcesFrom(sources: readonly BridgeSource[]) {
  return sources
    .map(
      (source) =>
        `${source.symbol}, ${source.locator}${source.page ? `, p. ${source.page}` : ""}`,
    )
    .join("; ");
}

function SourceLinks({ sources }: { sources: readonly BridgeSource[] }) {
  return (
    <span className="text-gray-500">
      {sources.map((source, index) => (
        <span key={`${source.symbol}-${source.locator}`}>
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

/**
 * "How this compares": the 2024 bridge from the CEB Accounts of the
 * Secretariat to the Expenditure total of the Secretariat overview. It is the
 * `secretariat-bridge` embed of the FAQ "secretariat-three-totals".
 *
 * Bars use one scale from zero, so the steps look as small as they are.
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
        </p>
      </div>

      <ol className="space-y-2">
        <li className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_4.5rem] items-center gap-3">
          <span>
            <span className="font-medium text-gray-900">{start.label}</span>
            <span className="block text-xs text-gray-600">
              {start.parts
                .map((part) => `${part.label} ${formatMillion(part.amount)}`)
                .join(" + ")}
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
            from={`${BRIDGE_FILE} start.amount ← ${start.from} · ${sourcesFrom(start.sources)}`}
            className="text-end font-medium text-gray-900 tabular-nums"
          >
            {formatMillion(start.amount)}
          </Src>
        </li>
        {ROWS.map((step) => (
          <li
            key={step.id}
            className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_4.5rem] items-center gap-3"
          >
            <span>
              <span
                className={
                  step.explained ? "text-gray-900" : "font-medium text-gray-900"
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
              from={`${BRIDGE_FILE} steps[id=${step.id}].amount · ${sourcesFrom(step.sources)}`}
              className="text-end text-gray-800 tabular-nums"
            >
              {formatMillion(step.amount, true)}
            </Src>
          </li>
        ))}
        <li className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_4.5rem] items-center gap-3 border-t border-gray-300 pt-2">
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
        Filled bars add to the total; outlined bars take away from it. The
        dashed bar is the part that is not explained yet.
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
                  from={`${BRIDGE_FILE} extrabudgetary.rows[${row.label}]${"from" in row && row.from ? ` ← ${row.from}` : " · A/81/408, table 2"}`}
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
