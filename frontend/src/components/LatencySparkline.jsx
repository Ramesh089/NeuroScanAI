export default function LatencySparkline({ values = [] }) {
  const width = 180;
  const height = 48;
  const inset = 4;
  const samples = values.slice(-16);
  const pointCount = Math.max(8, samples.length);
  const sourceMin = samples.length ? Math.min(...samples) : 0;
  const sourceMax = samples.length ? Math.max(...samples) : 1;
  const padding = sourceMax === sourceMin ? Math.max(sourceMax * 0.12, 0.5) : (sourceMax - sourceMin) * 0.12;
  const minimum = sourceMin - padding;
  const range = sourceMax - sourceMin + padding * 2;
  const points = Array.from({ length: pointCount }, (_, index) => {
    const position = pointCount < 2 ? 0 : (index / (pointCount - 1)) * Math.max(samples.length - 1, 0);
    const lowerIndex = Math.floor(position);
    const upperIndex = Math.min(lowerIndex + 1, samples.length - 1);
    const fraction = position - lowerIndex;
    const value = samples.length
      ? samples[lowerIndex] + ((samples[upperIndex] - samples[lowerIndex]) * fraction)
      : minimum + (range / 2);
    const x = inset + (index / (pointCount - 1)) * (width - inset * 2);
    const y = height - inset - ((value - minimum) / range) * (height - inset * 2);
    return { x, y };
  });
  const linePath = points.map(({ x, y }, index) => `${index ? "L" : "M"}${x},${y}`).join(" ");
  const areaPath = `${linePath} L${width - inset},${height - inset} L${inset},${height - inset} Z`;

  return (
    <svg
      className="latency-sparkline"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={samples.length ? `Latency trend, interpolated from ${samples.length} observed health checks: ${samples.join(", ")} milliseconds` : "No successful API latency samples yet"}
    >
      <defs>
        <linearGradient id="latency-area-gradient" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#5eead4" stopOpacity=".34" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity=".015" />
        </linearGradient>
      </defs>
      <path d={areaPath} className="sparkline-area" />
      <path d={linePath} className="sparkline-line" />
      {samples.length > 0 && <circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="2.7" className="sparkline-point" />}
    </svg>
  );
}
