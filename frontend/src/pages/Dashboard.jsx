import { lazy, Suspense, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Crosshair,
  Cpu,
  Database,
  History,
  ScanLine,
  ShieldCheck,
  X,
} from "lucide-react";
import ApiStatusGauge from "../components/ApiStatusGauge";
import ClassDonut from "../components/ClassDonut";
import LatencySparkline from "../components/LatencySparkline";
import ModelEngineCard from "../components/ModelEngineCard";
import RecentScansList, { formatRelativeTime } from "../components/RecentScansList";
import SystemLogPanel from "../components/SystemLogPanel";
import { useSystemStatus } from "../hooks/useSystemStatus";
import { useScanHistory } from "../hooks/useScanHistory";
import "./dashboard.css";

const HeroBrainViewer = lazy(() => import("../components/HeroBrainViewer"));
const classColors = ["#5eead4", "#22d3ee", "#83aef0", "#c08ee8"];

function formatClassName(name) {
  if (name.toLowerCase() === "notumor") return "No Tumor";
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function BrainSkeleton() {
  return <div className="hero-visual-skeleton" role="status" aria-label="Loading procedural brain visualization"><span /></div>;
}

function AnimatedMetric({ value, reduceMotion }) {
  return (
    <motion.strong
      key={value}
      initial={reduceMotion ? false : { opacity: 0, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.24 }}
    >
      {value}
    </motion.strong>
  );
}

function ScanResultDialog({ scan, onClose, now }) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="scan-detail-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="scan-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="scan-detail-title">
        <button className="scan-detail-close" type="button" onClick={onClose} aria-label="Close saved scan details" autoFocus><X size={17} /></button>
        <small>SAVED MODEL RESPONSE</small>
        <h2 id="scan-detail-title">{formatClassName(scan.predictedClass)}</h2>
        <p className="scan-detail-confidence">{scan.confidence.toFixed(2)}% <span>confidence</span></p>
        <dl className="scan-detail-facts">
          <div><dt>Recorded</dt><dd title={new Date(scan.scannedAt).toLocaleString()}>{formatRelativeTime(scan.scannedAt, now)}</dd></div>
          <div><dt>API round trip</dt><dd>{scan.latencyMs} ms</dd></div>
        </dl>
        <div className="scan-detail-probabilities">
          <h3>Class probabilities</h3>
          {Object.entries(scan.probabilities).map(([name, value], index) => (
            <div className="scan-detail-probability" key={name}>
              <span>{formatClassName(name)}</span>
              <div><i style={{ width: `${Math.min(100, Math.max(0, value * 100))}%`, background: classColors[index % classColors.length] }} /></div>
              <b>{(value * 100).toFixed(2)}%</b>
            </div>
          ))}
        </div>
        <p className="scan-detail-note">This browser history stores result metadata only; the uploaded MRI and Grad-CAM images are not retained.</p>
        <Link className="scan-detail-action" to="/analyze" onClick={onClose}>Start another scan <ArrowUpRight size={15} /></Link>
      </section>
    </div>
  );
}

