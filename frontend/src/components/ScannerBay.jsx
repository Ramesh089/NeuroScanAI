import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Activity, ImagePlus, ScanLine, UploadCloud } from "lucide-react";
import { BRAIN_MRI_INPUT_LIMITS } from "../utils/validateBrainMri";
import InvalidScanAlert from "./InvalidScanAlert";
import ScanOverlay from "./ScanOverlay";

const IMAGE_FOR_VIEW = {
  original: "original_mri",
  heatmap: "gradcam_heatmap",
  overlay: "gradcam_overlay",
};

const PHASE_LABELS = {
  idle: "AWAITING INPUT",
  validating: "VALIDATING INPUT",
  ready: "IMAGE LOADED",
  scanning: "ANALYZING",
  complete: "SCAN COMPLETE",
  failed: "SCAN FAILED",
  invalid: "INPUT REJECTED",
};

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ScannerBay({
  file,
  preview,
  dimensions,
  phase,
  progress,
  result,
  viewMode,
  hotspot,
  error,
  validationError,
  onBrowse,
  onDrop,
  onImageLoad,
  onRun,
  onRetry,
}) {
  const reduceMotion = useReducedMotion();
  const [dragging, setDragging] = useState(false);
  const scanning = phase === "scanning";
  const validating = phase === "validating";
  const invalid = phase === "invalid";
  const displayImage = phase === "complete" && result
    ? result[IMAGE_FOR_VIEW[viewMode]]
    : preview;

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    if (!scanning) onDrop(event.dataTransfer.files[0]);
  }

  return (
    <section
      className={`scanner-bay glass-panel phase-${phase} ${dragging ? "drag-active" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!scanning) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={handleDrop}
      aria-label="MRI scanner bay"
    >
      <div className="scanner-panel-header">
        <div><small>IMAGING DECK / 01</small><h2>Scanner Bay</h2></div>
        <span className={`scanner-status ${scanning || validating ? "status-active" : phase === "failed" || invalid ? "status-error" : ""}`} aria-live="polite">
          <i />{PHASE_LABELS[phase]}
        </span>
      </div>

      <div className="scanner-frame">
        <div className="gantry-ring gantry-ring-outer" />
        <div className="gantry-ring gantry-ring-inner" />
        <div className="gantry-ticks" />
        <div className={`scanner-window ${invalid ? "is-invalid" : ""}`}>
          {displayImage ? (
            <motion.img
              key={displayImage}
              className="scanner-image"
              src={displayImage}
              alt={phase === "complete" ? `${viewMode} MRI visualization` : invalid ? "Rejected image preview" : "Uploaded MRI scan"}
              initial={reduceMotion ? false : { opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.65, ease: [0.2, 0.8, 0.2, 1] }}
              onLoad={displayImage === preview ? onImageLoad : undefined}
              draggable="false"
            />
          ) : (
            <button className="scanner-insert" type="button" onClick={onBrowse} aria-label="Insert an MRI scan" aria-describedby="scanner-accepted-hint">
              <span className="insert-icon"><UploadCloud size={26} /></span>
              <strong>INSERT MRI SCAN</strong>
              <span>Drop a JPG or PNG into the scanner</span>
              <small>MAX 10 MB · LOCAL IMAGE INPUT</small>
            </button>
          )}
          {displayImage && (
            <ScanOverlay phase={phase} progress={progress} hotspot={hotspot} viewMode={viewMode} />
          )}
          {invalid && <InvalidScanAlert error={validationError} onReplace={onBrowse} onRetry={onRetry} />}
          {dragging && <div className="drop-overlay">DROP MRI TO LOAD</div>}
          <span className="hud-corner corner-tl" />
          <span className="hud-corner corner-tr" />
          <span className="hud-corner corner-bl" />
          <span className="hud-corner corner-br" />
          <div className="window-coordinates"><span>AXIAL INPUT</span><span>{dimensions ? `${dimensions.width} × ${dimensions.height}` : "—"}</span></div>
        </div>
      </div>

      {file && (
        <div className="image-metadata" aria-label="Uploaded image metadata">
          <div className="metadata-file"><small>INPUT FILE</small><strong title={file.name}>{file.name}</strong></div>
          <div><small>RESOLUTION</small><strong>{dimensions ? `${dimensions.width} × ${dimensions.height}` : "Reading…"}</strong></div>
          <div><small>FORMAT / SIZE</small><strong>{file.type.split("/")[1]?.toUpperCase() || "IMAGE"} · {formatBytes(file.size)}</strong></div>
        </div>
      )}
      <p className="scanner-accepted-hint" id="scanner-accepted-hint">
        Accepted: brain MRI (JPG/PNG) · {BRAIN_MRI_INPUT_LIMITS.minDimension} × {BRAIN_MRI_INPUT_LIMITS.minDimension} px minimum · {BRAIN_MRI_INPUT_LIMITS.maxMegabytes} MB maximum
      </p>

      {phase === "failed" && error && (
        <div className="scan-error-message" role="alert">
          <strong>SCAN FAILED</strong><span>{error}</span>
        </div>
      )}

      <div className="scanner-controls">
        <div className="scanner-progress-copy">
          <span><Activity size={13} /> {scanning ? "SCAN SEQUENCE IN PROGRESS" : validating ? "CHECKING IMAGE INPUT" : invalid ? "INPUT VALIDATION FAILED" : phase === "complete" ? "RESULTS RECEIVED FROM MODEL" : "INFERENCE READY"}</span>
          <b>{Math.round(progress)}%</b>
        </div>
        <div className="scanner-progress-track" role="progressbar" aria-label="Visual scan sequence progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress)}>
          <motion.div animate={{ width: `${progress}%` }} transition={{ duration: reduceMotion ? 0 : 0.18, ease: "linear" }} />
        </div>
        <div className="scanner-actions">
          {file && phase !== "complete" && (
            <button className="scanner-run-button" type="button" disabled={scanning || validating || invalid} onClick={phase === "failed" ? onRetry : onRun}>
              <ScanLine size={16} />{scanning ? "Scanning…" : invalid ? "Input rejected" : phase === "failed" ? "Retry scan" : "Run neural analysis"}
            </button>
          )}
          {phase !== "complete" && (
            <button className="scanner-replace-button" type="button" disabled={scanning || validating} onClick={onBrowse}>
              <ImagePlus size={15} />{file ? "Replace image" : "Browse files"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
