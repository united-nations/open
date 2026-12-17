"use client";

/**
 * A short message for a link whose value (a contributor, an organization)
 * is not in the data. Styled like YearNotice.
 */
export function UnknownValueNotice({
  message,
  actionLabel = "Dismiss",
  onDismiss,
}: {
  message: string;
  actionLabel?: string;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700"
    >
      <p>{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        className="rounded-full bg-white px-3 py-1 font-medium text-un-blue-text ring-1 ring-gray-300 hover:ring-un-blue focus-visible:outline-2 focus-visible:outline-un-blue"
      >
        {actionLabel}
      </button>
    </div>
  );
}
