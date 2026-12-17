"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useCarriedQuery } from "@/lib/globalYear";
import { withCarried } from "@/lib/yearParam";

/** A link to another data page that keeps the year and stage the reader set. */
export function YearLink({
  href,
  ...props
}: ComponentProps<typeof Link> & { href: string }) {
  const carried = useCarriedQuery();
  return <Link href={withCarried(href, carried)} {...props} />;
}
