import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts';
import { Layers, ShieldCheck, Cpu, Search, GitCompare, Database, Trash2, AlertTriangle } from 'lucide-react';
import type { SimConfig, SimulationResult } from '../types/sim';
import { api } from '../lib/api';

export const CacheMemoryLab: React.FC<{
  simResult: SimulationResult;
  onLoadConfig: (cfg: SimConfig) => void;
}> = ({ simResult, onLoadConfig }) => {
  const { l1, l2, dramLatency, observedAMAT, theoreticalAMAT } = simResult.cache;
  const vm = simResult.virtualMemory.metrics;
  const translations = simResult.virtualMemory.sampleTranslations;

  // Address lookup + Exception state
  const [addrInput, setAddrInput] = useState('0x00104040');
  const [lookupRes, setLookupRes] = useState<any>(null);
  const [lookupErr, setLookupErr] = useState<string | null>(null);

  // Benchmark sweep state (persisted to SQLite)
  const [benchData, setBenchData] = useState<any>(null);
  const [benchLoading, setBenchLoading] = useState(false);

  // Saved runs from SQLite
  const [runs, setRuns] = useState<any[]>([]);

  const loadSavedRuns = async () => {
    try {
      const [r, b] = await Promise.all([api.getRuns(), api.getBenchmarks()]);
      setRuns(r);
      if (b.length > 0 && !benchData) {
        setBenchData(b[0].results);
      }
    } catch {
      // ignore initial fetch error
    }
  };

  useEffect(() => {
    loadSavedRuns();
  }, [simResult]);

  const handleAddressLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupErr(null);
    setLookupRes(null);
    try {
      const res = await api.lookupAddress(addrInput, simResult.config.l1, simResult.config.vm);
      setLookupRes(res);
    } catch (err: any) {
      setLookupErr(`[${err.code || 'INVALID_ADDRESS'}] ${err.message}`);
    }
  };

  const handleRunBenchmarks = async () => {
    setBenchLoading(true);
    try {
      const res = await api.runBenchmarkSuite(simResult.config);
      setBenchData(res);
    } finally {
      setBenchLoading(false);
    }
  };

  const handleDeleteRun = async (id: number) => {
    await api.deleteRun(id);
    setRuns((prev) => prev.filter((r) => r.id !== id));
  };

  const cacheCompareData = [
    { name: 'L1 Cache', Hit: l1.hitRatioPct, Miss: l1.missRatioPct },
    { name: 'L2 Cache', Hit: l2.hitRatioPct, Miss: l2.missRatioPct },
    { name: 'TLB', Hit: vm.tlbHitRatePct, Miss: Number((100 - vm.tlbHitRatePct).toFixed(2)) },
  ];

  const missBreakdown = [
    { name: 'Compulsory', value: l1.compulsoryMisses, color: '#38bdf8' },
    { name: 'Capacity', value: l1.capacityMisses, color: '#f59e0b' },
    { name: 'Conflict', value: l1.conflictMisses, color: '#f43f5e' },
  ];

  return (
    <div className="space-y-4">
      {/* AMAT Formula & Bit Decomposition + Address Lookup Exception Tester */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="panel-3d rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
              <Layers className="h-4 w-4" /> Multi-Level AMAT &amp; 32-Bit Address Split
            </h3>
            <span className="rounded-lg bg-cyan-500/15 px-2.5 py-1 font-mono text-xs font-bold text-cyan-300">
              AMAT = {observedAMAT} cycles
            </span>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 font-mono text-xs text-slate-300 space-y-1">
            <div className="text-emerald-300">
              AMAT = Hit<sub>L1</sub> + MissRate<sub>L1</sub> × (Hit<sub>L2</sub> + MissRate<sub>L2</sub> × Penalty<sub>DRAM</sub>)
            </div>
            <div className="text-amber-300">
              = {l1.hitLatency} + {l1.missRate} × ({l2.hitLatency} + {l2.missRate} × {dramLatency}) ={' '}
              <span className="font-bold text-white">{theoreticalAMAT} cycles</span>
            </div>
          </div>

          <div className="flex h-10 w-full overflow-hidden rounded-xl border border-slate-700 font-mono text-xs font-bold">
            <div
              style={{ width: `${(l1.bitBreakdown.tagBits / 32) * 100}%` }}
              className="flex flex-col items-center justify-center bg-indigo-600/40 border-r border-slate-700 text-indigo-200"
            >
              <span>TAG ({l1.bitBreakdown.tagBits}b)</span>
            </div>
            {l1.bitBreakdown.indexBits > 0 && (
              <div
                style={{ width: `${Math.max(16, (l1.bitBreakdown.indexBits / 32) * 100)}%` }}
                className="flex flex-col items-center justify-center bg-cyan-600/40 border-r border-slate-700 text-cyan-200"
              >
                <span>INDEX ({l1.bitBreakdown.indexBits}b)</span>
              </div>
            )}
            <div
              style={{ width: `${Math.max(16, (l1.bitBreakdown.offsetBits / 32) * 100)}%` }}
              className="flex flex-col items-center justify-center bg-emerald-600/40 text-emerald-200"
            >
              <span>OFFSET ({l1.bitBreakdown.offsetBits}b)</span>
            </div>
          </div>

          {/* Interactive Virtual Address Decoder & Invalid Address Exception Tester */}
          <form onSubmit={handleAddressLookup} className="space-y-2 pt-1">
            <div className="text-xs font-semibold text-slate-300">
              Virtual Address Decoder &amp; Invalid-Address Exception Validator:
            </div>
            <div className="flex gap-2">
              <input
                value={addrInput}
                onChange={(e) => setAddrInput(e.target.value)}
                placeholder="0x00104040 (or try 0xFFFFFFFF)"
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-cyan-200"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:brightness-110"
              >
                <Search className="h-3.5 w-3.5" /> Decode
              </button>
            </div>
          </form>

          {lookupErr && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/50 bg-rose-950/50 p-2.5 font-mono text-[11px] text-rose-200">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
              <span>{lookupErr}</span>
            </div>
          )}

          {lookupRes && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-2.5 font-mono text-[11px] text-emerald-200 space-y-1">
              <div>
                Addr: <strong className="text-white">{lookupRes.hex}</strong> · VPN:{' '}
                <strong className="text-sky-300">{lookupRes.vmSplit.vpnHex}</strong> · PageOffset:{' '}
                <strong className="text-sky-300">{lookupRes.vmSplit.pageOffsetHex}</strong>
              </div>
              <div>
                Cache Tag: <strong className="text-amber-300">{lookupRes.cacheSplit.tagHex}</strong> · Set:{' '}
                <strong className="text-cyan-300">{lookupRes.cacheSplit.setIndex}</strong> · BlockOffset:{' '}
                <strong className="text-emerald-300">{lookupRes.cacheSplit.offset}</strong>
              </div>
            </div>
          )}
        </div>

        {/* Hit/Miss & 3C Miss Charts */}
        <div className="panel-3d rounded-2xl p-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              Hit vs Miss Ratio (%)
            </h4>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cacheCompareData}>
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                  <Bar dataKey="Hit" stackId="a" fill="#10b981" />
                  <Bar dataKey="Miss" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              L1 3C Miss Breakdown
            </h4>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={missBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={40}
                    outerRadius={68}
                    paddingAngle={4}
                  >
                    {missBreakdown.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Quantitative Mapping & Replacement Policy Benchmark Sweep (Saved to SQLite) */}
      <div className="panel-3d rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
              <GitCompare className="h-4 w-4" /> Quantitative Cache Mapping &amp; Replacement Evaluation (Saved to SQLite)
            </h3>
            <p className="text-xs text-slate-400">
              Evaluates Direct-Mapped vs Set-Associative vs Fully Associative and LRU vs FIFO vs Random on your current workload
            </p>
          </div>
          <button
            onClick={handleRunBenchmarks}
            disabled={benchLoading}
            className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-50"
          >
            {benchLoading ? 'Benchmarking...' : 'Run Benchmark Sweep'}
          </button>
        </div>

        {benchData ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="h-56 rounded-xl border border-slate-800 bg-slate-950/60 p-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={benchData.mappingSweep}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={10} />
                  <YAxis yAxisId="left" stroke="#10b981" fontSize={10} />
                  <YAxis yAxisId="right" orientation="right" stroke="#22d3ee" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line yAxisId="left" type="monotone" dataKey="l1HitRatioPct" name="L1 Hit %" stroke="#10b981" strokeWidth={2.5} />
                  <Line yAxisId="right" type="monotone" dataKey="amatCycles" name="AMAT (cycles)" stroke="#22d3ee" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="h-56 rounded-xl border border-slate-800 bg-slate-950/60 p-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={benchData.policySweep}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="policy" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="l1HitRatioPct" name="L1 Hit %" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pageFaultRatePct" name="Page Fault %" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-5 text-center text-xs text-slate-400">
            Click &quot;Run Benchmark Sweep&quot; to generate comparative graphs across Direct-Mapped, Set-Associative, Fully Associative, and Replacement Policies.
          </div>
        )}
      </div>

      {/* Virtual Memory & Saved SQLite Runs */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="panel-3d rounded-2xl p-4 lg:col-span-5 space-y-3">
          <h3 className="text-sm font-bold text-sky-300 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" /> TLB &amp; Virtual Memory Metrics
          </h3>
          <div className="grid grid-cols-2 gap-2 font-mono text-xs">
            <div className="rounded-xl bg-slate-900/70 p-2.5 border border-slate-800">
              <div className="text-slate-400 text-[10px]">TLB Hit Rate</div>
              <div className="text-base font-bold text-emerald-300">{vm.tlbHitRatePct}%</div>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-2.5 border border-slate-800">
              <div className="text-slate-400 text-[10px]">Page Fault Rate</div>
              <div className="text-base font-bold text-rose-300">{vm.pageFaultRatePct}%</div>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-2.5 border border-slate-800">
              <div className="text-slate-400 text-[10px]">Page Evictions</div>
              <div className="text-base font-bold text-amber-300">{vm.pageEvictions}</div>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-2.5 border border-slate-800">
              <div className="text-slate-400 text-[10px]">RAM Frames</div>
              <div className="text-base font-bold text-cyan-300">{vm.numPhysicalFrames}</div>
            </div>
          </div>
          <div className="max-h-44 overflow-auto rounded-xl border border-slate-800">
            <table className="w-full text-left font-mono text-[10px]">
              <thead className="sticky top-0 bg-slate-950 text-slate-400">
                <tr>
                  <th className="px-2 py-1.5">Train / Op</th>
                  <th className="px-2 py-1.5">VPN → PPN</th>
                  <th className="px-2 py-1.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {translations.slice(0, 15).map((row: any) => (
                  <tr key={row.id}>
                    <td className="px-2 py-1 text-cyan-300">
                      {row.trainNumber} · {row.opType}
                    </td>
                    <td className="px-2 py-1 text-slate-300">
                      {row.vpnHex} → {row.ppnHex}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={
                          row.pageFault
                            ? 'text-rose-300'
                            : row.tlbHit
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                        }
                      >
                        {row.pageFault ? 'FAULT' : row.tlbHit ? 'TLB HIT' : 'PT WALK'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* SQLite Saved Runs */}
        <div className="panel-3d rounded-2xl p-4 lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
              <Database className="h-4 w-4" /> Saved Simulation Runs (SQLite History · {runs.length})
            </h3>
          </div>
          <div className="max-h-64 overflow-auto rounded-xl border border-slate-800">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="sticky top-0 bg-slate-950 text-slate-400">
                <tr>
                  <th className="px-2.5 py-2">Configuration</th>
                  <th className="px-2.5 py-2">L1 Hit</th>
                  <th className="px-2.5 py-2">AMAT</th>
                  <th className="px-2.5 py-2">Cycles</th>
                  <th className="px-2.5 py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {runs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                      Run a simulation to save its metrics to SQLite.
                    </td>
                  </tr>
                ) : (
                  runs.map((run) => (
                    <tr key={run.id} className="hover:bg-slate-800/40">
                      <td className="px-2.5 py-1.5 font-sans font-medium text-slate-200">{run.name}</td>
                      <td className="px-2.5 py-1.5 text-emerald-300">{run.metrics.l1HitRatioPct}%</td>
                      <td className="px-2.5 py-1.5 text-cyan-300">{run.metrics.amatCycles}</td>
                      <td className="px-2.5 py-1.5 text-amber-300">
                        {run.metrics.totalExecutionCycles.toLocaleString()}
                      </td>
                      <td className="px-2.5 py-1.5 flex gap-1.5">
                        <button
                          onClick={() => onLoadConfig(run.config)}
                          className="rounded bg-cyan-500/20 px-2 py-0.5 text-cyan-300 hover:bg-cyan-500/30"
                        >
                          Load
                        </button>
                        <button
                          onClick={() => handleDeleteRun(run.id)}
                          className="rounded bg-rose-500/15 p-1 text-rose-300 hover:bg-rose-500/30"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
