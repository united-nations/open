/** Retrieval date of the UNINFO API data, for the UNINFO source credit. */
import uninfoSource from "../../public/data/uninfo-source.json";

const date = uninfoSource.retrievedAt.slice(0, 10);

export const UNINFO_RETRIEVED = {
  date,
  label: new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`)),
};
