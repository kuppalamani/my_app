"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";

export interface SceneProject { slug: string; title: string }
interface Props { projects: SceneProject[]; selected: string | null; onSelect: (slug: string) => void; lite: boolean; still: boolean }

const SIGNAL = new THREE.Color("#f04a44");
const VIOLET = new THREE.Color("#ff7a75");
const INK = new THREE.Color("#a6a6a6");

/** Fibonacci sphere: evenly spread service nodes. */
function spherePoints(n: number, r: number) {
  const pts: THREE.Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const rad = Math.sqrt(1 - y * y);
    pts.push(new THREE.Vector3(Math.cos(golden * i) * rad * r, y * r, Math.sin(golden * i) * rad * r));
  }
  return pts;
}

/** Connect each node to its two nearest neighbours — reads as a service mesh, not a hairball. */
function meshEdges(pts: THREE.Vector3[]) {
  const edges: Array<[THREE.Vector3, THREE.Vector3]> = [];
  const seen = new Set<string>();
  pts.forEach((p, i) => {
    pts.map((q, j) => ({ j, d: p.distanceTo(q) })).filter((x) => x.j !== i).sort((a, b) => a.d - b.d).slice(0, 2)
      .forEach(({ j }) => {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!seen.has(key)) { seen.add(key); edges.push([p, pts[j]!]); }
      });
  });
  return edges;
}

function Packets({ edges, count }: { edges: Array<[THREE.Vector3, THREE.Vector3]>; count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => Array.from({ length: count }, (_, i) => ({ edge: (i * 7) % edges.length, offset: Math.random(), speed: 0.12 + Math.random() * 0.18 })), [count, edges.length]);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    seeds.forEach((s, i) => {
      const [a, b] = edges[s.edge]!;
      v.lerpVectors(a, b, (clock.elapsedTime * s.speed + s.offset) % 1);
      m.makeTranslation(v.x, v.y, v.z);
      ref.current!.setMatrixAt(i, m);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <sphereGeometry args={[0.025, 8, 8]} />
      <meshBasicMaterial color={SIGNAL} toneMapped={false} />
    </instancedMesh>
  );
}

function ProjectCrystal({ position, active, onSelect, label }: { position: THREE.Vector3; active: boolean; onSelect: () => void; label: string }) {
  const ref = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(false);
  useFrame((_, dt) => {
    if (!ref.current) return;
    ref.current.rotation.y += dt * (active || hover ? 1.2 : 0.35);
    const target = active ? 1.45 : hover ? 1.25 : 1;
    ref.current.scale.lerp(new THREE.Vector3(target, target, target), 0.12);
  });
  return (
    <mesh
      ref={ref} position={position} name={label}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}
    >
      <octahedronGeometry args={[0.34, 0]} />
      <meshPhysicalMaterial color={active ? SIGNAL : "#e8e8e8"} transmission={0.85} thickness={0.6} roughness={0.08} ior={1.4} emissive={active ? SIGNAL : VIOLET} emissiveIntensity={active ? 0.9 : 0.45} />
    </mesh>
  );
}

function Rig({ children, still }: { children: React.ReactNode; still: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ pointer }, dt) => {
    if (!g.current || still) return;
    g.current.rotation.y += dt * 0.05;
    g.current.rotation.x = THREE.MathUtils.lerp(g.current.rotation.x, pointer.y * 0.15, 0.04);
  });
  return <group ref={g}>{children}</group>;
}

export default function Constellation3D({ projects, selected, onSelect, lite, still }: Props) {
  const nodes = useMemo(() => spherePoints(lite ? 18 : 34, 2.2), [lite]);
  const edges = useMemo(() => meshEdges(nodes), [nodes]);
  // Milestones on an inner ring (violet); projects on an outer orbit (glass crystals).
  const milestones = useMemo(() => Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * 1.2, Math.sin(a * 2) * 0.25, Math.sin(a) * 1.2);
  }), []);
  const crystalPos = useMemo(() => projects.map((_, i) => {
    const a = (i / Math.max(projects.length, 1)) * Math.PI * 2 + 0.6;
    return new THREE.Vector3(Math.cos(a) * 1.9, (i - 1) * 0.7, Math.sin(a) * 1.1 + 1.6);
  }), [projects]);

  return (
    <Canvas
      dpr={lite ? 1 : [1, 1.75]} frameloop={still ? "demand" : "always"}
      camera={{ position: [0, 0.3, 8.4], fov: 42 }}
      gl={{ antialias: !lite, powerPreference: "high-performance", alpha: true }}
      aria-hidden
    >
      <ambientLight intensity={0.5} />
      <pointLight position={[4, 4, 4]} intensity={30} color="#ff7a75" />
      <pointLight position={[-4, -2, 3]} intensity={20} color="#f04a44" />
      <Rig still={still}>
        {edges.map(([a, b], i) => <Line key={i} points={[a, b]} color={INK} transparent opacity={0.18} lineWidth={1} />)}
        {nodes.map((p, i) => (
          <mesh key={i} position={p}>
            <sphereGeometry args={[i % 5 === 0 ? 0.07 : 0.045, 12, 12]} />
            <meshBasicMaterial color={i % 5 === 0 ? SIGNAL : INK} toneMapped={false} />
          </mesh>
        ))}
        {milestones.map((p, i) => (
          <mesh key={`m${i}`} position={p}>
            <icosahedronGeometry args={[0.09, 1]} />
            <meshStandardMaterial color={VIOLET} emissive={VIOLET} emissiveIntensity={0.5} />
          </mesh>
        ))}
        <Line points={[...milestones, milestones[0]!]} color={VIOLET} transparent opacity={0.4} lineWidth={1.5} />
        {!lite && !still && <Packets edges={edges} count={40} />}
        {projects.map((p, i) => (
          <ProjectCrystal key={p.slug} label={p.title} position={crystalPos[i]!} active={selected === p.slug} onSelect={() => onSelect(p.slug)} />
        ))}
      </Rig>
    </Canvas>
  );
}
