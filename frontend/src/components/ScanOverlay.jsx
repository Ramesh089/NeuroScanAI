import { motion, useReducedMotion } from "framer-motion";

export default function ScanOverlay({ phase, progress, hotspot, viewMode }) {
  const reduceMotion = useReducedMotion();
  const scanning = phase === "scanning";
  const complete = phase === "complete";
  const invalid = phase === "invalid";

  return (
    <div className={`scan-overlay ${scanning ? "is-scanning" : ""} ${complete ? "is-complete" : ""} ${invalid ? "is-invalid" : ""}`} aria-hidden="true">
      {scanning && (
        <>
          <div className="scan-grid" />
          <div className="scan-wireframe" />
          <div className="laser-sweep" />
          <div className="scan-position-marker" style={{ top: `${Math.min(progress, 92)}%` }} />
        </>
      )}
      {invalid && <div className="invalid-laser-sweep" />}
      {complete && hotspot && (
        <motion.div
          className="activation-reticle"
          initial={reduceMotion ? false : { opacity: 0, scale: 1.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.55, ease: "easeOut" }}
          style={{ left: `${hotspot.x}%`, top: `${hotspot.y}%` }}
        >
          <span />
          <small>HEATMAP PEAK</small>
        </motion.div>
      )}
      {complete && (
        <motion.div
          className="scan-complete-flash"
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={reduceMotion ? { opacity: 1, y: 0 } : { opacity: [0, 1, 1, 0], y: 0 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 1.4, times: [0, 0.15, 0.7, 1] }}
        >
          SCAN COMPLETE
        </motion.div>
      )}
      {phase === "failed" && (
        <div className="scan-failed-overlay">
          <span>SCAN FAILED</span>
          <small>Retry or replace the input image</small>
        </div>
      )}
      {complete && <span className="scan-view-label">{viewMode.toUpperCase()} VIEW</span>}
    </div>
  );
}
