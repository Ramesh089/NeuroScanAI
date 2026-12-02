const STORAGE_KEY = "neuroscan.scan-history.v1";
export const UPDATED_EVENT = "neuroscan:scan-history-updated";

function isScanRecord(value) {
  return value
    && typeof value.id === "string"
    && typeof value.scannedAt === "string"
    && typeof value.predictedClass === "string"
    && Number.isFinite(value.confidence)
    && Number.isFinite(value.latencyMs)
    && value.probabilities
    && typeof value.probabilities === "object"
    && !Array.isArray(value.probabilities)
    && Object.values(value.probabilities).every(Number.isFinite);
}

export function readScanHistory() {
  let serialized;
  try {
    serialized = window.localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    throw new Error("Could not access scan history in this browser.", { cause: error });
  }

  if (serialized === null) return [];

  let scans;
  try {
    scans = JSON.parse(serialized);
  } catch (error) {
    throw new Error("Saved scan history is invalid JSON.", { cause: error });
  }

  if (!Array.isArray(scans) || !scans.every(isScanRecord)) {
    throw new Error("Saved scan history has an unexpected format.");
  }
  return scans;
}

export function recordScan(result, latencyMs) {
  if (
    typeof result.predicted_class !== "string"
    || !Number.isFinite(result.confidence)
    || !result.probabilities
    || typeof result.probabilities !== "object"
  ) {
    throw new Error("The completed scan response is missing prediction data.");
  }

  const scan = {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    scannedAt: new Date().toISOString(),
    predictedClass: result.predicted_class,
    confidence: result.confidence,
    probabilities: result.probabilities,
    latencyMs,
  };

  try {
    const scans = readScanHistory();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([scan, ...scans]));
    window.dispatchEvent(new Event(UPDATED_EVENT));
  } catch (error) {
    throw new Error(`Scan completed, but its history could not be saved: ${error.message}`, { cause: error });
  }
  return scan;
}
