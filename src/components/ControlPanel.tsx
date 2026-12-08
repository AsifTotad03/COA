import React, { useState } from 'react';
import { Play, AlertTriangle, Zap, Cpu, HardDrive, Layers, Activity, Terminal } from 'lucide-react';
import type { SimConfig } from '../types/sim';

interface ControlPanelProps {
  config: SimConfig;
  presets: Array<{ id: number; title: string; description: string; category: string; config: SimConfig }>;
  onChange: (cfg: SimConfig) => void;
  onRun: (saveRun?: boolean) => void;
  loading: boolean;
  error: { message: string; code?: string } | null;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  config,
  presets,
  onChange,
  onRun,
  loading,
  error,
}) => {
  const [cmdInput, setCmdInput] = useState(
    'sim --mode peak_tatkal --l1 8192 --assoc 4 --policy LRU --dma DMA_BURST --cores 8'
  );
  const [cmdStatus, setCmdStatus] = useState<string | null>(null);

  const updateL1 = (patch: Partial<SimConfig['l1']>) =>
    onChange({ ...config, l1: { ...config.l1, ...patch } });
  const updateL2 = (patch: Partial<SimConfig['l2']>) =>
    onChange({ ...config, l2: { ...config.l2, ...patch } });
  const updateVM = (patch: Partial<SimConfig['vm']>) =>
    onChange({ ...config, vm: { ...config.vm, ...patch } });
  const updateIO = (patch: Partial<SimConfig['io']>) =>
    onChange({ ...config, io: { ...config.io, ...patch } });

  const executeCommand = (e: React.FormEvent) => {
    e.preventDefault();
    const tokens = cmdInput.trim().split(/\s+/);
    const next: SimConfig = structuredClone(config);

    for (let i = 0; i < tokens.length; i++) {
      const k = tokens[i];
      const v = tokens[i + 1];
      if (!v) continue;
      if (k === '--mode' && (v === 'normal' || v === 'peak_tatkal')) {
        next.workloadMode = v;
      } else if (k === '--l1') {
        next.l1.sizeBytes = Number(v);
      } else if (k === '--block') {
        next.l1.blockSize = Number(v);
      } else if (k === '--assoc') {
        next.l1.associativity = v === 'full' ? 'full' : Number(v);
      } else if (k === '--policy' && ['LRU', 'FIFO', 'RANDOM'].includes(v.toUpperCase())) {
        next.l1.replacementPolicy = v.toUpperCase() as any;
      } else if (k === '--dma' && ['PIO', 'INTERRUPT', 'DMA_BURST', 'DMA_CYCLE_STEAL'].includes(v.toUpperCase())) {
        next.io.mode = v.toUpperCase() as any;
      } else if (k === '--cores') {
        next.cores = Number(v);
      }
    }

    onChange(next);
    setCmdStatus('Parsed command parameters -> Running simulation...');
    setTimeout(() => setCmdStatus(null), 3000);
  };

  return (
    <div className="panel-3d rounded-2xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-2">
            <Cpu className="h-4 w-4" /> Server Architecture &amp; Workload Configurator
          </h2>
          <p className="text-xs text-slate-400">
            Menu &amp; command-driven configuration for Cache, Virtual Memory, DMA I/O, and Multi-Core load
          </p>
        </div>
        <button
          onClick={() => onRun(true)}
          disabled={loading}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-neon hover:brightness-110 disabled:opacity-50 transition"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {loading ? 'Simulating...' : 'Run & Save to SQLite'}
        </button>
      </div>

      {/* Command-Driven CLI Input (PDF requirement: menu- or command-driven interface) */}
      <form
        onSubmit={executeCommand}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2"
      >
        <Terminal className="h-4 w-4 text-cyan-400 shrink-0" />
        <input
          value={cmdInput}
          onChange={(e) => setCmdInput(e.target.value)}
          className="flex-1 bg-transparent font-mono text-xs text-cyan-200 outline-none min-w-[240px]"
          placeholder="sim --mode peak_tatkal --l1 8192 --block 64 --assoc 4 --policy LRU --dma DMA_BURST --cores 8"
        />
        <button
          type="submit"
          className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1 font-mono text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/25"
        >
          Apply CLI
        </button>
      </form>
      {cmdStatus && <div className="font-mono text-[11px] text-emerald-300">{cmdStatus}</div>}

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/50 bg-rose-950/50 p-3 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
          <div>
            <div className="font-bold font-mono text-rose-300">
              COA EXCEPTION [{error.code || 'CONFIG_ERROR'}]
            </div>
            <div>{error.message}</div>
          </div>
        </div>
      )}

      {/* Presets */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {presets.map((p) => (
          <button
            key={p.id}
            onClick={() => onChange(p.config)}
            className={`text-left rounded-xl border p-2.5 transition ${
              config.name === p.config.name
                ? 'border-cyan-400/60 bg-cyan-500/15 shadow-neon'
                : 'border-slate-800 bg-slate-900/60 hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                {p.category}
              </span>
              <Zap className="h-3 w-3 text-cyan-400" />
            </div>
            <div className="mt-1 text-xs font-semibold text-slate-100 line-clamp-1">{p.title}</div>
            <div className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">{p.description}</div>
          </button>
        ))}
      </div>

      {/* Parameter Groups */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {/* Workload & Parallel */}
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <Activity className="h-3.5 w-3.5" /> Workload &amp; Cores
          </div>
          <label className="block text-[11px] text-slate-300">
            Booking Window
            <select
              value={config.workloadMode}
              onChange={(e) =>
                onChange({ ...config, workloadMode: e.target.value as 'normal' | 'peak_tatkal' })
              }
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
            >
              <option value="peak_tatkal">10:00 AM Peak Tatkal Surge</option>
              <option value="normal">Normal Booking Window</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[11px] text-slate-300">
              Accesses
              <input
                type="number"
                value={config.numAccesses}
                onChange={(e) => onChange({ ...config, numAccesses: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              />
            </label>
            <label className="block text-[11px] text-slate-300">
              CPU Cores
              <select
                value={config.cores}
                onChange={(e) => onChange({ ...config, cores: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              >
                {[1, 2, 4, 8, 16].map((c) => (
                  <option key={c} value={c}>
                    {c} {c === 1 ? 'Core' : 'Cores'}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-[11px] text-slate-300">
            Locality ({Math.round(config.locality * 100)}%)
            <input
              type="range"
              min={0.1}
              max={0.96}
              step={0.02}
              value={config.locality}
              onChange={(e) => onChange({ ...config, locality: Number(e.target.value) })}
              className="mt-1 w-full accent-amber-400"
            />
          </label>
        </div>

        {/* L1 Cache (direct numeric inputs so invalid values naturally test exception handling) */}
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
            <Layers className="h-3.5 w-3.5" /> L1 Cache Geometry
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[11px] text-slate-300">
              Size (Bytes, 2^n)
              <input
                type="number"
                value={config.l1.sizeBytes}
                onChange={(e) => updateL1({ sizeBytes: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              />
            </label>
            <label className="block text-[11px] text-slate-300">
              Block (Bytes, 2^n)
              <input
                type="number"
                value={config.l1.blockSize}
                onChange={(e) => updateL1({ blockSize: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[11px] text-slate-300">
              Associativity
              <select
                value={config.l1.associativity}
                onChange={(e) =>
                  updateL1({
                    associativity: e.target.value === 'full' ? 'full' : Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              >
                <option value={1}>Direct (1-Way)</option>
                <option value={2}>2-Way Set</option>
                <option value={4}>4-Way Set</option>
                <option value={8}>8-Way Set</option>
                <option value="full">Fully Assoc</option>
              </select>
            </label>
            <label className="block text-[11px] text-slate-300">
              Replacement
              <select
                value={config.l1.replacementPolicy}
                onChange={(e) => updateL1({ replacementPolicy: e.target.value as any })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              >
                <option value="LRU">LRU</option>
                <option value="FIFO">FIFO</option>
                <option value="RANDOM">Random</option>
              </select>
            </label>
          </div>
          <label className="block text-[11px] text-slate-300">
            Write Policy
            <select
              value={config.l1.writePolicy}
              onChange={(e) => updateL1({ writePolicy: e.target.value as any })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
            >
              <option value="WRITE_BACK">Write-Back (Dirty Bit)</option>
              <option value="WRITE_THROUGH">Write-Through</option>
            </select>
          </label>
        </div>

        {/* L2 Cache & VM */}
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-300">
            <Layers className="h-3.5 w-3.5" /> L2 Cache &amp; Virtual Mem
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[11px] text-slate-300">
              L2 Size
              <select
                value={config.l2.sizeBytes}
                onChange={(e) => updateL2({ sizeBytes: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              >
                {[16384, 32768, 65536, 131072].map((s) => (
                  <option key={s} value={s}>
                    {s / 1024} KB
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] text-slate-300">
              L2 Ways
              <select
                value={config.l2.associativity}
                onChange={(e) => updateL2({ associativity: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              >
                <option value={2}>2-Way</option>
                <option value={4}>4-Way</option>
                <option value={8}>8-Way</option>
                <option value={16}>16-Way</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[11px] text-slate-300">
              RAM Frames
              <input
                type="number"
                value={config.vm.numPhysicalFrames}
                onChange={(e) => updateVM({ numPhysicalFrames: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              />
            </label>
            <label className="block text-[11px] text-slate-300">
              TLB Entries
              <input
                type="number"
                value={config.vm.tlbEntries}
                onChange={(e) => updateVM({ tlbEntries: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              />
            </label>
          </div>
          <label className="block text-[11px] text-slate-300">
            Page Replacement
            <select
              value={config.vm.replacementPolicy}
              onChange={(e) => updateVM({ replacementPolicy: e.target.value as 'LRU' | 'FIFO' })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
            >
              <option value="LRU">LRU Page Replacement</option>
              <option value="FIFO">FIFO Page Replacement</option>
            </select>
          </label>
        </div>

        {/* DMA & I/O */}
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
            <HardDrive className="h-3.5 w-3.5" /> DMA &amp; Storage I/O
          </div>
          <label className="block text-[11px] text-slate-300">
            I/O Transfer Mode
            <select
              value={config.io.mode}
              onChange={(e) => updateIO({ mode: e.target.value as any })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs"
            >
              <option value="PIO">Programmed I/O (CPU Polled)</option>
              <option value="INTERRUPT">Interrupt-Driven I/O</option>
              <option value="DMA_BURST">DMA — Burst Mode</option>
              <option value="DMA_CYCLE_STEAL">DMA — Cycle-Stealing</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[11px] text-slate-300">
              Transfer (KB)
              <select
                value={config.io.transferSizeKB}
                onChange={(e) => updateIO({ transferSizeKB: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              >
                {[16, 32, 64, 128, 256].map((kb) => (
                  <option key={kb} value={kb}>
                    {kb} KB
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] text-slate-300">
              DRAM Latency
              <input
                type="number"
                value={config.dramLatency}
                onChange={(e) => onChange({ ...config, dramLatency: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
              />
            </label>
          </div>
          <label className="block text-[11px] text-slate-300">
            Run Label (Saved to SQLite)
            <input
              type="text"
              value={config.name}
              onChange={(e) => onChange({ ...config, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
