import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, RoundedBox, Html, Line, Grid, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { PlaybackEvent, SimulationResult } from '../types/sim';

type CameraPreset = 'overview' | 'cpu_cache' | 'tlb_dram' | 'dma_bus' | 'top';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  overview: { pos: [0.5, 6.2, 11.2], target: [0.6, 0, 0], label: '3D Overview' },
  cpu_cache: { pos: [-2.8, 3.6, 6.0], target: [-2.4, 0.3, 0], label: 'CPU + L1/L2' },
  tlb_dram: { pos: [2.2, 3.8, 6.4], target: [2.2, 0.5, 0], label: 'TLB + DRAM' },
  dma_bus: { pos: [2.8, 2.2, 6.8], target: [2.8, -1.3, 0], label: 'DMA & Storage' },
  top: { pos: [0.5, 13.0, 0.01], target: [0.5, 0, 0], label: 'Top Blueprint' },
};

function CameraRig({ preset }: { preset: CameraPreset }) {
  const { camera } = useThree();
  const desiredPos = useRef(new THREE.Vector3(...CAMERA_PRESETS[preset].pos));
  const initialized = useRef(false);

  React.useEffect(() => {
    desiredPos.current.set(...CAMERA_PRESETS[preset].pos);
    initialized.current = false;
  }, [preset]);

  useFrame((_, delta) => {
    if (!initialized.current) {
      camera.position.lerp(desiredPos.current, Math.min(1, delta * 4.5));
      if (camera.position.distanceTo(desiredPos.current) < 0.06) {
        initialized.current = true;
      }
    }
  });

  return null;
}

// Animated glowing packets moving along bus paths
function BusPacketStream({
  points,
  color,
  speed = 1.6,
  count = 3,
  active = true,
}: {
  points: [number, number, number][];
  color: string;
  speed?: number;
  count?: number;
  active?: boolean;
}) {
  const meshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const curve = useMemo(
    () => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
    [points]
  );

  useFrame(({ clock }) => {
    if (!active) return;
    const tBase = clock.getElapsedTime() * speed;
    for (let i = 0; i < count; i++) {
      const mesh = meshRefs.current[i];
      if (!mesh) continue;
      const u = ((tBase + i / count) % 1 + 1) % 1;
      const pos = curve.getPointAt(u);
      mesh.position.copy(pos);
    }
  });

  return (
    <group>
      <Line points={points} color={color} lineWidth={2} transparent opacity={active ? 0.55 : 0.15} />
      {active &&
        Array.from({ length: count }).map((_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              meshRefs.current[i] = el;
            }}
          >
            <sphereGeometry args={[0.09, 12, 12]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.5} toneMapped={false} />
          </mesh>
        ))}
    </group>
  );
}

