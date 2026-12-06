"use client";

/**
 * Provenance overlay (a developer tool, not visitor content). Loaded only
 * with ?sources=1 by SourceOverlayLoader, in its own chunk.
 *
 * Marked elements (srcAttrs / partsAttrs) get an outline in the colour of
 * their kind; unmarked text in `root` gets a dashed grey box. Hover shows the
 * source. An aggregate (data-src-parts) lists its parts with value, label and
 * citation, their sum and the check against the total. Click on an aggregate,
 * or Alt+click on anything, pins the card; Escape closes it.
 *
 * Open UN keeps the reference copy (D9); sister sites copy it.
 */

import { useEffect, useMemo, useState } from "react";
import cebSource from "../../../public/data/ceb-source.json";
import { SRC_KINDS, type SrcKind } from "@/lib/sources/attrs";
import { CEB_DATA_URL } from "@/lib/sources/cebSrc";
import {
  checkParts,
  readParts,
  type Aggregate,
  type PartsUnit,
} from "@/lib/sources/parts";

const STYLE = `
html[data-sources] [data-src-kind]{outline:2px solid var(--src-c);outline-offset:1px;cursor:help}
html[data-sources] [data-src-parts]{outline-style:double;outline-width:3px}
.src-box{position:fixed;z-index:2147483644;border:1px dashed #9a9a9a;pointer-events:none}
${(Object.keys(SRC_KINDS) as SrcKind[])
  .map(
    (k) =>
      `html[data-sources] [data-src-kind="${k}"]{--src-c:${SRC_KINDS[k].color}}`,
  )
  .join("\n")}
.src-card{position:fixed;z-index:2147483646;max-width:440px;max-height:70vh;overflow:auto;background:#fff;color:#111;border:1px solid #d0d0d0;border-radius:6px;box-shadow:0 6px 24px rgba(0,0,0,.18);padding:10px 12px;font:13px/1.4 system-ui,sans-serif;pointer-events:none}
.src-card[data-pinned]{pointer-events:auto}
.src-card b{display:block;margin-bottom:2px}
.src-card code{font-size:12px;word-break:break-word;background:#f4f4f4;padding:1px 3px;border-radius:3px}
.src-card table{width:100%;border-collapse:collapse;margin-top:6px;font-size:12px}
.src-card td{border-top:1px solid #eee;padding:3px 4px;vertical-align:top}
.src-card td.v{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.src-card .f{color:#555;font-size:11px;word-break:break-word}
.src-card .ok{color:#1b7f3b;font-weight:600}
.src-card .bad{color:#b00020;font-weight:600}
.src-legend{position:fixed;right:12px;bottom:12px;z-index:2147483645;background:#fff;color:#111;border:1px solid #d0d0d0;border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,.15);padding:8px 10px;font:12px/1.5 system-ui,sans-serif}
.src-legend span{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:-1px}
`;

type Card = { x: number; y: number; el: Element; pinned: boolean };
type Box = { top: number; left: number; width: number; height: number };

const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "TEMPLATE"]);
const IGNORE = "[data-src-kind],[data-src-ignore],.src-card,.src-legend";

/**
 * Finds parents of unmarked visible text inside `root`. It does not change the
 * DOM (attribute writes during streaming hydration cause hydration errors).
 */
function findUnmarked(root: Element) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parents = new Set<Element>();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent || n.textContent.trim().length < 2) continue;
    const parent = n.parentElement;
    if (!parent || SKIP.has(parent.tagName.toUpperCase())) continue;
    if (parent.closest("svg") || parent.closest(IGNORE)) continue;
    parents.add(parent);
  }
  return parents;
}

function formatValue(value: number, unit: PartsUnit) {
  const number = value.toLocaleString("en-US", {
    maximumFractionDigits: unit === "USD" || unit === "CHF" ? 2 : 0,
  });
  return unit === "USD" || unit === "CHF" ? `${unit} ${number}` : number;
}

const cebFiles = new Map(cebSource.files.map((file) => [file.url, file]));

function DatasetLine({ url }: { url?: string }) {
  if (!url?.startsWith(CEB_DATA_URL)) return null;
  const file = cebFiles.get(url);
  if (!file) {
    return <div className="bad">CEB file {url} is not in ceb-source.json</div>;
  }
  return (
    <div className="f">
      Dataset {file.file} · retrieved {cebSource.retrievedAt} ·{" "}
      {file.rows.toLocaleString("en-US")} rows · sha256{" "}
      {file.sha256.slice(0, 12)}…
    </div>
  );
}

