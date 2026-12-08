import React, { useEffect, useState } from 'react';
import { Calculator, AlertOctagon, ArrowRight, Sparkles, Database, Trash2, Ticket } from 'lucide-react';
import { api } from '../lib/api';

const TRAIN_OPTIONS = [
  { number: '12951', name: '12951 · Mumbai Rajdhani Express' },
  { number: '12002', name: '12002 · Bhopal Shatabdi Express' },
  { number: '22436', name: '22436 · Vande Bharat Express' },
  { number: '12301', name: '12301 · Howrah Rajdhani Express' },
  { number: '12627', name: '12627 · Karnataka Express' },
];

export const IEEE754Lab: React.FC<{ initialFareResult: any }> = ({ initialFareResult }) => {
  const [trainNumber, setTrainNumber] = useState('12951');
  const [trainClass, setTrainClass] = useState<'SL' | '3A' | '2A' | '1A' | 'CC'>(
    initialFareResult?.trainClass || '3A'
  );
  const [distanceKm, setDistanceKm] = useState<number>(initialFareResult?.distanceKm || 1384);
  const [passengerCount, setPassengerCount] = useState<number>(initialFareResult?.passengerCount || 4);
  const [isTatkal, setIsTatkal] = useState<boolean>(initialFareResult?.isTatkal ?? true);
  const [isRefund, setIsRefund] = useState<boolean>(initialFareResult?.isRefund ?? false);
  const [batchScale, setBatchScale] = useState<number>(10000);
  const [fareData, setFareData] = useState<any>(initialFareResult);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [pnrs, setPnrs] = useState<any[]>([]);

  // Custom FP32 ALU Adder Trace State
  const [opA, setOpA] = useState<string>('1540.75');
  const [opB, setOpB] = useState<string>('77.04');
  const [aluTrace, setAluTrace] = useState<any>(initialFareResult?.adderTrace || null);

  const loadPnrs = async () => {
    try {
      const list = await api.getPnrs();
      setPnrs(list);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadPnrs();
  }, []);

  const handleComputeFare = async (saveTransaction = true) => {
    setErrMsg(null);
    try {
      const res = await api.calcIEEE754({
        trainNumber,
        trainClass,
        distanceKm,
        passengerCount,
        isTatkal,
        isRefund,
        batchScale,
        saveTransaction,
      });
      setFareData(res);
      setAluTrace(res.adderTrace);
      if (saveTransaction) await loadPnrs();
    } catch (e: any) {
      setErrMsg(`${e.code || 'ERROR'}: ${e.message}`);
    }
  };

  const handleDeletePnr = async (id: number) => {
    await api.deletePnr(id);
    setPnrs((prev) => prev.filter((p) => p.id !== id));
  };

  const handleTraceAlu = async (aVal: number, bVal: number) => {
    setOpA(String(aVal));
    setOpB(String(bVal));
    try {
      const res = await api.traceIEEE754(aVal, bVal);
      setAluTrace(res);
    } catch (e: any) {
      setErrMsg(e.message);
    }
  };

  const enc = fareData?.fp32?.encodedGrandTotal;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Rail Fare & PNR Booking */}
        <div className="panel-3d rounded-2xl p-4 lg:col-span-5 space-y-3">
          <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
            <Calculator className="h-4 w-4" /> Indian Rail Fare, GST, Tatkal &amp; Refund
          </h3>

          {errMsg && (
            <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 p-2.5 font-mono text-xs text-rose-200">
              {errMsg}
            </div>
          )}

          <label className="block text-xs text-slate-300">
            Select Train
            <select
              value={trainNumber}
              onChange={(e) => setTrainNumber(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
            >
              {TRAIN_OPTIONS.map((t) => (
                <option key={t.number} value={t.number}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="text-slate-300">
              Train Class
              <select
                value={trainClass}
                onChange={(e) => setTrainClass(e.target.value as any)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono"
              >
                <option value="SL">Sleeper (SL · 0% GST)</option>
                <option value="3A">AC 3 Tier (3A · 5% GST)</option>
                <option value="2A">AC 2 Tier (2A · 5% GST)</option>
                <option value="1A">AC First (1A · 5% GST)</option>
                <option value="CC">Vande Bharat (CC · 5% GST)</option>
              </select>
            </label>
            <label className="text-slate-300">
              Distance (km)
              <input
                type="number"
                value={distanceKm}
                onChange={(e) => setDistanceKm(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="text-slate-300">
              Passengers (1–6)
              <input
                type="number"
                value={passengerCount}
                onChange={(e) => setPassengerCount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="text-slate-300">
              Batch Accumulation (N)
              <select
                value={batchScale}
                onChange={(e) => setBatchScale(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono"
              >
                <option value={1000}>1,000 Tickets</option>
                <option value={10000}>10,000 Tickets</option>
                <option value={50000}>50,000 Tickets</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isTatkal}
                onChange={(e) => setIsTatkal(e.target.checked)}
                className="accent-amber-400"
              />
              <span>Tatkal Surcharge</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isRefund}
                onChange={(e) => setIsRefund(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>Cancellation Refund</span>
            </label>
          </div>

          <button
            onClick={() => handleComputeFare(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2 text-xs font-bold text-slate-950 hover:brightness-110 transition"
          >
            <Ticket className="h-4 w-4" /> Compute FP32 Fare &amp; Save PNR to SQLite
          </button>

          {fareData && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3 font-mono text-xs space-y-1.5">
              <div className="flex justify-between text-slate-300">
                <span>Base Fare (FP32):</span>
                <span>₹{fareData.fp32.baseTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-amber-300">
                <span>Tatkal Surcharge (FP32):</span>
                <span>₹{fareData.fp32.tatkalTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-cyan-300">
                <span>GST + Conv Fee (FP32):</span>
                <span>₹{(fareData.fp32.gst + fareData.fp32.convenienceFee).toFixed(2)}</span>
              </div>
              <div className="border-t border-slate-800 pt-1.5 flex justify-between font-bold text-white">
                <span>FP32 vs FP64:</span>
                <span>
                  ₹{fareData.fp32.grandTotal.toFixed(4)} vs ₹{fareData.fp64.grandTotal.toFixed(4)}
                </span>
              </div>
              {fareData.isRefund && (
                <div className="flex justify-between text-emerald-300">
                  <span>Cancellation Refund:</span>
                  <span>₹{fareData.fp32.refundAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="mt-2 rounded-lg bg-rose-950/40 border border-rose-500/30 p-2 text-[11px] text-rose-200">
                Batch ({fareData.roundingComparison.batchScale.toLocaleString()} tickets) FP32 Rounding Drift:{' '}
                <strong className="text-rose-300">
                  ₹{fareData.roundingComparison.cumulativeDriftRupees} ({fareData.roundingComparison.driftPct}%)
                </strong>
              </div>
            </div>
          )}
        </div>

        {/* 32-bit IEEE 754 Bit Explorer + Adder Pipeline */}
        <div className="panel-3d rounded-2xl p-4 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
              <Sparkles className="h-4 w-4" /> IEEE 754 Single-Precision (32-bit) Bit Anatomy
            </h3>
            {enc && (
              <span className="rounded-lg border border-cyan-500/30 bg-cyan-950/40 px-2.5 py-1 font-mono text-xs text-cyan-300">
                {enc.hex} · {enc.classification}
              </span>
            )}
          </div>

          {enc && (
            <div className="grid grid-cols-12 gap-1.5 font-mono text-center">
              <div className="col-span-1 rounded-xl border border-rose-500/50 bg-rose-500/20 p-2">
                <div className="text-[10px] text-rose-300">SIGN</div>
                <div className="text-base font-bold text-white">{enc.signBit}</div>
                <div className="text-[10px] text-rose-200">{enc.sign === 0 ? '+' : '-'}</div>
              </div>
              <div className="col-span-4 rounded-xl border border-amber-500/50 bg-amber-500/20 p-2">
                <div className="text-[10px] text-amber-300">EXPONENT (8b · Bias 127)</div>
                <div className="text-sm font-bold tracking-wider text-white">{enc.exponentBits}</div>
                <div className="text-[10px] text-amber-200">
                  Raw={enc.exponentRaw} → 2^{enc.unbiasedExponent}
                </div>
              </div>
              <div className="col-span-7 rounded-xl border border-emerald-500/50 bg-emerald-500/20 p-2">
                <div className="text-[10px] text-emerald-300">MANTISSA / SIGNIFICAND (23b)</div>
                <div className="text-xs sm:text-sm font-bold tracking-wider text-white break-all">
                  {enc.mantissaBits}
                </div>
                <div className="text-[10px] text-emerald-200">
                  (-1)^{enc.sign} × {enc.implicitBit}.{enc.mantissaBits.slice(0, 6)}... × 2^{enc.unbiasedExponent}
                </div>
              </div>
            </div>
          )}

          {/* FP32 Adder Pipeline */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">
                FP32 Adder Pipeline &amp; Overflow/Underflow Exception Stress
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => handleTraceAlu(3.4e38, 3.4e38)}
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/20"
                >
                  Trigger Overflow
                </button>
                <button
                  onClick={() => handleTraceAlu(1e-40, -1e-40)}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-300 hover:bg-amber-500/20"
                >
                  Trigger Underflow
                </button>
                <button
                  onClick={() => handleTraceAlu(Number(opA), Number(opB))}
                  className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 text-[11px] text-cyan-300 hover:bg-cyan-500/20"
                >
                  Trace A + B
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <input
                value={opA}
                onChange={(e) => setOpA(e.target.value)}
                className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1"
              />
              <span className="text-slate-400">+</span>
              <input
                value={opB}
                onChange={(e) => setOpB(e.target.value)}
                className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1"
              />
              <ArrowRight className="h-4 w-4 text-cyan-400" />
              <span className="font-bold text-emerald-300">
                {aluTrace?.result32?.f32Value} ({aluTrace?.result32?.hex})
              </span>
            </div>

            {aluTrace?.exceptions?.length > 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 p-2 font-mono text-xs text-rose-200">
                <AlertOctagon className="h-4 w-4 text-rose-400 shrink-0" />
                <span>
                  {aluTrace.exceptions.map((ex: any) => `[${ex.code}] ${ex.message}`).join(' | ')}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              {aluTrace?.steps?.map((s: any) => (
                <div key={s.step} className="flex items-start gap-2.5 rounded-lg bg-slate-900/70 px-2.5 py-1.5 text-xs">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 font-mono text-[10px] font-bold text-cyan-300">
                    {s.step}
                  </span>
                  <div>
                    <div className="font-semibold text-slate-200">{s.stage}</div>
                    <div className="font-mono text-[11px] text-slate-400">{s.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* SQLite PNR & IEEE 754 Fare Transaction Ledger */}
      <div className="panel-3d rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
            <Database className="h-4 w-4" /> SQLite Indian Rail PNR &amp; IEEE 754 Fare Ledger ({pnrs.length} records)
          </h3>
        </div>
        <div className="max-h-64 overflow-auto rounded-xl border border-slate-800">
          <table className="w-full text-left font-mono text-[11px]">
            <thead className="sticky top-0 bg-slate-950 text-slate-400">
              <tr>
                <th className="px-2.5 py-2">PNR</th>
                <th className="px-2.5 py-2">Train</th>
                <th className="px-2.5 py-2">Class / Pax</th>
                <th className="px-2.5 py-2">FP32 Fare (Hex)</th>
                <th className="px-2.5 py-2">FP32 Rounding Δ</th>
                <th className="px-2.5 py-2">Refund</th>
                <th className="px-2.5 py-2">Cache Hit</th>
                <th className="px-2.5 py-2">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {pnrs.map((row) => (
                <tr key={row.id} className="hover:bg-slate-800/40">
                  <td className="px-2.5 py-1.5 text-amber-300 font-bold">{row.pnr_number}</td>
                  <td className="px-2.5 py-1.5 font-sans text-slate-200">
                    {row.train_number} · {row.train_name}
                  </td>
                  <td className="px-2.5 py-1.5 text-slate-300">
                    {row.train_class} × {row.passengers} {row.is_tatkal ? '(Tatkal)' : ''}
                  </td>
                  <td className="px-2.5 py-1.5 text-cyan-300">
                    ₹{Number(row.fare_fp32).toFixed(2)}{' '}
                    <span className="text-slate-500">({row.ieee754_hex})</span>
                  </td>
                  <td className="px-2.5 py-1.5 text-rose-300">₹{row.rounding_error}</td>
                  <td className="px-2.5 py-1.5 text-emerald-300">
                    {row.is_refund ? `₹${Number(row.refund_amount).toFixed(2)}` : '—'}
                  </td>
                  <td className="px-2.5 py-1.5">
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                      {row.cache_level_hit} ({row.execution_cycles}c)
                    </span>
                  </td>
                  <td className="px-2.5 py-1.5">
                    <button
                      onClick={() => handleDeletePnr(row.id)}
                      className="rounded bg-rose-500/15 p-1 text-rose-300 hover:bg-rose-500/30"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
