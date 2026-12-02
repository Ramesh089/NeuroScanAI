import { useEffect, useState } from "react";

export default function ScanLog({ lines, phase }) {
  const [typedLine, setTypedLine] = useState("");
  const latestLine = lines.at(-1) || "";

  useEffect(() => {
    if (!latestLine) {
      setTypedLine("");
      return undefined;
    }

    let index = 0;
    setTypedLine("");
    const timerId = window.setInterval(() => {
      index += 2;
      setTypedLine(latestLine.slice(0, index));
      if (index >= latestLine.length) window.clearInterval(timerId);
    }, 12);
    return () => window.clearInterval(timerId);
  }, [latestLine]);

  return (
    <div className="scan-log" role="log" aria-live="polite" aria-label="Scan progress log">
      <div className="terminal-heading"><span>SEQUENCE LOG</span><i className={phase === "scanning" ? "terminal-live" : ""} /></div>
      <div className="terminal-lines">
        {lines.length === 0 ? (
          <span className="terminal-empty">Awaiting an MRI upload…</span>
        ) : (
          <>
            {lines.slice(0, -1).slice(-5).map((line, index) => (
              <span className={line.startsWith("[ERR]") ? "terminal-error" : ""} key={`${line}-${index}`}>{line}</span>
            ))}
            <span className={latestLine.startsWith("[ERR]") ? "terminal-error" : ""}>
              {typedLine}<i className="terminal-cursor" />
            </span>
          </>
        )}
      </div>
    </div>
  );
}
