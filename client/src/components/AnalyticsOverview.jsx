import { useEffect, useState } from "react";
import API_BASE from "../api/api";
import AnalyticsBreakdown from "./AnalyticsBreakdown";

export default function AnalyticsOverview() {
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadAnalytics = async () => {
      try {
        const response = await fetch(`${API_BASE}/user/analytics`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        });
        const body = await response.json();
        if (!response.ok || !body.success) {
          throw new Error(body.error || "Analytics are unavailable");
        }
        if (active) {
          setAnalytics(body.data);
          setError("");
        }
      } catch (loadError) {
        console.error("Analytics request failed:", loadError);
        if (active) setError("Analytics could not be loaded. Please try again.");
      }
    };

    loadAnalytics();
    window.addEventListener("focus", loadAnalytics);
    return () => {
      active = false;
      window.removeEventListener("focus", loadAnalytics);
    };
  }, []);

  if (error) {
    return (
      <p role="status" className="rounded-xl border border-red-500/30 p-4 text-sm text-red-400">
        {error}
      </p>
    );
  }

  if (!analytics) {
    return (
      <p className="rounded-xl border border-[var(--border)] p-4 text-sm text-[var(--muted)]">
        Loading click analytics...
      </p>
    );
  }

  const daily = analytics.daily || [];
  const maxDailyClicks = Math.max(
    ...daily.map((entry) => Number(entry.clicks) || 0),
    1
  );

  return (
    <section className="space-y-4" aria-labelledby="analytics-title">
      <div>
        <h2 id="analytics-title" className="text-lg font-semibold">
          Click analytics
        </h2>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Geo and device breakdowns begin with clicks recorded after analytics was enabled.
          Raw IP addresses are not stored.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <AnalyticsBreakdown title="Top countries" rows={analytics.countries} />
        <AnalyticsBreakdown title="Devices" rows={analytics.devices} />
        <AnalyticsBreakdown title="Browsers" rows={analytics.browsers} />
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
        <h3 className="font-semibold">Clicks in the last 7 days</h3>
        {daily.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--muted)]">No recent clicks yet.</p>
        ) : (
          <div className="mt-5 grid grid-cols-7 gap-2">
            {daily.map((entry) => {
              const date = new Date(entry.date);
              const clicks = Number(entry.clicks) || 0;
              return (
                <div
                  key={entry.date}
                  className="flex min-w-0 flex-col items-center gap-2"
                  title={`${clicks} clicks`}
                >
                  <div className="flex h-24 w-full items-end rounded-lg bg-[var(--hover)] p-1">
                    <div
                      className="w-full rounded-md bg-gradient-to-t from-blue-600 to-purple-500"
                      style={{
                        height: `${Math.max(4, (clicks / maxDailyClicks) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="text-[10px] text-[var(--muted)]">
                    {date.toLocaleDateString(undefined, { weekday: "short" })}
                  </span>
                  <span className="text-xs">{clicks}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
