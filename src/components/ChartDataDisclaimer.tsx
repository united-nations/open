import Link from "next/link";

/**
 * The box at the very bottom of every data page, below Related pages
 * (`order-last` in the SectionChrome column).
 */
export function ChartDataDisclaimer() {
  return (
    <div className="order-last mx-auto w-full max-w-6xl px-6 pb-12 md:px-12 lg:px-16">
      <aside
        aria-label="Data disclaimer"
        className="max-w-3xl rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm leading-relaxed text-muted-foreground"
      >
        Figures on this website are compiled from published sources and can
        contain errors. For official figures, check the original source.{" "}
        <Link
          href="/about/#disclaimer"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Read the full disclaimer
        </Link>
      </aside>
    </div>
  );
}
