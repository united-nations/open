/** The URL of the shared programme page on this site
 * (`/programme/?entity=&sp=`; see src/components/look/PROGRAMME-README.md). */
export function programmeHref(programme: { entity: string; sp?: string }) {
  const params = new URLSearchParams(
    programme.sp
      ? { entity: programme.entity, sp: programme.sp }
      : { entity: programme.entity },
  );
  return `/programme/?${params}`;
}
