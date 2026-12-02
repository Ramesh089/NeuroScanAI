import { useEffect, useState } from "react";
import { readScanHistory, UPDATED_EVENT } from "../services/scanHistory";

export function useScanHistory() {
  const [scans, setScans] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    function refresh() {
      try {
        setScans(readScanHistory());
        setError("");
      } catch (historyError) {
        setScans(null);
        setError(historyError.message);
      }
    }

    refresh();
    window.addEventListener(UPDATED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(UPDATED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  return { scans: scans ?? [], loading: scans === null && !error, error };
}
