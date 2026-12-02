const RADIUS = 34;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function ClassDonut({ distribution, total, loading, error }) {
  let offset = 0;

  return (
    <div className="class-donut-wrap">
      <div className="class-donut" role="img" aria-label={loading ? "Loading class distribution" : error ? "Class distribution unavailable" : `Class distribution across ${total} saved scans`}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="donut-track" cx="50" cy="50" r={RADIUS} />
          {total > 0 && distribution.map((item) => {
            const fraction = item.count / total;
            const segmentOffset = offset;
            offset += fraction * CIRCUMFERENCE;
            return (
              <circle
                key={item.name}
                className="donut-segment"
                cx="50"
                cy="50"
                r={RADIUS}
                stroke={item.color}
                strokeDasharray={`${fraction * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
                strokeDashoffset={-segmentOffset}
              />
            );
          })}
        </svg>
        <div><strong>{loading || error ? "—" : total}</strong><span>{loading ? "LOADING" : error ? "UNAVAILABLE" : "SCANS"}</span></div>
      </div>
      <div className="class-donut-legend">
        {error ? (
          <p>Saved scan distribution is unavailable.</p>
        ) : loading ? (
          <p>Loading saved scan distribution…</p>
        ) : total === 0 ? (
          <p>No completed scans saved in this browser yet.</p>
        ) : (
          distribution.map((item) => (
            <div className="donut-legend-row" key={item.name}>
              <div className="donut-legend-copy">
                <span className="donut-legend-name"><i style={{ background: item.color }} />{item.name}</span>
                <span className="donut-legend-count">{item.count.toLocaleString()}</span>
                <b>{item.percentage}%</b>
              </div>
              <div className="donut-legend-track" aria-hidden="true">
                <i style={{ width: `${item.percentage}%`, background: item.color }} />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
