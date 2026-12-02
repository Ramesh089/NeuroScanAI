import { useEffect, useRef, useState } from "react";
import { getHealth, getModelInfo } from "../services/api";

function describeError(error) {
  return error.response?.data?.detail || error.message || "Request failed.";
}

export function useSystemStatus() {
  const [health, setHealth] = useState(null);
  const [modelInfo, setModelInfo] = useState(null);
  const [apiError, setApiError] = useState("");
  const [modelInfoError, setModelInfoError] = useState("");
  const [healthLatencyMs, setHealthLatencyMs] = useState(null);
  const [latencyHistory, setLatencyHistory] = useState([]);
  const [healthChecksPassed, setHealthChecksPassed] = useState(0);
  const [lastCheckedAt, setLastCheckedAt] = useState(null);
  const [systemLog, setSystemLog] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const refreshRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function refresh() {
      setRefreshing(true);
      const requestStartedAt = performance.now();
      const healthRequest = getHealth().then(
        (value) => ({
          status: "fulfilled",
          value,
          latencyMs: Math.round((performance.now() - requestStartedAt) * 10) / 10,
        }),
        (reason) => ({
          status: "rejected",
          reason,
          latencyMs: Math.round((performance.now() - requestStartedAt) * 10) / 10,
        }),
      );
      const modelRequest = getModelInfo().then(
        (value) => ({ status: "fulfilled", value }),
        (reason) => ({ status: "rejected", reason }),
      );
      const [healthResult, modelResult] = await Promise.all([healthRequest, modelRequest]);
      if (!active) return;

      const checkedAt = new Date();
      setLastCheckedAt(checkedAt.toISOString());
      if (healthResult.status === "fulfilled") {
        setHealth(healthResult.value);
        setApiError("");
        const latencyMs = Math.round(healthResult.latencyMs * 10) / 10;
        setHealthLatencyMs(latencyMs);
        setLatencyHistory((current) => [...current, latencyMs].slice(-16));
        if (healthResult.value.status === "ok") {
          setHealthChecksPassed((current) => current + 1);
        }
      } else {
        setHealth(null);
        setApiError(describeError(healthResult.reason));
      }

      if (modelResult.status === "fulfilled") {
        setModelInfo(modelResult.value);
        setModelInfoError("");
      } else {
        setModelInfo(null);
        setModelInfoError(describeError(modelResult.reason));
      }

      const time = checkedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const entries = healthResult.status === "fulfilled"
        ? healthResult.value.model_loaded
          ? [`[OK] Model loaded · ${time}`, `[OK] Health check passed · ${time}`]
          : [`[WARN] API reachable; model unavailable · ${time}`]
        : [`[ERR] Health check failed · ${time}`];
      if (modelResult.status === "rejected") entries.push(`[ERR] Model metadata unavailable · ${time}`);
      setSystemLog((current) => [...entries, ...current].slice(0, 8));
      setRefreshing(false);
    }

    refreshRef.current = refresh;
    refresh();
    const intervalId = window.setInterval(refresh, 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      refreshRef.current = null;
    };
  }, []);

  function retry() {
    if (refreshRef.current) refreshRef.current();
  }

  return {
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
  };
}
