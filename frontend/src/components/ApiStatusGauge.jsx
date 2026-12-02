import { RefreshCw } from "lucide-react";

const SEGMENTS = Array.from({ length: 16 }, (_, index) => index);

export default function ApiStatusGauge({ status, message, refreshing, onRetry }) {
  const label = status === "ready" ? "READY" : status === "loading" ? "LOADING" : "OFFLINE";
  const accessibleStatus = message || (status === "ready" ? "Inference API and model are ready." : status === "loading" ? "Checking inference API status." : "Inference API or model is unavailable.");

  return (
    <div className={`api-gauge api-gauge-${status}`} aria-label={accessibleStatus}>
      <div className="api-gauge-graphic" role="img" aria-label={`Inference service status: ${label}`}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          {SEGMENTS.map((segment) => (
            <circle
              key={segment}
              cx="60"
              cy="60"
              r="48"
              transform={`rotate(${segment * 22.5 - 90} 60 60)`}
              strokeDasharray="12 302"
              strokeDashoffset="0"
              className="api-gauge-segment"
            />
          ))}
          <circle className="api-gauge-inner" cx="60" cy="60" r="37" />
        </svg>
        <span className="api-gauge-core"><i />{label}</span>
      </div>
      <div className="api-gauge-copy">
        <small>INFERENCE SERVICE</small>
        <strong>{status === "ready" ? "Model loaded" : status === "loading" ? "Connecting to API" : "Service unavailable"}</strong>
        <p>{accessibleStatus}</p>
        {status === "offline" && (
          <button type="button" className="api-retry-button" onClick={onRetry} disabled={refreshing}>
            <RefreshCw size={13} className={refreshing ? "retry-spinning" : ""} />
            {refreshing ? "Checking…" : "Retry connection"}
          </button>
        )}
      </div>
    </div>
  );
}
