import { motion, useReducedMotion } from "framer-motion";
import { Download, ImagePlus, RotateCcw, ScanLine } from "lucide-react";
import ConfidenceGauge from "./ConfidenceGauge";

const VIEWS = [
  ["original", "Original"],
  ["heatmap", "Heatmap"],
  ["overlay", "Overlay"],
];

function formatClassName(name) {
  if (name.toLowerCase() === "notumor") return "No Tumor";
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function formatDate(value) {
  return new Date(value).toLocaleString();
}

export default function ResultPanel({
  phase,
  result,
  error,
  sourceName,
  viewMode,
  downloadError,
  historyWarning,
  onViewModeChange,
  onDownloadReport,
  onScanAnother,
  onReplace,
  onRetry,
}) {
  const reduceMotion = useReducedMotion();

  if (phase === "failed") {
    return (
      <motion.section className="result-panel result-failure glass-panel" initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.45 }} role="alert">
        <div className="failure-icon">!</div>
        <div className="failure-copy"><small>INFERENCE INTERRUPTED</small><h2>Scan failed</h2><p>{error}</p></div>
        <div className="result-actions">
          <button className="scanner-run-button" type="button" onClick={onRetry}><RotateCcw size={15} />Retry scan</button>
          <button className="scanner-replace-button" type="button" onClick={onReplace}><ImagePlus size={15} />Replace image</button>
        </div>
      </motion.section>
    );
  }

  if (phase !== "complete" || !result) return null;

  const isNoTumor = result.predicted_class.toLowerCase() === "notumor";
  const tone = isNoTumor ? "normal" : "warning";

  return (
    <motion.section className={`result-panel glass-panel ${tone}`} initial={reduceMotion ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.55, ease: [0.2, 0.8, 0.2, 1] }} aria-labelledby="scan-result-title" aria-live="polite">
      <div className="result-panel-heading">
        <div><small>MODEL RESPONSE · {formatDate(result.scannedAt)}</small><h2 id="scan-result-title">Scan report</h2></div>
        <span className="complete-chip"><i />SCAN COMPLETE</span>
      </div>

      <div className="result-overview">
        <div className="result-class-block">
          <small>PREDICTED CLASS</small>
          <span className={`result-class-badge ${isNoTumor ? "class-negative" : "class-positive"}`}>
            <i />{formatClassName(result.predicted_class)}
          </span>
          <p>AI-assisted result. This model output is not a confirmed diagnosis.</p>
          <div className="result-facts">
            <span>Input file</span><b title={sourceName}>{sourceName}</b>
            <span>API round trip</span><b>{result.latencyMs} ms</b>
          </div>
        </div>

        <div className="result-confidence">
          <ConfidenceGauge confidence={result.confidence} tone={tone} />
          <p>Confidence is the model’s score for its predicted class, not a measure of diagnostic accuracy.</p>
        </div>

        <div className="probability-panel">
          <div className="result-subheading"><small>CLASS PROBABILITIES</small><span>MODEL OUTPUT</span></div>
          <div className="probability-chart">
            {Object.entries(result.probabilities).map(([name, value], index) => (
              <div className="probability-item" key={name}>
                <div className="probability-label"><span>{formatClassName(name)}</span><b>{(value * 100).toFixed(2)}%</b></div>
                <div className="probability-track">
                  <motion.div
                    className={`probability-fill ${name === result.predicted_class && !isNoTumor ? "fill-warning" : ""}`}
                    initial={reduceMotion ? false : { width: 0 }}
                    animate={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }}
                    transition={{ duration: reduceMotion ? 0 : 0.9, delay: reduceMotion ? 0 : index * 0.09, ease: "easeOut" }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="result-visual-controls">
        <div><small>SCANNER DISPLAY</small><span>Choose a visualization for the scanner bay above.</span></div>
        <div className="result-view-switcher" role="group" aria-label="Select scanner visualization">
          {VIEWS.map(([value, label]) => (
            <button type="button" key={value} aria-pressed={viewMode === value} className={viewMode === value ? "selected" : ""} onClick={() => onViewModeChange(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {(downloadError || historyWarning) && (
        <div className="result-notice" role="status">{downloadError || historyWarning}</div>
      )}

      <div className="result-disclaimer"><strong>AI-assisted result. Not a medical diagnosis.</strong> Consult a qualified radiologist.</div>
      <div className="result-actions">
        <button className="scanner-run-button" type="button" onClick={onDownloadReport}><Download size={15} />Download report (PDF)</button>
        <button className="scanner-replace-button" type="button" onClick={onScanAnother}><ScanLine size={15} />Scan another image</button>
        <button className="scanner-quiet-button" type="button" onClick={onReplace}><ImagePlus size={15} />Replace image</button>
      </div>
    </motion.section>
  );
}