export default function Dashboard() {
  const reduceMotion = useReducedMotion();
  const {
    health,
    modelInfo,
    apiError,
    modelInfoError,
    healthLatencyMs,
    latencyHistory,
    healthChecksPassed,
    lastCheckedAt,
    systemLog,
    refreshing,
    retry,
  } = useSystemStatus();
  const { scans, loading: historyLoading, error: historyError } = useScanHistory();
  const [selectedScan, setSelectedScan] = useState(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(intervalId);
  }, []);

  const isOperational = health?.status === "ok" && health.model_loaded;
  const serviceOffline = Boolean(apiError) || (health && (health.status !== "ok" || !health.model_loaded));
  const status = isOperational ? "ready" : serviceOffline ? "offline" : "loading";
  const statusLabel = status === "ready" ? "MODEL READY" : status === "offline" ? "SERVICE OFFLINE" : "CHECKING API";
  const statusMessage = apiError
    || health?.model_error
    || (isOperational ? "API health check confirms the model is loaded." : health ? "The API responded, but the model is not available." : "Waiting for the inference API health check.");
  const classes = modelInfo?.class_order?.length
    ? modelInfo.class_order
    : [...new Set(scans.flatMap((scan) => Object.keys(scan.probabilities)))];
  const distribution = classes.map((name, index) => {
    const count = scans.filter((scan) => scan.predictedClass.toLowerCase() === name.toLowerCase()).length;
    return {
      name: formatClassName(name),
      count,
      percentage: scans.length ? Math.round((count / scans.length) * 100) : 0,
      color: classColors[index % classColors.length],
    };
  });
  const meanConfidence = scans.length
    ? `${(scans.reduce((sum, scan) => sum + scan.confidence, 0) / scans.length).toFixed(1)}%`
    : "No scans yet";
  const totalScans = historyLoading ? "—" : historyError ? "Unavailable" : scans.length.toLocaleString();
  const modelName = modelInfo?.name?.replace(/^Fine-tuned\s+/i, "") || "—";
  const inferenceTime = scans[0]?.scannedAt ? formatRelativeTime(scans[0].scannedAt, now) : null;
  const lastCheckTime = lastCheckedAt
    ? new Date(lastCheckedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })
    : null;

  return (
    <div className="page dashboard-page">
      <motion.section
        className="hero-panel"
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.45 }}
      >
        <div className="hero-copy">
          <div className="eyebrow"><span /> RESEARCH WORKSPACE</div>
          <h2>Neural imaging.<br /><strong>Precision analysis.</strong></h2>
          <p>{modelInfo ? `${modelInfo.name} classification with interpretable Grad-CAM visual analysis.` : "Model details are shown when the inference service reports its metadata."}</p>
          <Link className="primary-button" to="/analyze">Initiate scan <ArrowUpRight size={17} /></Link>
        </div>
        <Suspense fallback={<BrainSkeleton />}>
          <HeroBrainViewer />
        </Suspense>
        <ModelEngineCard modelInfo={modelInfo} status={status} />
      </motion.section>

      <section className="metric-grid" aria-label="Scan and model summary">
        <article className="metric-card"><div className="metric-icon"><ScanLine /></div><div><small>SCANS ON THIS BROWSER</small><strong>{totalScans}</strong><span>Uploaded images are not stored</span></div></article>
        <article className="metric-card"><div className="metric-icon"><Crosshair /></div><div><small>MEAN SCAN CONFIDENCE</small><strong>{historyLoading || historyError ? "—" : meanConfidence}</strong><span>Recorded predictions; not accuracy</span></div></article>
        <article className="metric-card"><div className="metric-icon"><Database /></div><div><small>MODEL OUTPUT CLASSES</small><strong>{modelInfo?.class_order?.length ?? "—"}</strong><span>{modelInfo ? "From live model metadata" : "Metadata unavailable"}</span></div></article>
        <article className="metric-card"><div className="metric-icon"><ShieldCheck /></div><div><small>MODEL TYPE</small><strong>{modelName}</strong><span>{isOperational ? "Loaded by inference API" : statusLabel}</span></div></article>
      </section>

      <section className="dashboard-grid">
        <article className="panel distribution-panel" aria-labelledby="prediction-profile-title">
          <div className="panel-heading">
            <div><small>CLASS DISTRIBUTION</small><h3 id="prediction-profile-title">Prediction profile</h3></div>
            <span className="panel-caption">{historyLoading ? "LOADING HISTORY" : historyError ? "HISTORY UNAVAILABLE" : `${scans.length} SAVED SCANS`}</span>
          </div>
          <ClassDonut distribution={distribution} total={scans.length} loading={historyLoading} error={historyError} />
        </article>

        <article className="panel system-panel" aria-labelledby="inference-service-title">
          <div className="panel-heading">
            <div><small>LIVE API STATUS</small><h3 id="inference-service-title">Inference service</h3></div>
            <span className={`live-pill ${status === "ready" ? "" : status === "loading" ? "loading" : "offline"}`} role="status" aria-live="polite"><i />{statusLabel}</span>
          </div>
          <ApiStatusGauge status={status} message={statusMessage} refreshing={refreshing} onRetry={retry} />
          <div className="system-metric-grid">
            {healthLatencyMs !== null && (
              <div className="system-metric latency-metric">
                <div className="latency-metric-copy">
                  <small>API HEALTH LATENCY</small>
                  <AnimatedMetric value={`${healthLatencyMs} ms`} reduceMotion={reduceMotion} />
                </div>
                <LatencySparkline values={latencyHistory} />
              </div>
            )}
            {inferenceTime && <div className="system-metric"><small>LAST INFERENCE</small><AnimatedMetric value={inferenceTime} reduceMotion={reduceMotion} /></div>}
            <div className="system-metric"><small>HEALTH CHECKS PASSED</small><AnimatedMetric value={healthChecksPassed.toLocaleString()} reduceMotion={reduceMotion} /></div>
            {lastCheckTime && <div className="system-metric"><small>LAST CHECK</small><AnimatedMetric value={lastCheckTime} reduceMotion={reduceMotion} /></div>}
          </div>
        </article>
        <RecentScansList
          scans={scans}
          loading={historyLoading}
          error={historyError}
          now={now}
          onSelect={setSelectedScan}
        />
        <article className="panel quick-actions-panel" aria-labelledby="quick-actions-title">
          <div className="panel-heading">
            <div><small>WORKSPACE SHORTCUTS</small><h3 id="quick-actions-title">Quick actions</h3></div>
            <span className="panel-caption">SYSTEM LOG · LIVE</span>
          </div>
          <div className="quick-action-list">
            <Link className="quick-action primary" to="/analyze"><ScanLine size={17} /><span>Initiate scan</span><ArrowUpRight size={15} /></Link>
            <a className="quick-action secondary" href="#recent-scans"><History size={17} /><span>View history</span><ArrowUpRight size={15} /></a>
            <Link className="quick-action secondary" to="/model"><Cpu size={17} /><span>Model systems</span><ArrowUpRight size={15} /></Link>
          </div>
          <SystemLogPanel entries={systemLog} />
        </article>
      </section>

      {(apiError || modelInfoError) && <div className="error-banner" role="status">Model service status is unavailable: {apiError || modelInfoError}</div>}
      <div className="prototype-note"><ShieldCheck size={16} /><p><b>Research prototype.</b> This system is not a medical diagnostic device and must not be used for clinical decisions.</p></div>
      {selectedScan && <ScanResultDialog scan={selectedScan} onClose={() => setSelectedScan(null)} now={now} />}
    </div>
  );
}
