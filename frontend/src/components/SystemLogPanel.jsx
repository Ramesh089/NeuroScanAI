export default function SystemLogPanel({ entries = [] }) {
  const latestEntries = entries.slice(0, 6);

  return (
    <section className="system-log-panel" aria-label="Recent client-observed service status events">
      <div className="system-log-heading">
        <small>SYSTEM LOG</small>
        <span>{latestEntries.length} RECENT EVENTS</span>
      </div>
      <div className="system-log-window" role="log" tabIndex={0} aria-live="polite" aria-relevant="additions text" aria-atomic="false">
        {latestEntries.length ? latestEntries.map((entry, index) => (
          <p key={`${entry}-${index}`}>{entry}</p>
        )) : <p className="system-log-idle">[WAIT] Awaiting first health check</p>}
        <span className="system-log-cursor" aria-hidden="true" />
      </div>
    </section>
  );
}
