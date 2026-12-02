import { Cpu, Layers3, Microscope, Network, ShieldCheck } from "lucide-react";
import { useSystemStatus } from "../hooks/useSystemStatus";
import { useScanHistory } from "../hooks/useScanHistory";

function formatClassName(name) {
  if (name.toLowerCase() === "notumor") return "No Tumor";
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export default function Model() {
  const { health, modelInfo, apiError, modelInfoError } = useSystemStatus();
  const { scans, loading: historyLoading, error: historyError } = useScanHistory();
  const activeModelInfo = health?.model_loaded ? modelInfo : null;
  const statusLabel = health
    ? (health.model_loaded ? "Loaded" : "Unavailable")
    : (apiError ? "API unreachable" : "Checking…");
  const meanConfidence = scans.length
    ? `${(scans.reduce((sum, scan) => sum + scan.confidence, 0) / scans.length).toFixed(1)}%`
    : historyLoading || historyError ? "—" : "No scans yet";

  return (
    <div className="page model-page">
      <section className="analyze-header"><div><small>INFERENCE ENGINE</small><h2>Model Systems</h2></div></section>
      {(apiError || modelInfoError) && <div className="error-banner">Live model metadata is unavailable: {apiError || modelInfoError}</div>}
      {historyError && <div className="error-banner">Scan history could not be read: {historyError}</div>}
      <section className="model-grid">
        <article className="panel model-hero">
          <div className="model-icon"><Cpu /></div>
          <small>DEPLOYED ARCHITECTURE</small>
          <h3>{activeModelInfo?.name || (health && !health.model_loaded ? "Unavailable" : modelInfoError ? "Unavailable" : "Loading model metadata…")}</h3>
          <p>{activeModelInfo ? "Model configuration reported by the running inference API." : "Architecture details appear when the API confirms a loaded model."}</p>
          {activeModelInfo ? (
            <div className="model-specs">
              <div><span>INPUT SIZE</span><b>{activeModelInfo.input_size.join(" × ")}</b></div>
              <div><span>INPUT FORMAT</span><b>{activeModelInfo.input_format}</b></div>
              <div><span>GRAD-CAM LAYER</span><b>{activeModelInfo.gradcam_layer}</b></div>
            </div>
          ) : (
            <p className="data-message">{health?.model_error || modelInfoError || apiError || "Waiting for model metadata."}</p>
          )}
        </article>
        <article className="panel classes-panel">
          <div className="panel-heading"><div><small>OUTPUT SPACE</small><h3>Classification classes</h3></div><Network size={18} /></div>
          {activeModelInfo?.class_order?.length ? activeModelInfo.class_order.map((name, index) => (
            <div className="class-row" key={name}><span>{String(index + 1).padStart(2, "0")}</span><b>{formatClassName(name)}</b><em>OUTPUT {index}</em></div>
          )) : <p className="data-message">Class labels are unavailable until the API returns model metadata.</p>}
        </article>
        <article className="panel metric-panel"><Layers3 /><div><small>MODEL STATUS</small><strong>{statusLabel}</strong></div></article>
        <article className="panel metric-panel"><Microscope /><div><small>SCANS ON THIS BROWSER</small><strong>{historyLoading || historyError ? "—" : scans.length.toLocaleString()}</strong></div></article>
        <article className="panel metric-panel"><Network /><div><small>MEAN SCAN CONFIDENCE</small><strong>{historyError ? "Unavailable" : meanConfidence}</strong><span>Recorded predictions; not model accuracy</span></div></article>
        <article className="panel metric-panel"><ShieldCheck /><div><small>EVALUATION ACCURACY</small><strong>Not provided</strong><span>No test-set metric is exposed by the API</span></div></article>
      </section>
    </div>
  );
}
