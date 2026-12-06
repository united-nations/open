import type { Metadata } from "next";
import Link from "next/link";
import { FaqBrowser } from "@/components/notes/FaqBrowser";
import { PageBody } from "@/components/PageBody";
import { PageTitle } from "@/components/PageHeading";
import { faqGroups } from "@/lib/notes/public";

export const metadata: Metadata = {
  title: "Questions and answers",
  description:
    "Answers to common questions about the figures on the UN Transparency Portal: which number to use, who is counted, money terms, payments and how to use the data.",
};

export default function FaqPage() {
  return (
    <PageBody className="pt-8 md:pt-10">
      <div className="max-w-3xl">
        <PageTitle className="mb-2">Questions and answers</PageTitle>
        <p className="mb-8 leading-relaxed text-gray-700">
          Short answers to common questions about the figures on this portal.
          Each answer names its sources. For how each dataset is prepared, see{" "}
          <Link href="/about/" className="underline underline-offset-2">
            Sources and methodology
          </Link>
          .
        </p>
        <FaqBrowser groups={faqGroups()} />
      </div>
    </PageBody>
  );
}
