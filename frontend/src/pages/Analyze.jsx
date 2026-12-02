import { useEffect, useRef, useState } from "react";
import { Activity } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import BrainViewer3D from "../components/BrainViewer3D";
import ResultPanel from "../components/ResultPanel";
import ScannerBay from "../components/ScannerBay";
import { analyzeImage } from "../services/api";
import { recordScan } from "../services/scanHistory";
import { downloadScanReport } from "../services/scanReport";
import { useSystemStatus } from "../hooks/useSystemStatus";
import { validateBrainMri } from "../utils/validateBrainMri";
import "./scanner.css";

const MIN_SCAN_DURATION = 3800;
const SCAN_STAGES = [
  "Preprocessing image",
  "Normalizing intensity",
  "Extracting features",
  "Running CNN inference",
  "Generating Grad-CAM heatmap",
  "Finalizing report",
];

function wait(duration) {
  return new Promise((resolve) => window.setTimeout(resolve, duration));
}

function locateHeatmapPeak(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) {
          reject(new Error("This browser could not inspect the heatmap."));
          return;
        }

        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        let strongestScore = -1;
        let strongestX = 0;
        let strongestY = 0;

        for (let offset = 0; offset < data.length; offset += 4) {
          const red = data[offset] / 255;
          const green = data[offset + 1] / 255;
          const blue = data[offset + 2] / 255;
          const maximum = Math.max(red, green, blue);
          const minimum = Math.min(red, green, blue);
          const delta = maximum - minimum;
          if (delta === 0) continue;

          let hue;
          if (maximum === red) hue = 60 * (((green - blue) / delta) % 6);
          else if (maximum === green) hue = 60 * ((blue - red) / delta + 2);
          else hue = 60 * ((red - green) / delta + 4);
          if (hue < 0) hue += 360;

          const activation = Math.max(0, 1 - Math.min(hue, 240) / 240);
          const score = activation * (delta / maximum);
          if (score > strongestScore) {
            strongestScore = score;
            const pixel = offset / 4;
            strongestX = pixel % canvas.width;
            strongestY = Math.floor(pixel / canvas.width);
          }
        }

        resolve({
          x: canvas.width > 1 ? (strongestX / (canvas.width - 1)) * 100 : 50,
          y: canvas.height > 1 ? (strongestY / (canvas.height - 1)) * 100 : 50,
        });
      } catch (error) {
        reject(new Error(`The generated heatmap could not be inspected: ${error.message}`));
      }
    };
    image.onerror = () => reject(new Error("The generated heatmap could not be read."));
    image.src = source;
  });
}

function getErrorMessage(error) {
  return error.response?.data?.message
    || error.response?.data?.detail
    || error.message
    || "The analysis service is unavailable. Please try again.";
}

function getValidationError(error) {
  const data = error.response?.data;
  const payload = data?.valid === false ? data : data?.detail;
  if (!payload || payload.valid !== false || !payload.error_code) return null;
  return {
    error_code: payload.error_code,
    message: payload.message || getErrorMessage(error),
    suggestion: payload.suggestion || "",
    source: "backend",
  };
}

