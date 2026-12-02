import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function ConfidenceGauge({ confidence, tone = "normal" }) {
  const reduceMotion = useReducedMotion();
  const target = Math.min(100, Math.max(0, Number(confidence) || 0));
  const [displayValue, setDisplayValue] = useState(reduceMotion ? target : 0);

  useEffect(() => {
    if (reduceMotion) {
      setDisplayValue(target);
      return undefined;
    }

    let frameId;
    const startedAt = performance.now();
    const duration = 1100;

    function update(now) {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - ((1 - progress) ** 3);
      setDisplayValue(target * eased);
      if (progress < 1) frameId = requestAnimationFrame(update);
    }

    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, [reduceMotion, target]);

  return (
    <div className={`confidence-gauge tone-${tone}`} role="img" aria-label={`Model confidence ${target.toFixed(2)} percent`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="gauge-track" cx="50" cy="50" r={RADIUS} />
        <motion.circle
          className="gauge-value"
          cx="50"
          cy="50"
          r={RADIUS}
          initial={{ strokeDashoffset: CIRCUMFERENCE }}
          animate={{ strokeDashoffset: CIRCUMFERENCE * (1 - target / 100) }}
          transition={{ duration: reduceMotion ? 0 : 1.1, ease: "easeOut" }}
          style={{ strokeDasharray: CIRCUMFERENCE }}
        />
      </svg>
      <div className="gauge-reading">
        <strong>{displayValue.toFixed(2)}<small>%</small></strong>
        <span>CONFIDENCE</span>
      </div>
    </div>
  );
}
