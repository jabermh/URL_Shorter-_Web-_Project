import { useState } from "react";
import { FaLink, FaSpinner } from "react-icons/fa";

export default function UrlInput({ onShorten }) {
  const [url, setUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [expiryTime, setExpiryTime] = useState("");
  const [expiryError, setExpiryError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const localNow = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  const localToday = localNow.slice(0, 10);
  const currentLocalTime = localNow.slice(11, 16);

  const setExpiryFromNow = (amount, unit) => {
    const date = new Date();
    if (unit === "hours") {
      date.setHours(date.getHours() + amount);
    } else {
      date.setDate(date.getDate() + amount);
    }

    const localDate = new Date(
      date.getTime() - date.getTimezoneOffset() * 60000
    )
      .toISOString()
      .slice(0, 16);
    setExpiryDate(localDate.slice(0, 10));
    setExpiryTime(localDate.slice(11, 16));
    setExpiryError("");
  };

  const handleSubmit = async () => {
    if (!url.trim()) return;

    let expiration;
    if (expiryDate || expiryTime) {
      if (!expiryDate || !expiryTime) {
        setExpiryError("Choose both a date and time, or leave both blank.");
        return;
      }

      expiration = new Date(`${expiryDate}T${expiryTime}`);
      if (
        !Number.isFinite(expiration.getTime()) ||
        expiration.getTime() <= Date.now()
      ) {
        setExpiryError("Choose a future date and time.");
        return;
      }
    }

    setExpiryError("");
    try {
      setLoading(true);
      const created = await onShorten({
        url: url.trim(),
        alias: alias.trim() || undefined,
        expiresAt: expiration?.toISOString(),
      });
      if (created) {
        setUrl("");
        setAlias("");
        setExpiryDate("");
        setExpiryTime("");
        setExpiryError("");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="
        bg-[var(--card)] border border-[var(--border)]
        rounded-2xl p-3
        flex flex-col gap-3 sm:flex-row sm:flex-wrap
        items-stretch
        hover:bg-white/10 transition
      "
    >

      {/* INPUT SECTION */}
      <div className="flex items-center gap-3 flex-1 min-w-0">

        <FaLink className="text-gray-400 text-sm shrink-0" />

        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSubmit();
          }}
          placeholder="Paste a long URL here..."
          className="
            w-full bg-transparent
            outline-none text-[var(--text)]
            placeholder-[var(--muted)]
            text-sm sm:text-base
            min-w-0
          "
        />
      </div>

      <button
        type="button"
        onClick={() => setShowOptions((shown) => !shown)}
        className="px-3 py-2 rounded-xl border border-[var(--border)] text-sm text-[var(--muted)] hover:text-[var(--text)]"
        aria-label="Toggle alias and expiration options"
        aria-expanded={showOptions}
      >
        Options
      </button>

      {/* BUTTON */}
      <button
        onClick={handleSubmit}
        disabled={loading || !url.trim()}
        className={`
          w-full sm:w-auto
          px-4 sm:px-5
          py-2 sm:py-3
          rounded-xl font-medium
          flex items-center justify-center gap-2
          transition text-sm sm:text-base

          ${
            loading || !url.trim()
              ? "bg-blue-500/20 text-blue-300 opacity-50 cursor-not-allowed"
              : "bg-gradient-to-r from-blue-500 to-purple-500 hover:opacity-90 text-white"
          }
        `}
      >
        {loading ? (
          <>
            <FaSpinner className="animate-spin" />
            Shortening...
          </>
        ) : (
          "Shorten URL"
        )}
      </button>

      <details
        open={showOptions}
        className="w-full border-t border-[var(--border)] pt-3 sm:basis-full"
      >
        <summary className="sr-only">Optional link settings</summary>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-xs text-[var(--muted)]">
            Custom alias
            <input
              value={alias}
              onChange={(event) => setAlias(event.target.value)}
              maxLength={32}
              pattern="[A-Za-z0-9_-]{3,32}"
              placeholder="e.g. my-project"
              autoComplete="off"
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)]"
            />
            <span>3-32 letters, numbers, underscores, or hyphens</span>
          </label>

          <label className="grid gap-1 text-xs text-[var(--muted)]">
            Expiration date (optional)
            <input
              type="date"
              value={expiryDate}
              min={localToday}
              aria-invalid={Boolean(expiryError)}
              onChange={(event) => {
                setExpiryDate(event.target.value);
                setExpiryError("");
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)]"
            />
          </label>

          <label className="grid gap-1 text-xs text-[var(--muted)]">
            Expiration time
            <input
              type="time"
              value={expiryTime}
              min={expiryDate === localToday ? currentLocalTime : undefined}
              aria-invalid={Boolean(expiryError)}
              onChange={(event) => {
                setExpiryTime(event.target.value);
                setExpiryError("");
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)]"
            />
            <span>Choose a date and time, or leave both blank for no expiry</span>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setExpiryFromNow(1, "hours")}
                className="rounded-md border border-[var(--border)] px-2 py-1 hover:text-[var(--text)]"
              >
                1 hour
              </button>
              <button
                type="button"
                onClick={() => setExpiryFromNow(1, "days")}
                className="rounded-md border border-[var(--border)] px-2 py-1 hover:text-[var(--text)]"
              >
                1 day
              </button>
              <button
                type="button"
                onClick={() => setExpiryFromNow(7, "days")}
                className="rounded-md border border-[var(--border)] px-2 py-1 hover:text-[var(--text)]"
              >
                7 days
              </button>
              <button
                type="button"
                onClick={() => setExpiryFromNow(30, "days")}
                className="rounded-md border border-[var(--border)] px-2 py-1 hover:text-[var(--text)]"
              >
                30 days
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpiryDate("");
                  setExpiryTime("");
                  setExpiryError("");
                }}
                className="rounded-md border border-[var(--border)] px-2 py-1 hover:text-[var(--text)]"
              >
                No expiry
              </button>
            </div>
            {expiryError && (
              <span role="alert" className="text-red-400">
                {expiryError}
              </span>
            )}
          </label>
        </div>
      </details>

    </div>
  );
}