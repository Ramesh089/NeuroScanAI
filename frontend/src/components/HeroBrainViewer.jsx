import { Component, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useReducedMotion } from "framer-motion";

function createBrainData() {
  const positions = [];
  const colors = [];
  const linePositions = [];
  const nodePositions = [];
  const signalPath = [];
  const pointsPerHemisphere = 720;

  for (const side of [-1, 1]) {
    const hemisphere = [];
    for (let index = 0; index < pointsPerHemisphere; index += 1) {
      const vertical = 1 - (2 * (index + 0.5)) / pointsPerHemisphere;
      const radial = Math.sqrt(1 - vertical * vertical);
      const angle = index * 2.399963229728653;
      const folds = 0.94
        + 0.045 * Math.sin(angle * 5.2 + vertical * 14 + side)
        + 0.025 * Math.sin(angle * 2.7 - vertical * 19);
      const point = [
        side * 0.355 + Math.cos(angle) * radial * 0.345 * folds,
        0.08 + vertical * 0.66 * folds,
        Math.sin(angle) * radial * 0.455 * folds,
      ];

      positions.push(...point);
      colors.push(0.08, 0.46, 0.48);
      hemisphere.push(point);

      if (index % 16 === 0) {
        nodePositions.push(...point);
        if (index < 240) signalPath.push(point);
      }
    }

    for (let index = 0; index < hemisphere.length; index += 1) {
      for (const step of [1, 5, 12]) {
        const nextIndex = index + step;
        if (nextIndex >= hemisphere.length) continue;
        const from = hemisphere[index];
        const to = hemisphere[nextIndex];
        const dx = from[0] - to[0];
        const dy = from[1] - to[1];
        const dz = from[2] - to[2];
        if (dx * dx + dy * dy + dz * dz < 0.12) linePositions.push(...from, ...to);
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    lines: new Float32Array(linePositions),
    nodes: new Float32Array(nodePositions),
    signalPath,
  };
}

function BrainPointCloud({ targetTilt, reduceMotion }) {
  const groupRef = useRef(null);
  const nodesRef = useRef(null);
  const signalRef = useRef(null);
  const data = useMemo(createBrainData, []);
  const pathVectors = useMemo(
    () => data.signalPath.map((point) => new THREE.Vector3(...point)),
    [data.signalPath],
  );

  useFrame((state, delta) => {
    if (reduceMotion) return;

    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.095;
      groupRef.current.rotation.x += (targetTilt.current.y * 0.13 - groupRef.current.rotation.x) * Math.min(1, delta * 2.5);
      groupRef.current.rotation.z += (-targetTilt.current.x * 0.08 - groupRef.current.rotation.z) * Math.min(1, delta * 2.5);
    }

    if (nodesRef.current) {
      const colors = nodesRef.current.geometry.attributes.color;
      const elapsed = state.clock.elapsedTime;
      for (let index = 0; index < colors.count; index += 1) {
        const pulse = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(elapsed * 2.2 - index * 0.42));
        colors.setXYZ(index, 0.16 + pulse * 0.2, 0.62 + pulse * 0.34, 0.66 + pulse * 0.3);
      }
      colors.needsUpdate = true;
    }

    if (signalRef.current && pathVectors.length > 1) {
      const position = (state.clock.elapsedTime * 12) % pathVectors.length;
      const index = Math.floor(position);
      const next = (index + 1) % pathVectors.length;
      signalRef.current.position.lerpVectors(pathVectors[index], pathVectors[next], position - index);
    }
  });

  return (
    <group ref={groupRef} scale={1.04}>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[data.positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[data.colors, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.012} vertexColors transparent opacity={0.78} sizeAttenuation depthWrite={false} />
      </points>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[data.lines, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#39c9c4" transparent opacity={0.2} depthWrite={false} />
      </lineSegments>
      <points ref={nodesRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[data.nodes, 3]} />
          <bufferAttribute
            attach="attributes-color"
            args={[new Float32Array(data.nodes.length).fill(0.7), 3]}
          />
        </bufferGeometry>
        <pointsMaterial size={0.027} vertexColors transparent opacity={0.95} sizeAttenuation depthWrite={false} />
      </points>
      <mesh position={[0, -0.46, -0.2]} scale={[0.34, 0.19, 0.24]}>
        <sphereGeometry args={[1, 20, 12]} />
        <meshBasicMaterial color="#228d91" wireframe transparent opacity={0.35} />
      </mesh>
      <mesh position={[0, -0.57, 0.02]} rotation={[0.14, 0, 0]}>
        <capsuleGeometry args={[0.075, 0.26, 5, 10]} />
        <meshBasicMaterial color="#43bcb7" wireframe transparent opacity={0.42} />
      </mesh>
      <mesh ref={signalRef}>
        <sphereGeometry args={[0.022, 8, 8]} />
        <meshBasicMaterial color="#c2fff5" />
      </mesh>
    </group>
  );
}

function StaticBrainIllustration() {
  return (
    <svg className="hero-brain-fallback" viewBox="0 0 240 180" role="img" aria-label="Static procedural brain illustration">
      <defs>
        <radialGradient id="brain-glow"><stop stopColor="#5eead4" stopOpacity=".24" /><stop offset="1" stopColor="#5eead4" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="120" cy="90" rx="98" ry="78" fill="url(#brain-glow)" />
      <g fill="none" stroke="#57cfc4" strokeLinecap="round" strokeWidth="1.25" opacity=".8">
        <path d="M119 35C98 18 68 29 62 49 37 52 35 82 48 94 37 119 56 143 77 139 91 158 111 145 119 128M121 35c21-17 51-6 57 14 25 3 27 33 14 45 11 25-8 49-29 45-14 19-34 6-42-13M120 32v104" />
        <path d="M69 56c13-8 25-2 26 9 2 9-7 12-15 9M52 87c16-12 30-7 32 4 2 11-7 14-17 13M74 119c14-10 27-6 29 4M171 56c-13-8-25-2-26 9-2 9 7 12 15 9M188 87c-16-12-30-7-32 4-2 11 7 14 17 13M166 119c-14-10-27-6-29 4" />
        <path d="M91 145c8 5 18 6 29 4m29-4c-8 5-18 6-29 4" opacity=".55" />
      </g>
    </svg>
  );
}

class BrainCanvasBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error("The 3D brain viewer failed; showing its static fallback.", error);
  }

  render() {
    return this.state.failed ? <StaticBrainIllustration /> : this.props.children;
  }
}

