import { useState } from "react";
import { ArrowUpRight, Clock3 } from "lucide-react";

function formatClassName(name) {
  if (name.toLowerCase().replace(/[^a-z0-9]/g, "") === "notumor") return "No Tumor";
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function getClassSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function formatRelativeTime(value, now = Date.now()) {
  const scannedAt = new Date(value).getTime();
  if (!Number.isFinite(scannedAt)) return "Time unavailable";
  const elapsed = Math.max(0, now - scannedAt);
  if (elapsed < 60_000) return "Just now";
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)} min ago`;
  if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)} hr ago`;
  return `${Math.floor(elapsed / 86_400_000)} days ago`;
}

export default function RecentScansList({ scans, loading, error, now, onSelect }) {
  const [expanded, setExpanded] = useState(false);
  const recent = expanded ? scans : scans.slice(0, 5);

  return (
    <section className="recent-scans-panel" id="recent-scans" aria-labelledby="recent-scans-heading">
      <div className="recent-scans-heading">
        <div><small>LOCAL HISTORY</small><h3 id="recent-scans-heading">Recent scans</h3></div>
        <div className="recent-scans-heading-actions">
          <span>{loading ? "LOADING" : error ? "UNAVAILABLE" : `${scans.length} SAVED`}</span>
          <button
            type="button"
            className="recent-view-all"
            onClick={() => setExpanded((value) => !value)}
            disabled={scans.length <= 5}
            aria-controls="recent-scans-list"
            aria-expanded={expanded}
          >
            {expanded ? "Show less" : "View all"}
          </button>
        </div>
      </div>
      {error ? (
        <p className="recent-scans-empty">History unavailable: {error}</p>
      ) : loading ? (
        <p className="recent-scans-empty">Loading browser history…</p>
      ) : recent.length === 0 ? (
        <p className="recent-scans-empty">Completed scans will appear here. Uploaded images are not stored.</p>
      ) : (
        <ul className="recent-scans-list" id="recent-scans-list">
          {recent.map((scan) => (
            <li key={scan.id}>
              <button type="button" className="recent-scan-button" onClick={() => onSelect(scan)} aria-label={`Open ${formatClassName(scan.predictedClass)} result, ${scan.confidence.toFixed(2)} percent confidence, ${formatRelativeTime(scan.scannedAt, now)}`}>
                <span className="recent-scan-result">
                  <strong className={`recent-class-badge class-badge-${getClassSlug(scan.predictedClass)}`}>{formatClassName(scan.predictedClass)}</strong>
                  <small><Clock3 size={12} />{formatRelativeTime(scan.scannedAt, now)}</small>
                </span>
                <span className="recent-confidence-block">
                  <b className="recent-confidence">{scan.confidence.toFixed(2)}%</b>
                  <span className="recent-confidence-track" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, Math.max(0, scan.confidence))}%` }} />
                  </span>
                </span>
                <ArrowUpRight size={17} className="recent-open-icon" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