export default function Analyze() {
  const inputRef = useRef(null);
  const validationRequestRef = useRef(0);
  const reduceMotion = useReducedMotion();
  const { health, modelInfo, apiError } = useSystemStatus();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [dimensions, setDimensions] = useState(null);
  const [phase, setPhase] = useState("idle");
  const [progress, setProgress] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const [logs, setLogs] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [validationError, setValidationError] = useState(null);
  const [hotspot, setHotspot] = useState(null);
  const [hotspotError, setHotspotError] = useState("");
  const [historyWarning, setHistoryWarning] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [viewMode, setViewMode] = useState("original");
  const [loading, setLoading] = useState(false);

  const statusLabel = health
    ? (health.model_loaded ? "MODEL AVAILABLE" : "MODEL UNAVAILABLE")
    : (apiError ? "API UNAVAILABLE" : "CHECKING API");

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => {
    if (phase !== "scanning") return undefined;

    let intervalId;
    let lastStage = -1;
    const startedAt = performance.now();

    function update() {
      const elapsed = performance.now() - startedAt;
      const cyclePosition = elapsed % MIN_SCAN_DURATION;
      const nextStage = Math.floor((cyclePosition / MIN_SCAN_DURATION) * SCAN_STAGES.length);
      setProgress(Math.min(92, (elapsed / MIN_SCAN_DURATION) * 92));
      setStageIndex(nextStage);

      if (nextStage !== lastStage) {
        const loop = elapsed >= MIN_SCAN_DURATION ? "LOOP" : "RUN";
        setLogs((current) => [...current, `[${loop}] ${SCAN_STAGES[nextStage]}`].slice(-8));
        lastStage = nextStage;
      }
    }

    update();
    intervalId = window.setInterval(update, reduceMotion ? 150 : 60);

    return () => {
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [phase, reduceMotion]);

  async function chooseFile(selectedFile) {
    if (!selectedFile) return;
    const requestId = ++validationRequestRef.current;
    setError("");
    setValidationError(null);
    setHistoryWarning("");
    setDownloadError("");
    setHotspot(null);
    setHotspotError("");
    setResult(null);
    setDimensions(null);
    setProgress(0);
    setStageIndex(0);
    setLogs([]);
    setViewMode("original");
    setFile(selectedFile);
    setPreview("");
    setPhase("validating");

    const validation = await validateBrainMri(selectedFile);
    if (requestId !== validationRequestRef.current) return;
    setDimensions(validation.dimensions || null);
    if (validation.dimensions) setPreview(URL.createObjectURL(selectedFile));
    if (!validation.valid) {
      const inputError = { ...validation, source: "frontend" };
      setValidationError(inputError);
      setError(inputError.message);
      setPhase("invalid");
      return;
    }

    setPreview(URL.createObjectURL(selectedFile));
    setPhase("ready");
  }

  function openFilePicker() {
    if (loading || !inputRef.current) return;
    inputRef.current.value = "";
    inputRef.current.click();
  }

  function clearScan() {
    validationRequestRef.current += 1;
    if (inputRef.current) inputRef.current.value = "";
    setFile(null);
    setPreview("");
    setDimensions(null);
    setResult(null);
    setError("");
    setValidationError(null);
    setHotspot(null);
    setHotspotError("");
    setHistoryWarning("");
    setDownloadError("");
    setProgress(0);
    setStageIndex(0);
    setLogs([]);
    setViewMode("original");
    setPhase("idle");
  }

  async function runAnalysis() {
    if (!file || loading || validationError) return;
    const sourceFile = file;
    const apiStartedAt = performance.now();
    setLoading(true);
    setError("");
    setValidationError(null);
    setHistoryWarning("");
    setDownloadError("");
    setResult(null);
    setHotspot(null);
    setHotspotError("");
    setProgress(0);
    setStageIndex(0);
    setViewMode("original");
    setLogs([
      `[OK] Image loaded: ${dimensions ? `${dimensions.width}x${dimensions.height}` : sourceFile.name}`,
      "[NET] Upload sent to inference API",
    ]);
    setPhase("scanning");

    const apiRequest = analyzeImage(sourceFile).then(
      (data) => ({ data, latencyMs: Math.round(performance.now() - apiStartedAt) }),
      (requestError) => ({ requestError, latencyMs: Math.round(performance.now() - apiStartedAt) }),
    );

    try {
      const [response] = await Promise.all([apiRequest, wait(MIN_SCAN_DURATION)]);
      if (response.requestError) throw response.requestError;

      const completedResult = {
        ...response.data,
        latencyMs: response.latencyMs,
        scannedAt: new Date().toISOString(),
      };
      setResult(completedResult);
      setProgress(100);
      setStageIndex(SCAN_STAGES.length - 1);
      setPhase("complete");
      setViewMode("overlay");
      setLogs((current) => [...current, "[OK] Model prediction received", "[OK] Grad-CAM visualization received", "[OK] Report data prepared"].slice(-8));

      try {
        recordScan(response.data, response.latencyMs);
      } catch (saveError) {
        setHistoryWarning(saveError.message);
      }

      try {
        setHotspot(await locateHeatmapPeak(response.data.gradcam_heatmap));
      } catch (peakError) {
        setHotspotError(peakError.message);
      }
    } catch (requestError) {
      const inputError = getValidationError(requestError);
      if (inputError) {
        setProgress(0);
        setStageIndex(0);
        setValidationError(inputError);
        setError(inputError.message);
        setPhase("invalid");
        setLogs((current) => [...current, `[REJECT] ${inputError.error_code}`].slice(-8));
        return;
      }
      const message = getErrorMessage(requestError);
      setError(message);
      setPhase("failed");
      setLogs((current) => [...current, `[ERR] ${message.slice(0, 100)}`].slice(-8));
    } finally {
      setLoading(false);
    }
  }

  function downloadReport() {
    try {
      downloadScanReport({ fileName: file.name, modelName: health?.model_loaded ? modelInfo?.name : "", result });
      setDownloadError("");
    } catch (reportError) {
      setDownloadError(`PDF report could not be created: ${reportError.message}`);
    }
  }

  function handleImageLoad(event) {
    setDimensions({
      width: event.currentTarget.naturalWidth,
      height: event.currentTarget.naturalHeight,
    });
  }

  function retryScan() {
    if (validationError?.source === "frontend") {
      openFilePicker();
      return;
    }
    runAnalysis();
  }

  return (
    <div className="page analyze-page">
      <header className="console-heading">
        <div>
          <div className="console-eyebrow"><span /> NEUROSCAN / IMAGING SUITE</div>
          <h1>MRI Analysis Console</h1>
          <p>AI-assisted MRI research workflow with model-generated visual explanations.</p>
        </div>
        <div className={`api-status-chip ${health?.model_loaded ? "is-online" : "is-offline"}`} role="status" aria-live="polite">
          <Activity size={15} /><span>{statusLabel}</span>
        </div>
      </header>

      <input
        ref={inputRef}
        className="scanner-file-input"
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        disabled={loading}
        aria-label="Choose an MRI image"
        aria-describedby="scanner-accepted-hint"
        onChange={(event) => {
          chooseFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      <section className="scanner-workspace">
        <ScannerBay
          file={file}
          preview={preview}
          dimensions={dimensions}
          phase={phase}
          progress={progress}
          result={result}
          viewMode={viewMode}
          hotspot={hotspot}
          error={error}
          validationError={validationError}
          onBrowse={openFilePicker}
          onDrop={chooseFile}
          onImageLoad={handleImageLoad}
          onRun={runAnalysis}
          onRetry={retryScan}
        />
        <BrainViewer3D phase={phase} progress={progress} stageIndex={stageIndex} logs={logs} />
      </section>

      <ResultPanel
        phase={phase}
        result={result}
        error={error}
        sourceName={file?.name || "Selected image"}
        viewMode={viewMode}
        downloadError={downloadError}
        historyWarning={historyWarning}
        onViewModeChange={setViewMode}
        onDownloadReport={downloadReport}
        onScanAnother={clearScan}
        onReplace={openFilePicker}
        onRetry={file ? runAnalysis : openFilePicker}
      />
      {hotspotError && phase === "complete" && <p className="hotspot-note" role="status">{hotspotError}</p>}

      <p className="analysis-disclaimer"><strong>AI-assisted result. Not a medical diagnosis.</strong> Consult a qualified radiologist.</p>
    </div>
  );
}