// Stylized Indian Rail Ingress Track pulsing requests into the Server
function RailIngressTrack({ workloadMode, arrivalRate }: { workloadMode: string; arrivalRate: number }) {
  const trainRef = useRef<THREE.Group>(null);
  const isPeak = workloadMode === 'peak_tatkal';

  useFrame(({ clock }) => {
    if (!trainRef.current) return;
    const speed = isPeak ? 2.4 : 1.0;
    const x = -9.2 + ((clock.getElapsedTime() * speed) % 3.6);
    trainRef.current.position.x = x;
  });

  return (
    <group position={[0, -0.8, 0]}>
      {/* Twin glowing rails */}
      <Line points={[[-9.6, 0, -0.35], [-5.2, 0, -0.35]]} color="#38bdf8" lineWidth={2.5} />
      <Line points={[[-9.6, 0, 0.35], [-5.2, 0, 0.35]]} color="#38bdf8" lineWidth={2.5} />
      {[-9.2, -8.5, -7.8, -7.1, -6.4, -5.7].map((sx, idx) => (
        <mesh key={idx} position={[sx, -0.04, 0]}>
          <boxGeometry args={[0.14, 0.05, 0.9]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      ))}
      {/* Moving Train Request Packet */}
      <group ref={trainRef} position={[-8, 0.22, 0]}>
        <RoundedBox args={[1.15, 0.34, 0.5]} radius={0.08}>
          <meshStandardMaterial
            color={isPeak ? '#f59e0b' : '#22d3ee'}
            emissive={isPeak ? '#f59e0b' : '#22d3ee'}
            emissiveIntensity={1.2}
          />
        </RoundedBox>
        <Html position={[0, 0.55, 0]} center distanceFactor={11}>
          <div className="pointer-events-none whitespace-nowrap rounded border border-amber-400/40 bg-slate-950/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300 shadow-lg">
            {isPeak ? 'TATKAL SURGE' : 'NORMAL TRAFFIC'} · {arrivalRate.toLocaleString()} req/s
          </div>
        </Html>
      </group>
    </group>
  );
}

// Hardware Node Container
function HardwareScene({
  simResult,
  currentEvent,
  selectedNode,
  onSelectNode,
  exploded,
  preset,
}: {
  simResult: SimulationResult;
  currentEvent: PlaybackEvent | null;
  selectedNode: string | null;
  onSelectNode: (node: string) => void;
  exploded: boolean;
  preset: CameraPreset;
}) {
  const cores = simResult.config.cores || 4;
  const l1Ways = simResult.cache.l1.ways;
  const l1HitRate = simResult.headlineMetrics.l1HitRatioPct;
  const l2HitRate = simResult.headlineMetrics.l2HitRatioPct;
  const tlbHitRate = simResult.headlineMetrics.tlbHitRatePct;
  const ioMode = simResult.config.io.mode;
  const isDma = ioMode === 'DMA_BURST' || ioMode === 'DMA_CYCLE_STEAL';

  const explodeY = exploded ? 0.85 : 0;

  // Core grid layout
  const coreCols = cores <= 2 ? cores : cores <= 4 ? 2 : cores <= 8 ? 4 : 4;
  const coreRows = Math.ceil(cores / coreCols);

  const l1ActiveColor =
    currentEvent?.levelHit === 'L1'
      ? '#10b981'
      : currentEvent && !currentEvent.l1Hit
      ? '#f43f5e'
      : '#06b6d4';

  const l2ActiveColor =
    currentEvent?.levelHit === 'L2'
      ? '#10b981'
      : currentEvent?.levelHit === 'DRAM'
      ? '#f43f5e'
      : '#6366f1';

  const tlbColor = currentEvent
    ? currentEvent.pageFault
      ? '#f43f5e'
      : currentEvent.tlbHit
      ? '#10b981'
      : '#f59e0b'
    : '#38bdf8';

  const dramActive = currentEvent?.levelHit === 'DRAM';

  return (
    <>
      <CameraRig preset={preset} />
      <color attach="background" args={['#040712']} />
      <fog attach="fog" args={['#040712', 14, 34]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[8, 12, 8]} intensity={1.3} color="#e0f2fe" />
      <pointLight position={[-4, 4, 4]} intensity={1.4} color="#22d3ee" />
      <pointLight position={[5, 3, -4]} intensity={1.2} color="#6366f1" />

      <Stars radius={40} depth={30} count={1400} factor={3} saturation={0.3} fade speed={0.5} />

      <Grid
        position={[0, -2.5, 0]}
        args={[26, 26]}
        cellSize={0.8}
        cellThickness={0.6}
        cellColor="#0f2347"
        sectionSize={4}
        sectionThickness={1.2}
        sectionColor="#1e3a8a"
        fadeDistance={24}
      />

      {/* Motherboard Baseplate */}
      <RoundedBox args={[14.2, 0.22, 6.8]} position={[1.4, -2.35, 0]} radius={0.12}>
        <meshStandardMaterial color="#091124" metalness={0.7} roughness={0.35} />
      </RoundedBox>

      {/* Railway Ingress */}
      <RailIngressTrack
        workloadMode={simResult.config.workloadMode}
        arrivalRate={simResult.config.arrivalRate}
      />

      {/* 1. MULTI-CORE CPU DIE */}
      <group
        position={[-4.0, 0.2 + explodeY * 0.4, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectNode('CPU');
        }}
      >
        <RoundedBox args={[2.3, 0.35, 2.3]} position={[0, -0.35, 0]} radius={0.08}>
          <meshStandardMaterial
            color={selectedNode === 'CPU' ? '#0ea5e9' : '#10203d'}
            metalness={0.8}
            roughness={0.25}
          />
        </RoundedBox>
        {Array.from({ length: cores }).map((_, idx) => {
          const r = Math.floor(idx / coreCols);
          const c = idx % coreCols;
          const x = (c - (coreCols - 1) / 2) * 0.48;
          const z = (r - (coreRows - 1) / 2) * 0.48;
          const isCurrentCore = currentEvent ? currentEvent.coreId === idx : idx === 0;
          return (
            <RoundedBox key={idx} args={[0.38, 0.26, 0.38]} position={[x, -0.02, z]} radius={0.04}>
              <meshStandardMaterial
                color={isCurrentCore ? '#22d3ee' : '#1e3a5f'}
                emissive={isCurrentCore ? '#22d3ee' : '#0ea5e9'}
                emissiveIntensity={isCurrentCore ? 1.4 : 0.25}
              />
            </RoundedBox>
          );
        })}
        <Html position={[0, 0.95, 0]} center distanceFactor={11}>
          <div className="cursor-pointer whitespace-nowrap rounded-lg border border-cyan-400/40 bg-slate-950/90 px-2.5 py-1 text-center shadow-lg">
            <div className="font-mono text-[11px] font-bold text-cyan-300">
              CPU ({cores} {cores === 1 ? 'Core' : 'Cores'})
            </div>
            <div className="font-mono text-[10px] text-slate-300">
              CPI: {simResult.headlineMetrics.cpi} · {simResult.headlineMetrics.speedup}x
            </div>
          </div>
        </Html>
      </group>

      {/* 2. TLB & MMU TRANSLATION BRIDGE */}
      <group
        position={[-1.2, 1.55 + explodeY * 1.1, -1.1]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectNode('VM');
        }}
      >
        <RoundedBox args={[1.65, 0.55, 1.25]} radius={0.08}>
          <meshStandardMaterial
            color="#0f172a"
            emissive={tlbColor}
            emissiveIntensity={0.45}
            metalness={0.6}
            roughness={0.2}
          />
        </RoundedBox>
        <Html position={[0, 0.72, 0]} center distanceFactor={11}>
          <div className="cursor-pointer whitespace-nowrap rounded-lg border border-sky-400/40 bg-slate-950/90 px-2.5 py-1 text-center shadow-lg">
            <div className="font-mono text-[11px] font-bold text-sky-300">TLB &amp; MMU</div>
            <div className="font-mono text-[10px] text-emerald-300">
              TLB Hit: {tlbHitRate}% | Faults: {simResult.headlineMetrics.pageFaults}
            </div>
          </div>
        </Html>
      </group>

      {/* 3. L1 CACHE (Rendered with physical ways) */}
      <group
        position={[-1.2, -0.15 + explodeY * 0.5, 0.85]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectNode('L1');
        }}
      >
        {Array.from({ length: Math.min(8, l1Ways) }).map((_, w) => (
          <RoundedBox
            key={w}
            args={[1.6, 0.16, 1.35]}
            position={[0, w * 0.22, 0]}
            radius={0.04}
          >
            <meshStandardMaterial
              color="#0f293a"
              emissive={l1ActiveColor}
              emissiveIntensity={0.55}
              metalness={0.5}
              roughness={0.25}
            />
          </RoundedBox>
        ))}
        <Html position={[0, Math.min(8, l1Ways) * 0.22 + 0.55, 0]} center distanceFactor={11}>
          <div className="cursor-pointer whitespace-nowrap rounded-lg border border-emerald-400/40 bg-slate-950/90 px-2.5 py-1 text-center shadow-lg">
            <div className="font-mono text-[11px] font-bold text-emerald-300">
              L1 Cache ({simResult.cache.l1.associativity})
            </div>
            <div className="font-mono text-[10px] text-slate-200">
              Hit: {l1HitRate}% · {simResult.config.l1.replacementPolicy}
            </div>
          </div>
        </Html>
      </group>

      {/* 4. L2 SHARED CACHE */}
      <group
        position={[1.7, 0.2 + explodeY * 0.65, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectNode('L2');
        }}
      >
        <RoundedBox args={[1.95, 1.0, 2.2]} radius={0.1}>
          <meshStandardMaterial
            color="#15193b"
            emissive={l2ActiveColor}
            emissiveIntensity={0.45}
            metalness={0.65}
            roughness={0.25}
          />
        </RoundedBox>
        <Html position={[0, 1.0, 0]} center distanceFactor={11}>
          <div className="cursor-pointer whitespace-nowrap rounded-lg border border-indigo-400/40 bg-slate-950/90 px-2.5 py-1 text-center shadow-lg">
            <div className="font-mono text-[11px] font-bold text-indigo-300">
              L2 Cache ({(simResult.config.l2.sizeBytes / 1024).toFixed(0)} KB)
            </div>
            <div className="font-mono text-[10px] text-slate-200">
              Hit: {l2HitRate}% · AMAT: {simResult.headlineMetrics.amatCycles} cyc
            </div>
          </div>
        </Html>
      </group>

      {/* 5. MAIN MEMORY (DRAM DIMMs) */}
      <group
        position={[4.6, 0.35 + explodeY * 0.4, -0.3]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectNode('DRAM');
        }}
      >
        {[-0.6, -0.2, 0.2, 0.6].map((zOff, i) => (
          <RoundedBox key={i} args={[0.22, 1.55, 1.9]} position={[i * 0.32 - 0.45, 0, 0]} radius={0.03}>
            <meshStandardMaterial
              color="#0b1f2e"
              emissive={dramActive ? '#f43f5e' : '#0284c7'}
              emissiveIntensity={dramActive ? 1.15 : 0.3}
              metalness={0.7}
              roughness={0.2}
            />
          </RoundedBox>
        ))}
        <Html position={[0, 1.3, 0]} center distanceFactor={11}>
          <div className="cursor-pointer whitespace-nowrap rounded-lg border border-blue-400/40 bg-slate-950/90 px-2.5 py-1 text-center shadow-lg">
            <div className="font-mono text-[11px] font-bold text-blue-300">Main Memory (DRAM)</div>
            <div className="font-mono text-[10px] text-slate-300">
              {simResult.config.vm.numPhysicalFrames} Frames · {simResult.config.dramLatency} cyc
            </div>
          </div>
        </Html>
      </group>

      {/* 6. DMA CONTROLLER & SYSTEM BUS */}
      <group
        position={[1.7, -1.75, 1.8]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectNode('DMA');
        }}
      >
        <RoundedBox args={[2.0, 0.48, 1.2]} radius={0.08}>
          <meshStandardMaterial
            color="#1c1917"
            emissive={isDma ? '#f59e0b' : '#64748b'}
            emissiveIntensity={isDma ? 0.75 : 0.2}
            metalness={0.75}
            roughness={0.25}
          />
        </RoundedBox>
        <Html position={[0, 0.65, 0]} center distanceFactor={11}>
          <div className="cursor-pointer whitespace-nowrap rounded-lg border border-amber-400/40 bg-slate-950/90 px-2.5 py-1 text-center shadow-lg">
            <div className="font-mono text-[11px] font-bold text-amber-300">
              DMA / I/O ({ioMode})
            </div>
            <div className="font-mono text-[10px] text-emerald-300">
              CPU Saved: {simResult.headlineMetrics.dmaSavedPct}%
            </div>
          </div>
        </Html>
      </group>

      {/* 7. NVMe / DISK STORAGE ARRAY */}
      <group
        position={[6.9, -1.45, 1.3]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectNode('STORAGE');
        }}
      >
        {[0, 0.35, 0.7].map((yOff, idx) => (
          <RoundedBox key={idx} args={[1.6, 0.25, 1.5]} position={[0, yOff, 0]} radius={0.05}>
            <meshStandardMaterial
              color="#1e293b"
              emissive="#10b981"
              emissiveIntensity={0.28}
              metalness={0.8}
              roughness={0.25}
            />
          </RoundedBox>
        ))}
        <Html position={[0, 1.2, 0]} center distanceFactor={11}>
          <div className="cursor-pointer whitespace-nowrap rounded-lg border border-teal-400/40 bg-slate-950/90 px-2.5 py-1 text-center shadow-lg">
            <div className="font-mono text-[11px] font-bold text-teal-300">Rail Chart &amp; PNR Storage</div>
            <div className="font-mono text-[10px] text-slate-300">
              {simResult.config.io.transferSizeKB} KB Block I/O
            </div>
          </div>
        </Html>
      </group>

      {/* ANIMATED BUS DATA FLOWS */}
      {/* Rail Ingress -> CPU */}
      <BusPacketStream points={[[-5.3, -0.5, 0], [-4.0, 0.1, 0]]} color="#22d3ee" speed={1.5} count={2} />
      {/* CPU -> TLB */}
      <BusPacketStream points={[[-3.5, 0.3, -0.2], [-1.2, 1.5, -1.1]]} color="#38bdf8" speed={1.4} count={2} />
      {/* CPU -> L1 */}
      <BusPacketStream points={[[-3.2, 0.1, 0.4], [-1.2, 0.1, 0.85]]} color={l1ActiveColor} speed={1.9} count={3} />
      {/* L1 -> L2 */}
      <BusPacketStream points={[[-0.4, 0.1, 0.7], [1.7, 0.2, 0]]} color={l2ActiveColor} speed={1.3} count={2} />
      {/* L2 -> DRAM */}
      <BusPacketStream points={[[2.7, 0.2, 0], [4.4, 0.35, -0.3]]} color={dramActive ? '#f43f5e' : '#818cf8'} speed={1.1} count={2} />
      {/* DMA Direct Path: Storage <-> DMA <-> DRAM (active when DMA) */}
      <BusPacketStream
        points={[[6.8, -1.2, 1.3], [1.7, -1.6, 1.8], [4.6, -0.3, 0.3]]}
        color={isDma ? '#f59e0b' : '#475569'}
        speed={isDma ? 1.8 : 0.5}
        count={isDma ? 4 : 1}
        active={isDma}
      />
      {/* PIO Slow Path: Storage <-> CPU (active when PIO or Interrupt) */}
      <BusPacketStream
        points={[[6.8, -1.3, 1.1], [1.7, -1.7, 1.5], [-4.0, -0.4, 0.8]]}
        color={!isDma ? '#f43f5e' : '#334155'}
        speed={!isDma ? 1.2 : 0.4}
        count={!isDma ? 3 : 0}
        active={!isDma}
      />

      <OrbitControls enableDamping dampingFactor={0.07} maxPolarAngle={Math.PI / 2 - 0.04} minDistance={4} maxDistance={22} />
    </>
  );
}

