import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Activity, Cpu } from "lucide-react";
import * as THREE from "three";
import { useReducedMotion } from "framer-motion";
import ScanLog from "./ScanLog";

const SCAN_STAGES = [
  "Preprocessing image",
  "Normalizing intensity",
  "Extracting features",
  "Running CNN inference",
  "Generating Grad-CAM heatmap",
  "Finalizing report",
];

function createBrainGeometry() {
  const positions = [];
  const colors = [];
  const hemisphereSize = 126;
  const pointsByHemisphere = [];

  for (const side of [-1, 1]) {
    const hemispherePoints = [];
    for (let index = 0; index < hemisphereSize; index += 1) {
      const vertical = 1 - (2 * (index + 0.5)) / hemisphereSize;
      const radial = Math.sqrt(1 - vertical * vertical);
      const angle = index * 2.399963229728653;
      const surface = 0.91 + 0.09 * Math.sin(index * 3.17 + side);
      const point = [
        side * 0.31 + Math.cos(angle) * radial * 0.43 * surface,
        vertical * 0.69 + 0.025 * Math.sin(angle * 2),
        Math.sin(angle) * radial * 0.38 * surface,
      ];
      positions.push(...point);
      colors.push(0.08, 0.47, 0.51);
      hemispherePoints.push(point);
    }
    pointsByHemisphere.push(hemispherePoints);
  }

  const linePositions = [];
  for (const points of pointsByHemisphere) {
    for (let index = 0; index < points.length; index += 1) {
      for (let next = index + 1; next < Math.min(index + 11, points.length); next += 1) {
        const from = points[index];
        const to = points[next];
        const dx = from[0] - to[0];
        const dy = from[1] - to[1];
        const dz = from[2] - to[2];
        if (dx * dx + dy * dy + dz * dz < 0.052) linePositions.push(...from, ...to);
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    lines: new Float32Array(linePositions),
  };
}

function BrainPointCloud({ progress, scanning, complete, reduceMotion }) {
  const groupRef = useRef();
  const pointsRef = useRef();
  const geometryData = useMemo(createBrainGeometry, []);
  const coldColor = useMemo(() => new THREE.Color("#147f86"), []);
  const hotColor = useMemo(() => new THREE.Color("#5eead4"), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    if (!scanning && !complete && reduceMotion) return;
    if (groupRef.current && !reduceMotion) {
      groupRef.current.rotation.y += delta * (scanning ? 0.19 : 0.075);
      groupRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.35) * 0.055;
    }
    if (!pointsRef.current) return;

    const colorAttribute = pointsRef.current.geometry.attributes.color;
    const positionAttribute = pointsRef.current.geometry.attributes.position;
    const elapsed = state.clock.elapsedTime;
    const sweepY = progress >= 90
      ? Math.sin(elapsed * 1.4) * 0.62
      : -0.69 + (progress / 100) * 1.38;

    for (let index = 0; index < positionAttribute.count; index += 1) {
      const y = positionAttribute.getY(index);
      let glow;
      if (scanning) {
        glow = Math.max(0, 1 - Math.abs(y - sweepY) / 0.3);
      } else if (complete) {
        glow = reduceMotion ? 0.34 : 0.24 + 0.12 * Math.sin(elapsed * 1.2 + index * 0.08);
      } else {
        glow = reduceMotion ? 0.12 : 0.12 + 0.12 * Math.sin(elapsed * 0.8 + index * 0.08);
      }
      const color = scratchColor.copy(coldColor).lerp(hotColor, Math.max(0, glow));
      colorAttribute.setXYZ(index, color.r, color.g, color.b);
    }
    colorAttribute.needsUpdate = true;
  });

  return (
    <group ref={groupRef} scale={1.18}>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[geometryData.lines, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#1eb7b4" transparent opacity={0.38} />
      </lineSegments>
      <points ref={pointsRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[geometryData.positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[geometryData.colors, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.027} vertexColors transparent opacity={0.96} sizeAttenuation depthWrite={false} />
      </points>
      <mesh position={[0, 0, -0.05]}>
        <sphereGeometry args={[0.06, 12, 12]} />
        <meshBasicMaterial color="#b5fff4" transparent opacity={0.42} />
      </mesh>
    </group>
  );
}

function StageProgress({ phase, progress, stageIndex }) {
  const complete = phase === "complete";
  const scanning = phase === "scanning";
  const activeStage = scanning ? stageIndex : complete ? SCAN_STAGES.length - 1 : -1;

  return (
    <div className="stage-progress">
      <div className="stage-progress-heading">
        <span>VISUAL SCAN SEQUENCE</span>
        <b>{scanning ? `${Math.round(progress)}%` : complete ? "100%" : phase === "failed" ? "FAILED" : "READY"}</b>
      </div>
      <div className="stage-progress-track" role="progressbar" aria-label="Visual scan sequence progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress)}>
        <div style={{ width: `${progress}%` }} />
      </div>
      <ol className="stage-list">
        {SCAN_STAGES.map((stage, index) => {
          const state = complete || index < activeStage ? "complete" : index === activeStage ? "current" : "";
          return <li className={state} key={stage}><i />{stage}</li>;
        })}
      </ol>
    </div>
  );
}

export default function BrainViewer3D({ phase, progress, stageIndex, logs }) {
  const reduceMotion = useReducedMotion();
  const scanning = phase === "scanning";
  const complete = phase === "complete";
  const status = scanning ? "ANALYZING" : complete ? "COMPLETE" : phase === "failed" ? "FAILED" : "STANDBY";
  const encodedProgress = Math.max(0, Math.round(progress)).toString(16).padStart(2, "0").toUpperCase();

  return (
    <aside className={`brain-panel glass-panel ${scanning ? "brain-active" : ""}`} aria-label="Scan telemetry">
      <div className="brain-panel-header">
        <div><small>NEURAL FEATURE MAP</small><h2>Inference telemetry</h2></div>
        <span className={`analysis-badge ${scanning ? "badge-active" : phase === "failed" ? "badge-failed" : ""}`} aria-live="polite"><i />{status}</span>
      </div>

      <div className="brain-viewer">
        <div className="brain-orbit orbit-a" />
        <div className="brain-orbit orbit-b" />
        <Canvas
          camera={{ position: [0, 0, 2.8], fov: 40 }}
          dpr={[1, 1.5]}
          gl={{ alpha: true, antialias: false, powerPreference: "low-power" }}
          aria-label="Procedural rotating brain point-cloud visualization"
        >
          <ambientLight intensity={0.7} />
          <BrainPointCloud progress={progress} scanning={scanning} complete={complete} reduceMotion={reduceMotion} />
        </Canvas>
        <span className="brain-axis axis-x">X</span><span className="brain-axis axis-y">Y</span>
        <span className="brain-caption">PROCEDURAL FEATURE MAP · NOT A PATIENT IMAGE</span>
      </div>

      <div className="telemetry-strip">
        <div className="signal-widget">
          <div className="signal-label"><Activity size={13} /><span>SIGNAL TRACE</span><b>{scanning ? "LIVE" : "IDLE"}</b></div>
          <svg viewBox="0 0 220 42" role="img" aria-label="Decorative scan sequence waveform">
            <path className="signal-gridline" d="M0 21H220" />
            <path className={`signal-wave ${scanning ? "wave-active" : ""}`} d="M0 22H22L29 20L34 24L41 8L49 34L56 17L62 22H82L88 20L94 24L101 11L108 31L115 18L121 22H145L151 19L157 23L164 7L171 35L178 18L184 22H220" />
          </svg>
        </div>
        <div className="data-stream" aria-label="Progress encoded as hexadecimal">
          <Cpu size={13} /><span>SEQ 0x{encodedProgress}</span><b>{Math.round(progress)}%</b>
        </div>
      </div>

      <StageProgress phase={phase} progress={progress} stageIndex={stageIndex} />
      <ScanLog lines={logs} phase={phase} />
      <p className="telemetry-disclaimer">Stage labels visualize the scan sequence; the model API returns the completed result, not live internal progress.</p>
    </aside>
  );
}
