"use client";

import { useEffect, useState } from "react";
import {
  loadPrintedDifferences,
  type PrintedDifferences,
} from "@/lib/cebPrintedDifferences";

/** Loads the reviewed printed-report differences once; null until loaded. */
export function usePrintedDifferences(): PrintedDifferences | null {
  const [data, setData] = useState<PrintedDifferences | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let active = true;
    loadPrintedDifferences().then(
      (value) => {
        if (active) setData(value);
      },
      (reason: unknown) => {
        if (active) setError(reason);
      },
    );
    return () => {
      active = false;
    };
  }, []);
  // Fail loudly: the notes disclose conflicts with the printed reports.
  if (error) throw error;
  return data;
}

/** Plain grey notes under a figure; nothing when there is no note. */
export function PrintedDifferenceNotes({ notes }: { notes: string[] }) {
  if (!notes.length) return null;
  return (
    <div className="mt-1 space-y-1">
      {notes.map((note) => (
        <p key={note} className="text-xs text-gray-500">
          {note}
        </p>
      ))}
    </div>
  );
}
