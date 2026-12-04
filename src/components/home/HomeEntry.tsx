import Link from "next/link";
import { ArrowRight } from "lucide-react";
import styles from "@/components/look/home.module.css";

/** A large call to action (Results HomeEntry): a title, one line of text
 * and an arrow. The primary one is solid ink. */
export function HomeEntry({
  href,
  title,
  text,
  primary = false,
}: {
  href: string;
  title: string;
  text: string;
  primary?: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        className={styles.entry}
        data-primary={primary || undefined}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] leading-snug font-semibold">
            {title}
          </span>
          <span
            className={`block text-sm leading-snug [text-wrap:pretty] ${primary ? "text-white/80" : "text-muted-foreground"}`}
          >
            {text}
          </span>
        </span>
        <ArrowRight aria-hidden />
      </Link>
    </li>
  );
}