function PartsCard({ id, aggregate }: { id: string; aggregate: Aggregate }) {
  const check = checkParts(aggregate);
  const datasets = [
    ...new Set(
      aggregate.parts
        .map((part) => part.url)
        .filter((url) => url?.startsWith(CEB_DATA_URL)),
    ),
  ];
  return (
    <>
      <div>
        Aggregate: <strong>{aggregate.label}</strong>
      </div>
      <div>
        Total {formatValue(aggregate.total, aggregate.unit)} ·{" "}
        {aggregate.parts.length} parts
      </div>
      <div className={check.ok ? "ok" : "bad"}>
        {check.ok
          ? "Parts sum to the total"
          : aggregate.parts.length
            ? `Parts sum to ${formatValue(check.sum, aggregate.unit)}: difference ${formatValue(check.difference, aggregate.unit)}`
            : "No parts with an amount"}
      </div>
      {aggregate.note ? <div className="f">{aggregate.note}</div> : null}
      {datasets.map((url) => (
        <DatasetLine key={url} url={url} />
      ))}
      <table>
        <tbody>
          {aggregate.parts.map((part, index) => (
            <tr key={index}>
              <td>
                {part.label}
                <div className="f">
                  {part.url && !part.url.startsWith(CEB_DATA_URL) ? (
                    <a href={part.url} target="_blank" rel="noreferrer">
                      {part.from}
                    </a>
                  ) : (
                    part.from
                  )}
                  {part.note ? ` · ${part.note}` : ""}
                </div>
              </td>
              <td className="v">{formatValue(part.value, aggregate.unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {aggregate.references?.length ? (
        <>
          <div style={{ marginTop: 6 }}>Evidence without an amount</div>
          <ul style={{ margin: 0, paddingLeft: 16 }}>
            {aggregate.references.map((reference, index) => (
              <li key={index} className="f">
                {reference.label}:{" "}
                {reference.url ? (
                  <a href={reference.url} target="_blank" rel="noreferrer">
                    {reference.from}
                  </a>
                ) : (
                  reference.from
                )}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className="f" style={{ marginTop: 6 }}>
        <code>{id}</code>
      </div>
    </>
  );
}

function CardBody({ el }: { el: Element }) {
  const kind = el.getAttribute("data-src-kind") as SrcKind | null;
  const partsId = el.getAttribute("data-src-parts");
  const aggregate = useMemo(() => {
    if (!partsId) return undefined;
    const found = readParts(partsId);
    if (!found) {
      throw new Error(
        `Sources overlay: data-src-parts="${partsId}" has no registered parts`,
      );
    }
    const check = checkParts(found);
    if (!check.ok) {
      console.error(
        `Sources overlay: parts of ${partsId} do not sum to the total`,
        { total: found.total, sum: check.sum, difference: check.difference },
      );
    }
    return found;
  }, [partsId]);
  if (!kind) {
    return (
      <>
        <b>Source not marked</b>
        <div>Nobody has marked this text yet. Mark it with srcAttrs().</div>
      </>
    );
  }
  const meta = SRC_KINDS[kind];
  const from = el.getAttribute("data-src-from");
  const note = el.getAttribute("data-src-note");
  return (
    <>
      <b>
        {meta.label} — {meta.meaning}
      </b>
      {from ? (
        <div>
          From <code>{from}</code>
        </div>
      ) : null}
      {note ? <div>{note}</div> : null}
      {aggregate && partsId ? (
        <PartsCard id={partsId} aggregate={aggregate} />
      ) : null}
    </>
  );
}

/**
 * Mount through SourceOverlayLoader. `root` is the CSS selector of the area
 * to check for unmarked text (default: main).
 */
export function SourceOverlay({ root = "main" }: { root?: string }) {
  const [card, setCard] = useState<Card | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [boxes, setBoxes] = useState<Box[]>([]);

  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-sources", "");
    let timer = 0;
    let frame = 0;
    let unmarked = new Set<Element>();
    const layout = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const next: Box[] = [];
        unmarked.forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.bottom < 0 || r.top > window.innerHeight)
            return;
          next.push({
            top: r.top - 1,
            left: r.left - 1,
            width: r.width + 2,
            height: r.height + 2,
          });
        });
        setBoxes(next);
      });
    };
    const recount = () => {
      const area = document.querySelector(root) ?? document.body;
      const next: Record<string, number> = {};
      area.querySelectorAll("[data-src-kind]").forEach((el) => {
        const k = el.getAttribute("data-src-kind")!;
        next[k] = (next[k] ?? 0) + 1;
      });
      next.parts = area.querySelectorAll("[data-src-parts]").length;
      unmarked = findUnmarked(area);
      next.unmarked = unmarked.size;
      setCounts(next);
      layout();
    };
    // Wait until streamed parts have hydrated.
    timer = window.setTimeout(recount, 600);
    window.addEventListener("scroll", layout, { passive: true, capture: true });
    window.addEventListener("resize", layout);
    const observer = new MutationObserver((records) => {
      if (records.every((r) => r.type === "attributes")) return;
      if (
        records.every((r) =>
          (r.target as Element).closest?.(".src-card,.src-legend"),
        )
      )
        return;
      window.clearTimeout(timer);
      timer = window.setTimeout(recount, 300);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    const find = (start: Element | null) => {
      for (let el = start; el; el = el.parentElement) {
        if (el.hasAttribute("data-src-kind") || unmarked.has(el)) return el;
      }
      return null;
    };
    const over = (event: MouseEvent) => {
      if ((event.target as Element).closest?.(".src-card")) return;
      const target = find(event.target as Element | null);
      setCard((prev) => {
        if (prev?.pinned) return prev;
        return target
          ? { x: event.clientX, y: event.clientY, el: target, pinned: false }
          : null;
      });
    };
    const click = (event: MouseEvent) => {
      if ((event.target as Element).closest(".src-card")) return;
      const target = find(event.target as Element | null);
      const aggregate = target?.hasAttribute("data-src-parts");
      // Alt+click pins any card. A plain click pins an aggregate and still
      // reaches the page, so links and tiles keep working.
      if (event.altKey) event.preventDefault();
      else if (!aggregate) {
        setCard((prev) => (prev?.pinned ? null : prev));
        return;
      }
      setCard(
        target
          ? { x: event.clientX, y: event.clientY, el: target, pinned: true }
          : null,
      );
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCard(null);
    };
    document.addEventListener("mouseover", over);
    document.addEventListener("click", click, true);
    document.addEventListener("keydown", key);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", layout, { capture: true });
      window.removeEventListener("resize", layout);
      document.removeEventListener("mouseover", over);
      document.removeEventListener("click", click, true);
      document.removeEventListener("keydown", key);
      html.removeAttribute("data-sources");
    };
  }, [root]);

  const left = card ? Math.max(8, Math.min(card.x + 14, window.innerWidth - 460)) : 0;
  const top = card
    ? Math.max(8, Math.min(card.y + 14, window.innerHeight * 0.3))
    : 0;
  const color = card
    ? (SRC_KINDS[card.el.getAttribute("data-src-kind") as SrcKind]?.color ??
      "#777")
    : "";
  return (
    <>
      <style>{STYLE}</style>
      {boxes.map((b, i) => (
        <div key={i} className="src-box" style={b} aria-hidden="true" />
      ))}
      <div
        className="src-legend"
        data-src-ignore=""
        aria-label="Sources overlay legend"
      >
        {(Object.keys(SRC_KINDS) as SrcKind[]).map((k) => (
          <div key={k}>
            <span style={{ background: SRC_KINDS[k].color }} />
            {SRC_KINDS[k].label} · {counts[k] ?? 0}
          </div>
        ))}
        <div>
          <span style={{ border: `3px double ${SRC_KINDS.data.color}` }} />
          Aggregates · {counts.parts ?? 0}
        </div>
        <div>
          <span style={{ border: "1px dashed #777" }} />
          Not marked · {counts.unmarked ?? 0}
        </div>
        <div style={{ color: "#666" }}>
          Hover to see a source. Click an aggregate (or Alt+click) to pin.
        </div>
      </div>
      {card ? (
        <div
          className="src-card"
          data-pinned={card.pinned ? "" : undefined}
          style={{ left, top, borderTop: `3px solid ${color}` }}
          role="tooltip"
        >
          <CardBody el={card.el} />
        </div>
      ) : null}
    </>
  );
}