function BrainSkeleton() {
  return <div className="brain-canvas-skeleton" aria-label="Loading brain visualization" role="status"><span /></div>;
}

export default function HeroBrainViewer() {
  const reduceMotion = useReducedMotion();
  const targetTilt = useRef({ x: 0, y: 0 });
  const [webglAvailable, setWebglAvailable] = useState(null);

  useEffect(() => {
    let available = false;
    try {
      const canvas = document.createElement("canvas");
      available = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch {
      available = false;
    }
    setWebglAvailable(available);
  }, []);

  function handlePointerMove(event) {
    if (reduceMotion) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    targetTilt.current.x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
    targetTilt.current.y = ((event.clientY - bounds.top) / bounds.height - 0.5) * -2;
  }

  return (
    <div
      className="hero-brain-visual"
      aria-label="Procedural rotating brain visualization"
      onPointerMove={handlePointerMove}
      onPointerLeave={() => { targetTilt.current.x = 0; targetTilt.current.y = 0; }}
    >
      <div className="brain-halo" />
      <div className="brain-light-cone" />
      <div className="brain-base-grid" />
      <div className="brain-base-ring brain-base-ring-outer" />
      <div className="brain-base-ring brain-base-ring-inner" />
      <div className="brain-base-core" />
      <div className="brain-canvas-stage">
        {webglAvailable === null ? (
          <BrainSkeleton />
        ) : webglAvailable ? (
          <BrainCanvasBoundary>
            <Canvas
              camera={{ position: [0, 0, 2.75], fov: 40 }}
              dpr={[1, 1.5]}
              frameloop={reduceMotion ? "demand" : "always"}
              gl={{ alpha: true, antialias: false, powerPreference: "low-power" }}
              fallback={<StaticBrainIllustration />}
              aria-label="Interactive procedural brain point cloud"
            >
              <ambientLight intensity={0.85} />
              <pointLight position={[2, 2, 3]} intensity={3} color="#6fffea" />
              <BrainPointCloud targetTilt={targetTilt} reduceMotion={reduceMotion} />
            </Canvas>
          </BrainCanvasBoundary>
        ) : (
          <StaticBrainIllustration />
        )}
      </div>
      <div className="brain-annotation annotation-frontal"><span />FRONTAL LOBE</div>
      <div className="brain-annotation annotation-temporal"><span />TEMPORAL LOBE</div>
      <div className="brain-annotation annotation-cerebellum"><span />CEREBELLUM</div>
      <div className="brain-annotation annotation-stem"><span />BRAIN STEM</div>
      <div className="brain-target-reticle" aria-hidden="true"><i /><b /></div>
    </div>
  );
}
