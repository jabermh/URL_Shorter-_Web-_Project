import { useParams, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  FaArrowLeft,
  FaCopy,
  FaLink,
  FaMousePointer,
  FaCalendarAlt,
  FaChartLine,
  FaExternalLinkAlt,
} from "react-icons/fa";
import API_BASE from "../api/api";
import toast from "react-hot-toast";
import AnalyticsBreakdown from "../components/AnalyticsBreakdown";

export default function UrlDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [urlData, setUrlData] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      try {
        const res = await fetch(`${API_BASE}/user/urls/${id}/analytics`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        });
        const body = await res.json();
        if (!res.ok || !body.success) {
          throw new Error(body.error || "Failed to load link analytics");
        }
        if (active) {
          setUrlData(body.data.url);
          setAnalytics(body.data);
          setLoadError("");
        }
      } catch (error) {
        console.error("Link analytics request failed:", error);
        if (active) {
          setLoadError("Unable to load this link. It may have been deleted.");
          toast.error("Failed to load link details");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchData();
    return () => {
      active = false;
    };
  }, [id]);

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied!");
    } catch (error) {
      console.error("Clipboard copy failed:", error);
      toast.error("Could not copy to clipboard");
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-[var(--muted)]" role="status">
        Loading link analytics...
      </div>
    );
  }

  if (loadError || !urlData || !analytics) {
    return (
      <div className="space-y-5 py-12 text-center">
        <p role="alert" className="text-[var(--muted)]">
          {loadError || "Link details are unavailable."}
        </p>
        <button
          onClick={() => navigate("/links")}
          className="rounded-lg bg-blue-500 px-4 py-2 text-white"
        >
          Back to links
        </button>
      </div>
    );
  }

  const clicks = Number(urlData.clicks) || 0;
  const shortUrl = `${API_BASE}/${urlData.slug || urlData.id}`;
  const expired =
    urlData.expires_at && new Date(urlData.expires_at).getTime() <= Date.now();
  const status =
    expired ? "Expired" : clicks === 0 ? "No Activity" : clicks < 10 ? "Low Traffic" : clicks < 50 ? "Growing" : "Popular";
  const statusColor = expired
    ? "text-red-400"
    : clicks === 0
      ? "text-gray-400"
      : clicks < 10
        ? "text-yellow-400"
        : clicks < 50
          ? "text-blue-400"
          : "text-green-400";

  return (
    <div className="space-y-8">
      <div>
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-[var(--muted)] transition hover:text-[var(--text)]"
        >
          <FaArrowLeft />
          Back
        </button>
        <h1 className="mt-4 text-3xl font-bold">Link details</h1>
        <p className="mt-2 text-[var(--muted)]">
          Click activity, audience breakdown, and link expiry.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <FaMousePointer className="text-2xl text-blue-500" />
          <p className="mt-3 text-sm text-[var(--muted)]">Total clicks</p>
          <p className="mt-1 text-3xl font-bold">{clicks}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <FaCalendarAlt className="text-2xl text-green-500" />
          <p className="mt-3 text-sm text-[var(--muted)]">Created</p>
          <p className="mt-1 font-semibold">
            {new Date(urlData.created_at).toLocaleDateString()}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <FaCalendarAlt className="text-2xl text-orange-400" />
          <p className="mt-3 text-sm text-[var(--muted)]">Expires</p>
          <p className="mt-1 font-semibold">
            {urlData.expires_at
              ? new Date(urlData.expires_at).toLocaleString()
              : "Never"}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <FaChartLine className="text-2xl text-purple-500" />
          <p className="mt-3 text-sm text-[var(--muted)]">Status</p>
          <p className={`mt-1 font-semibold ${statusColor}`}>{status}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Original URL</h2>
            <button
              onClick={() => copy(urlData.url)}
              className="text-[var(--muted)] hover:text-[var(--accent)]"
              aria-label="Copy original URL"
            >
              <FaCopy />
            </button>
          </div>
          <p className="mt-3 break-all text-sm text-[var(--muted)]">{urlData.url}</p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Short URL</h2>
            <button
              onClick={() => copy(shortUrl)}
              className="text-[var(--muted)] hover:text-[var(--accent)]"
              aria-label="Copy short URL"
            >
              <FaCopy />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <FaLink className="shrink-0 text-blue-500" />
            <a
              href={shortUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="break-all text-sm text-blue-500 underline"
            >
              {shortUrl}
            </a>
            <FaExternalLinkAlt className="shrink-0 text-xs text-[var(--muted)]" />
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <AnalyticsBreakdown title="Countries" rows={analytics.countries} />
        <AnalyticsBreakdown title="Devices" rows={analytics.devices} />
        <AnalyticsBreakdown title="Browsers" rows={analytics.browsers} />
      </div>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
        <h2 className="font-semibold">Recent clicks</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Geo and device information is available for clicks recorded after analytics was enabled.
        </p>
        {analytics.recent.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--muted)]">No click events recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-[var(--muted)]">
                <tr>
                  <th className="pb-2 pr-4">Time</th>
                  <th className="pb-2 pr-4">Location</th>
                  <th className="pb-2 pr-4">Device</th>
                  <th className="pb-2">Browser / OS</th>
                </tr>
              </thead>
              <tbody>
                {analytics.recent.map((click) => (
                  <tr
                    key={`${click.clicked_at}-${click.browser}-${click.device_type}`}
                    className="border-t border-[var(--border)]"
                  >
                    <td className="py-3 pr-4 text-[var(--muted)]">
                      {new Date(click.clicked_at).toLocaleString()}
                    </td>
                    <td className="py-3 pr-4">
                      {[click.city, click.region, click.country_code]
                        .filter(Boolean)
                        .join(", ") || "Unknown"}
                    </td>
                    <td className="py-3 pr-4 capitalize">{click.device_type || "unknown"}</td>
                    <td className="py-3">
                      {[click.browser, click.operating_system].filter(Boolean).join(" / ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
