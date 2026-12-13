import { LegacyDownloads } from "@/components/LegacyDownloads";

export function PublicTeaser() {
  return (
    <div className="mx-auto max-w-6xl px-6 pt-12 pb-12 md:px-12 md:pt-20 lg:px-16">
      <section
        aria-labelledby="teaser-heading"
        className="max-w-3xl border-l-4 border-un-blue pl-6 md:pl-8"
      >
        <p className="mb-4 text-sm font-medium tracking-wide text-un-blue">
          Launching December 2026
        </p>
        <h1
          id="teaser-heading"
          className="text-4xl font-bold tracking-tight text-gray-900 md:text-5xl"
        >
          A new window into UN financing.
        </h1>
        <p className="mt-6 text-lg leading-8 text-gray-700">
          We are preparing Open UN to make financial information across the UN
          System and UN Secretariat easier to explore and understand.
        </p>
        <p className="mt-4 text-base leading-7 text-gray-700">
          The new portal will launch in December 2026. In the meantime, datasets
          from the previous portal remain available to download below.
        </p>
      </section>
      <LegacyDownloads className="mt-14" title="Download existing datasets" />
    </div>
  );
}
