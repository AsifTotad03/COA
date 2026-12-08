import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Train,
  Layers,
  Calculator,
  HardDrive,
  CircuitBoard,
  Play,
  Pause,
  StepForward,
  RotateCcw,
  Activity,
} from 'lucide-react';
import { api } from './lib/api';
import type { SimConfig, SimulationResult } from './types/sim';
import { ServerArchitecture3D } from './components/ServerArchitecture3D';
import { ControlPanel } from './components/ControlPanel';
import { CacheMemoryLab } from './components/CacheMemoryLab';
import { IEEE754Lab } from './components/IEEE754Lab';
import { DmaParallelLab } from './components/DmaParallelLab';
import { HardwareAssemblyLab } from './components/HardwareAssemblyLab';

type TabKey = 'overview' | 'cache_vm' | 'ieee754' | 'dma_parallel' | 'hw_asm';

const TABS: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
  { key: 'overview', label: '3D Server Twin & Sim', icon: <Train className="h-4 w-4" /> },
  { key: 'cache_vm', label: 'Cache, VM & Benchmarks', icon: <Layers className="h-4 w-4" /> },
  { key: 'ieee754', label: 'IEEE 754 Fare & PNR DB', icon: <Calculator className="h-4 w-4" /> },
  { key: 'dma_parallel', label: 'DMA, I/O & Multi-Core', icon: <HardDrive className="h-4 w-4" /> },
  { key: 'hw_asm', label: 'Circuits & Assembly', icon: <CircuitBoard className="h-4 w-4" /> },
];

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [presets, setPresets] = useState<any[]>([]);
  const [config, setConfig] = useState<SimConfig | null>(null);
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [dbHealth, setDbHealth] = useState<{
    ok: boolean;
    savedRuns: number;
    pnrCount: number;
  } | null>(null);

  // 3D Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playIdx, setPlayIdx] = useState(0);
  const [selectedNode, setSelectedNode] = useState<string | null>('L1');

  useEffect(() => {
    async function bootstrap() {
      try {
        const [healthRes, presetList] = await Promise.all([api.health(), api.getPresets()]);
        setDbHealth(healthRes);
        setPresets(presetList);
        const defaultCfg = presetList[1]?.config || presetList[0]?.config;
        if (defaultCfg) {
          setConfig(defaultCfg);
          const initialSim = await api.simulate({ ...defaultCfg, saveRun: false });
          setSimResult(initialSim);
        }
      } catch (e: any) {
        setError({ message: e.message || 'Failed to connect to backend API', code: 'API_OFFLINE' });
      }
    }
    bootstrap();
  }, []);

  useEffect(() => {
    if (!isPlaying || !simResult?.playbackEvents?.length) return;
    const timer = setInterval(() => {
      setPlayIdx((prev) => (prev + 1) % simResult.playbackEvents.length);
    }, 650);
    return () => clearInterval(timer);
  }, [isPlaying, simResult]);

  const handleRunSimulation = async (saveRun = true) => {
    if (!config) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.simulate({ ...config, saveRun });
      setSimResult(res);
      setPlayIdx(0);
      const h = await api.health();
      setDbHealth(h);
    } catch (e: any) {
      setError({ message: e.message, code: e.code });
    } finally {
      setLoading(false);
    }
  };

  const currentEvent =
    simResult && simResult.playbackEvents.length > 0
      ? simResult.playbackEvents[playIdx] || simResult.playbackEvents[0]
      : null;

  const nodeDetails: Record<string, { title: string; lines: string[] }> = simResult
    ? {
        CPU: {
          title: `Multi-Core CPU (${simResult.config.cores} Cores)`,
          lines: [
            `Effective CPI: ${simResult.headlineMetrics.cpi}`,
            `Parallel Speedup: ${simResult.headlineMetrics.speedup}x (${simResult.parallel.efficiencyPct}% eff.)`,
            `MESI Invalidations: ${simResult.parallel.coherenceInvalidations}`,
          ],
        },
        VM: {
          title: 'TLB & Virtual Memory MMU',
          lines: [
            `TLB Hit Rate: ${simResult.headlineMetrics.tlbHitRatePct}% (${simResult.config.vm.tlbEntries} entries)`,
            `Page Faults: ${simResult.headlineMetrics.pageFaults} (${simResult.headlineMetrics.pageFaultRatePct}%)`,
            `Policy: ${simResult.config.vm.replacementPolicy} across ${simResult.config.vm.numPhysicalFrames} frames`,
          ],
        },
        L1: {
          title: `L1 Cache (${simResult.cache.l1.associativity})`,
          lines: [
            `Hit Ratio: ${simResult.headlineMetrics.l1HitRatioPct}% (${simResult.cache.l1.hits}/${simResult.cache.l1.accesses})`,
            `3C Misses: Comp=${simResult.cache.l1.compulsoryMisses}, Cap=${simResult.cache.l1.capacityMisses}, Conf=${simResult.cache.l1.conflictMisses}`,
            `Policy: ${simResult.config.l1.replacementPolicy} · ${simResult.config.l1.writePolicy}`,
          ],
        },
        L2: {
          title: `L2 Shared Cache (${simResult.config.l2.sizeBytes / 1024} KB)`,
          lines: [
            `L2 Hit Ratio: ${simResult.headlineMetrics.l2HitRatioPct}%`,
            `AMAT (Observed): ${simResult.headlineMetrics.amatCycles} cycles`,
            `AMAT (Formula): ${simResult.headlineMetrics.theoreticalAMAT} cycles`,
          ],
        },
        DRAM: {
          title: 'Main Memory (DRAM DIMMs)',
          lines: [
            `DRAM Latency: ${simResult.config.dramLatency} cycles`,
            `DRAM Reads: ${simResult.cache.dramReads} | Writes: ${simResult.cache.dramWrites}`,
            `Page Size: ${simResult.config.vm.pageSize} B`,
          ],
        },
        DMA: {
          title: `DMA & I/O Controller (${simResult.config.io.mode})`,
          lines: [
            `CPU Cycles Used: ${simResult.io.selected.cpuCyclesConsumed.toLocaleString()}`,
            `CPU Saved vs PIO: ${simResult.headlineMetrics.cpuCyclesSavedByDMA.toLocaleString()} (${simResult.headlineMetrics.dmaSavedPct}%)`,
            `Bus Utilization: ${simResult.io.selected.busUtilizationPct}%`,
          ],
        },
        STORAGE: {
          title: 'Rail Chart & PNR Storage',
          lines: [
            `Transfer Size: ${simResult.config.io.transferSizeKB} KB (${simResult.io.numBlocks} blocks)`,
            `Total I/O Cycles: ${simResult.io.selected.totalIoCycles.toLocaleString()}`,
            `Status: ${simResult.headlineMetrics.bottleneckStatus}`,
          ],
        },
      }
    : {};

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-cyan-500/20 bg-[#050814]/90 backdrop-blur-xl">
        <div className="rail-pulse-bar h-0.5 w-full" />
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-indigo-600 text-slate-950 shadow-neon">
              <Train className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                Indian Rail Ticketing Server · <span className="text-cyan-300">3D COA Memory &amp; I/O Simulator</span>
              </h1>
              <p className="text-[11px] text-slate-400">
                Cache Hierarchy · Virtual Memory · IEEE 754 Fare ALU · DMA Storage · Multi-Core Contention
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono">
            <span
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 ${
                dbHealth?.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  dbHealth?.ok ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                }`}
              />
              SQLite: {dbHealth?.ok ? `${dbHealth.savedRuns} runs · ${dbHealth.pnrCount} PNRs` : 'Connecting...'}
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-7xl px-4 pb-2 flex gap-1.5 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === t.key
                  ? 'bg-gradient-to-r from-cyan-500/25 to-indigo-500/25 border border-cyan-400/50 text-cyan-200 shadow-neon'
                  : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/70'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 space-y-5">
        {/* 3D Perspective KPI Cards */}
        {simResult && (
          <div className="perspective-stage grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              {
                label: 'L1 Hit Ratio',
                val: `${simResult.headlineMetrics.l1HitRatioPct}%`,
                sub: `L2: ${simResult.headlineMetrics.l2HitRatioPct}%`,
                color: 'text-emerald-300',
              },
              {
                label: 'System AMAT',
                val: `${simResult.headlineMetrics.amatCycles} cyc`,
                sub: `Global Hit: ${simResult.headlineMetrics.globalHitRatioPct}%`,
                color: 'text-cyan-300',
              },
              {
                label: 'TLB Hit Rate',
                val: `${simResult.headlineMetrics.tlbHitRatePct}%`,
                sub: `Page Faults: ${simResult.headlineMetrics.pageFaults}`,
                color: 'text-sky-300',
              },
              {
                label: 'Execution Cycles',
                val: simResult.headlineMetrics.totalExecutionCycles.toLocaleString(),
                sub: `CPI: ${simResult.headlineMetrics.cpi} (${simResult.headlineMetrics.speedup}x)`,
                color: 'text-amber-300',
              },
              {
                label: 'DMA Cycles Saved',
                val: simResult.headlineMetrics.cpuCyclesSavedByDMA.toLocaleString(),
                sub: `${simResult.headlineMetrics.dmaSavedPct}% saved vs PIO`,
                color: 'text-indigo-300',
              },
              {
                label: 'FP32 Batch Drift',
                val: `₹${simResult.headlineMetrics.fp32RoundingDriftRupees}`,
                sub: `10k tickets IEEE 754`,
                color: 'text-rose-300',
              },
            ].map((card, i) => (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="panel-3d tilt-card rounded-2xl p-3"
              >
                <div className="text-[11px] font-medium text-slate-400">{card.label}</div>
                <div className={`mt-1 font-mono text-lg font-extrabold ${card.color}`}>{card.val}</div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400">{card.sub}</div>
              </motion.div>
            ))}
          </div>
        )}

        <AnimatePresence mode="wait">
          {activeTab === 'overview' && simResult && config && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-9 space-y-3">
                  <ServerArchitecture3D
                    simResult={simResult}
                    currentEvent={currentEvent}
                    selectedNode={selectedNode}
                    onSelectNode={setSelectedNode}
                  />
                  <div className="panel-3d rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setIsPlaying((p) => !p)}
                        className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:brightness-110"
                      >
                        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        {isPlaying ? 'Pause 3D Trace' : 'Play 3D Trace'}
                      </button>
                      <button
                        onClick={() => {
                          setIsPlaying(false);
                          setPlayIdx((p) => (p + 1) % simResult.playbackEvents.length);
                        }}
                        className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
                      >
                        <StepForward className="h-3.5 w-3.5" /> Step
                      </button>
                      <button
                        onClick={() => {
                          setIsPlaying(false);
                          setPlayIdx(0);
                        }}
                        className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Reset
                      </button>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs text-slate-300">
                      <span>
                        Event {playIdx + 1} / {simResult.playbackEvents.length}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, simResult.playbackEvents.length - 1)}
                        value={playIdx}
                        onChange={(e) => setPlayIdx(Number(e.target.value))}
                        className="w-32 sm:w-48 accent-cyan-400"
                      />
                    </div>
                  </div>
                </div>

                {/* 3D Node Inspector */}
                <div className="lg:col-span-3">
                  <div className="panel-3d rounded-2xl p-4 h-full flex flex-col justify-between space-y-3">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                        <Activity className="h-4 w-4" /> 3D Hardware Inspector
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {Object.keys(nodeDetails).map((k) => (
                          <button
                            key={k}
                            onClick={() => setSelectedNode(k)}
                            className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                              selectedNode === k
                                ? 'bg-cyan-500 text-slate-950'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {k}
                          </button>
                        ))}
                      </div>
                      {selectedNode && nodeDetails[selectedNode] && (
                        <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2">
                          <div className="text-xs font-bold text-white">
                            {nodeDetails[selectedNode].title}
                          </div>
                          <ul className="space-y-1.5 font-mono text-[11px] text-slate-300">
                            {nodeDetails[selectedNode].lines.map((line, idx) => (
                              <li key={idx} className="leading-snug">
                                • {line}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-amber-500/30 bg-amber-950/25 p-3 text-[11px] text-amber-200 space-y-1">
                      <div className="font-bold">Server Bottleneck Status</div>
                      <div className="font-mono text-xs text-white">
                        {simResult.headlineMetrics.bottleneckStatus}
                      </div>
                      <div className="text-slate-400">
                        Queue Ratio: {simResult.parallel.queuePressureRatio}x capacity
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <ControlPanel
                config={config}
                presets={presets}
                onChange={setConfig}
                onRun={handleRunSimulation}
                loading={loading}
                error={error}
              />
            </motion.div>
          )}

          {activeTab === 'cache_vm' && simResult && (
            <motion.div key="cache_vm" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <CacheMemoryLab
                simResult={simResult}
                onLoadConfig={(cfg) => {
                  setConfig(cfg);
                  setActiveTab('overview');
                }}
              />
            </motion.div>
          )}

          {activeTab === 'ieee754' && simResult && (
            <motion.div key="ieee754" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <IEEE754Lab initialFareResult={simResult.ieee754} />
            </motion.div>
          )}

          {activeTab === 'dma_parallel' && simResult && (
            <motion.div key="dma_parallel" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <DmaParallelLab simResult={simResult} />
            </motion.div>
          )}

          {activeTab === 'hw_asm' && (
            <motion.div key="hw_asm" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <HardwareAssemblyLab />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

export default App;
