import { AlertTriangle, ImagePlus, RotateCcw } from "lucide-react";

export default function InvalidScanAlert({ error, onReplace, onRetry }) {
  if (!error) return null;

  return (
    <div className="invalid-scan-alert" role="alert" aria-live="assertive" aria-atomic="true">
      <div className="invalid-alert-heading">
        <AlertTriangle size={17} aria-hidden="true" />
        <span>INVALID INPUT</span>
        <small>{error.error_code?.replaceAll("_", " ")}</small>
      </div>
      <strong>{error.message}</strong>
      {error.suggestion && <p>{error.suggestion}</p>}
      <div className="invalid-alert-actions">
        <button type="button" onClick={onRetry}>
          <RotateCcw size={14} /> Try again
        </button>
        <button type="button" onClick={onReplace}>
          <ImagePlus size={14} /> Replace image
        </button>
      </div>
    </div>
  );
}
