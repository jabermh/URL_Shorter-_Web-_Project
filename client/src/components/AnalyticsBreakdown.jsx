export default function AnalyticsBreakdown({ title, rows = [] }) {
  const maxClicks = Math.max(...rows.map((row) => Number(row.clicks) || 0), 1);

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
      <h3 className="font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--muted)]">No click data yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((row) => (
            <li key={row.label} className="space-y-1">
              <div className="flex justify-between gap-3 text-sm">
                <span className="truncate">{row.label || "Unknown"}</span>
                <span className="shrink-0 text-[var(--muted)]">
                  {Number(row.clicks) || 0}
                </span>
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-[var(--hover)]"
                aria-label={`${row.label || "Unknown"} click share`}
              >
                <div
                  className="h-full rounded-full bg-blue-500"
                  style={{
                    width: `${Math.max(
                      3,
                      ((Number(row.clicks) || 0) / maxClicks) * 100
                    )}%`,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
