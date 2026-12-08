import { useEffect, useState } from "react";
import { loadYearData } from "@/lib/data";

/**
 * Every file of a yearly dataset, keyed by its file year. Panels use them
 * for trends and for the years in which their item has figures. A failed
 * file is an error of the panel, not a gap.
 */
export function useYearFiles<T>(dataset: string, keys: readonly number[]) {
  const request = `${dataset}:${keys.join(",")}`;
  const [result, setResult] = useState<{
    request: string;
    files?: { key: number; data: T }[];
    error?: string;
  } | null>(null);
  useEffect(() => {
    let active = true;
    const [name, list] = request.split(":");
    Promise.all(
      (list ? list.split(",").map(Number) : []).map((key) =>
        loadYearData<T>(name, key).then((data) => ({ key, data })),
      ),
    ).then(
      (files) => {
        if (active) setResult({ request, files });
      },
      (reason: unknown) => {
        if (active)
          setResult({
            request,
            error:
              reason instanceof Error
                ? reason.message
                : `Failed to load ${name}.`,
          });
      },
    );
    return () => {
      active = false;
    };
  }, [request]);
  const current = result?.request === request ? result : null;
  return { files: current?.files ?? null, error: current?.error ?? null };
}
