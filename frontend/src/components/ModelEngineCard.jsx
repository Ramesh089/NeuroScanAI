import { Activity, Cpu, ScanLine } from "lucide-react";

function displayModelName(name) {
  return name?.replace(/^Fine-tuned\s+/i, "") || "Model metadata pending";
}

export default function ModelEngineCard({ modelInfo, status }) {
  const inputSize = modelInfo?.input_size?.length === 2
    ? `${modelInfo.input_size[0]} × ${modelInfo.input_size[1]}`
    : "—";
  const classCount = modelInfo?.class_order?.length ?? "—";

  return (
    <aside className={`model-engine-card model-engine-${status}`} aria-label="Model engine status">
      <div className="model-engine-heading">
        <span className="model-engine-icon"><Cpu size={15} /></span>
        <div><small>MODEL ENGINE</small><strong>{displayModelName(modelInfo?.name)}</strong></div>
        <span className="engine-state" role="status" aria-live="polite">
          <i />{status === "ready" ? "READY" : status === "loading" ? "LOADING" : "OFFLINE"}
        </span>
      </div>
      <div className="model-engine-specs">
        <span><ScanLine size={12} /> INPUT <b>{inputSize}</b></span>
        <span><Activity size={12} /> CLASSES <b>{classCount}</b></span>
      </div>
    </aside>
  );
}
