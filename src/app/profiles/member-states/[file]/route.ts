import { memberStateProfiles } from "@/lib/member-state-profile";

/* One JSON file per Member State for the Member State profile
 * (/profiles/member-states/<ISO3>.json), written at build time (static
 * export). The profile page loads only the file of the chosen State. */

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return [...memberStateProfiles().keys()].map((iso3) => ({
    file: `${iso3}.json`,
  }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  const profile = memberStateProfiles().get(file.replace(/\.json$/, ""));
  if (!profile) throw new Error(`No Member State profile for ${file}`);
  return Response.json(profile);
}