export const ServerArchitecture3D: React.FC<{
  simResult: SimulationResult;
  currentEvent: PlaybackEvent | null;
  selectedNode: string | null;
  onSelectNode: (node: string) => void;
}> = ({ simResult, currentEvent, selectedNode, onSelectNode }) => {
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [exploded, setExploded] = useState(false);

  return (
    <div className="relative h-[440px] w-full overflow-hidden rounded-2xl border border-cyan-500/25 bg-[#040712] shadow-2xl">
      {/* Top 3D Viewport Controls */}
      <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5">
        {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
          <button
            key={key}
            onClick={() => setPreset(key)}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium backdrop-blur-md transition ${
              preset === key
                ? 'border border-cyan-400/60 bg-cyan-500/25 text-cyan-200 shadow-neon'
                : 'border border-slate-700/70 bg-slate-900/75 text-slate-300 hover:border-cyan-500/40'
            }`}
          >
            {CAMERA_PRESETS[key].label}
          </button>
        ))}
        <button
          onClick={() => setExploded((v) => !v)}
          className={`rounded-lg px-2.5 py-1 text-xs font-medium backdrop-blur-md transition ${
            exploded
              ? 'border border-amber-400/60 bg-amber-500/25 text-amber-200'
              : 'border border-slate-700/70 bg-slate-900/75 text-slate-300 hover:border-amber-500/40'
          }`}
        >
          {exploded ? 'Collapse 3D Layers' : 'Explode 3D Layers'}
        </button>
      </div>

      {/* Live Trace Step Overlay */}
      <div className="absolute bottom-3 left-3 z-10 max-w-md rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-2 font-mono text-xs backdrop-blur-md">
        {currentEvent ? (
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                #{currentEvent.id + 1} {currentEvent.opType}
              </span>
              <span className="text-amber-300">Train {currentEvent.trainNumber}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  currentEvent.levelHit === 'L1'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : currentEvent.levelHit === 'L2'
                    ? 'bg-indigo-500/20 text-indigo-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {currentEvent.levelHit} {currentEvent.levelHit === 'DRAM' ? 'MISS' : 'HIT'}
              </span>
            </div>
            <div className="text-[11px] text-slate-300">
              VA {currentEvent.virtualHex} → PA {currentEvent.physicalHex} ·{' '}
              <span className={currentEvent.tlbHit ? 'text-emerald-400' : 'text-amber-400'}>
                {currentEvent.tlbHit ? 'TLB HIT' : currentEvent.pageFault ? 'PAGE FAULT' : 'PT WALK'}
              </span>{' '}
              · {currentEvent.totalStepCycles} cycles
            </div>
          </div>
        ) : (
          <div className="text-slate-400">
            Drag to orbit · Scroll to zoom · Click any 3D hardware unit to inspect · Press Play Trace below
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="absolute bottom-3 right-3 z-10 hidden items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-[11px] backdrop-blur-md sm:flex">
        <span className="flex items-center gap-1 text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> Hit
        </span>
        <span className="flex items-center gap-1 text-amber-300">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> DMA Burst
        </span>
        <span className="flex items-center gap-1 text-rose-300">
          <span className="h-2 w-2 rounded-full bg-rose-400" /> Miss / PIO Stall
        </span>
      </div>

      <Canvas camera={{ position: [0.5, 6.2, 11.2], fov: 46 }} dpr={[1, 2]}>
        <HardwareScene
          simResult={simResult}
          currentEvent={currentEvent}
          selectedNode={selectedNode}
          onSelectNode={onSelectNode}
          exploded={exploded}
          preset={preset}
        />
      </Canvas>
    </div>
  );
};
