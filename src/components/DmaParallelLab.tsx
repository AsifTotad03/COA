import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  Legend,
} from 'recharts';
import { HardDrive, Cpu } from 'lucide-react';
import type { SimulationResult } from '../types/sim';

export const DmaParallelLab: React.FC<{ simResult: SimulationResult }> = ({ simResult }) => {
  const { io, parallel } = simResult;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* DMA vs PIO vs Interrupt Comparison */}
        <div className="panel-3d rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
              <HardDrive className="h-4 w-4" /> DMA &amp; I/O Interfacing Comparison ({io.transferSizeKB} KB)
            </h3>
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300">
              Saved {io.selected.cpuCyclesSavedVsPIO.toLocaleString()} CPU cyc ({io.selected.cpuSavedPct}%)
            </span>
          </div>

          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={io.comparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="mode" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="cpuCyclesConsumed" name="CPU Cycles Consumed" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cpuCyclesSavedVsPIO" name="CPU Cycles Saved vs PIO" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-auto rounded-xl border border-slate-800">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="bg-slate-950 text-slate-400">
                <tr>
                  <th className="px-2.5 py-2">I/O Mode</th>
                  <th className="px-2.5 py-2">CPU Cycles</th>
                  <th className="px-2.5 py-2">Total I/O</th>
                  <th className="px-2.5 py-2">CPU Saved</th>
                  <th className="px-2.5 py-2">Bus Util</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {io.comparison.map((row: any) => (
                  <tr
                    key={row.mode}
                    className={
                      row.mode === io.selectedMode ? 'bg-amber-500/10 text-amber-200' : 'text-slate-300'
                    }
                  >
                    <td className="px-2.5 py-1.5 font-semibold">{row.label}</td>
                    <td className="px-2.5 py-1.5">{row.cpuCyclesConsumed.toLocaleString()}</td>
                    <td className="px-2.5 py-1.5">{row.totalIoCycles.toLocaleString()}</td>
                    <td className="px-2.5 py-1.5 text-emerald-300">{row.cpuSavedPct}%</td>
                    <td className="px-2.5 py-1.5">{row.busUtilizationPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Multi-Core Parallel Processing & Coherence Contention */}
        <div className="panel-3d rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
              <Cpu className="h-4 w-4" /> Multi-Core Scaling &amp; Cache Contention
            </h3>
            <span className="rounded-lg bg-cyan-500/15 px-2.5 py-1 font-mono text-xs font-bold text-cyan-300">
              {parallel.cores} Cores · {parallel.speedup}x Speedup
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
            <div className="rounded-xl bg-slate-900/80 p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">Effective CPI</div>
              <div className="text-sm font-bold text-white">{parallel.effectiveCPI}</div>
            </div>
            <div className="rounded-xl bg-slate-900/80 p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">MESI Invalidations</div>
              <div className="text-sm font-bold text-rose-300">{parallel.coherenceInvalidations}</div>
            </div>
            <div className="rounded-xl bg-slate-900/80 p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">Contention Overhead</div>
              <div className="text-sm font-bold text-amber-300">+{parallel.contentionOverheadPct}%</div>
            </div>
            <div className="rounded-xl bg-slate-900/80 p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">Parallel Efficiency</div>
              <div className="text-sm font-bold text-emerald-300">{parallel.efficiencyPct}%</div>
            </div>
          </div>

          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={parallel.scalingCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="cores" stroke="#94a3b8" fontSize={11} label={{ value: 'Cores', position: 'insideBottom', offset: -2, fill: '#94a3b8', fontSize: 10 }} />
                <YAxis yAxisId="left" stroke="#22d3ee" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" stroke="#f43f5e" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="speedup"
                  name="Speedup (x)"
                  stroke="#22d3ee"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="coherenceInvalidations"
                  name="Coherence Invalidations"
                  stroke="#f43f5e"
                  strokeWidth={2}
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5 font-mono text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-300">
              Server Capacity: <strong className="text-cyan-300">{parallel.maxServerThroughputBookingsPerSec.toLocaleString()}</strong> req/s vs Arrival{' '}
              <strong className="text-amber-300">{parallel.arrivalRate.toLocaleString()}</strong> req/s
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-amber-300">
              {parallel.bottleneckStatus}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
