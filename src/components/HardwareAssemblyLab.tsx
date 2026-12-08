import React, { useState } from 'react';
import { Cpu, CircuitBoard, Play, StepForward, RotateCcw } from 'lucide-react';

interface AsmProgram {
  id: string;
  title: string;
  subtitle: string;
  code: string[];
  initialRegs: Record<string, number>;
  initialMem: Record<string, number>;
  executeLine: (lineIdx: number, regs: Record<string, number>, mem: Record<string, number>) => {
    regs: Record<string, number>;
    mem: Record<string, number>;
    note: string;
    nextLine: number;
  };
}

const ASM_PROGRAMS: AsmProgram[] = [
  {
    id: 'seatmap',
    title: '1. Seat-Map Cache Locality Scan (ARMv7)',
    subtitle: 'CPUlator Demo: Sequential stride-4 berth scan maximizing L1 cache line hits',
    code: [
      'MOV R0, #0x1000      ; Base addr of Train 12951 Seat-Map',
      'MOV R1, #4           ; 4 Berth words in 1 cache line',
      'MOV R2, #0           ; Available berth counter',
      'LDR R3, [R0], #4     ; Load Coach B1 berth mask (L1 Miss -> Fill 64B)',
      'ADD R2, R2, R3       ; Accumulate available berths',
      'LDR R3, [R0], #4     ; Next word in SAME cache line (L1 HIT!)',
      'ADD R2, R2, R3       ; Accumulate available berths',
      'SUBS R1, R1, #2      ; Decrement remaining count',
      'BNE LOOP_CHECK       ; Branch if berths remain',
      'SWI 0                ; Return available berths in R2',
    ],
    initialRegs: { R0: 0x1000, R1: 0, R2: 0, R3: 0, R4: 0, PC: 0, CPSR_Z: 0 },
    initialMem: { '0x1000': 12, '0x1004': 8, '0x1008': 15, '0x100C': 6 },
    executeLine: (lineIdx, regs, mem) => {
      const r = { ...regs };
      const m = { ...mem };
      let note = '';
      let nextLine = lineIdx + 1;
      switch (lineIdx) {
        case 0:
          r.R0 = 0x1000;
          note = 'Set R0 = 0x1000 (Train 12951 seat-map virtual page)';
          break;
        case 1:
          r.R1 = 4;
          note = 'Set loop counter R1 = 4 words';
          break;
        case 2:
          r.R2 = 0;
          note = 'Clear berth accumulator R2 = 0';
          break;
        case 3:
          r.R3 = m['0x' + r.R0.toString(16).toUpperCase()] ?? 10;
          r.R0 += 4;
          note = `Loaded R3=${r.R3} (Cold/Compulsory miss brings entire 64B block into L1)`;
          break;
        case 4:
          r.R2 += r.R3;
          note = `Available berths R2 = ${r.R2}`;
          break;
        case 5:
          r.R3 = m['0x' + r.R0.toString(16).toUpperCase()] ?? 9;
          r.R0 += 4;
          note = `Loaded R3=${r.R3} -> L1 CACHE HIT (Spatial Locality!)`;
          break;
        case 6:
          r.R2 += r.R3;
          note = `Available berths R2 = ${r.R2}`;
          break;
        case 7:
          r.R1 -= 2;
          r.CPSR_Z = r.R1 === 0 ? 1 : 0;
          note = `R1 = ${r.R1}, Zero Flag Z=${r.CPSR_Z}`;
          break;
        case 8:
          if (r.CPSR_Z === 0) {
            nextLine = 5;
            note = 'Z=0 -> Branch back to scan remaining cached berths';
          } else {
            note = 'Z=1 -> Loop complete!';
          }
          break;
        default:
          nextLine = 9;
          note = `Halted (SWI 0). Total available berths in R2 = ${r.R2}`;
      }
      r.PC = nextLine * 4;
      return { regs: r, mem: m, note, nextLine };
    },
  },
  {
    id: 'ieee_fee',
    title: '2. IEEE 754 Fare + 5% GST + Tatkal (ARM VFP)',
    subtitle: 'CPUlator Demo: Single-precision floating-point arithmetic in S0–S3 registers',
    code: [
      'VLDR.F32 S0, [BASE_FARE]  ; S0 = 2186.72 (3A Base Fare)',
      'VLDR.F32 S1, [TATKAL]     ; S1 = 400.00 (Tatkal Surcharge)',
      'VADD.F32 S2, S0, S1       ; S2 = 2586.72 (Subtotal)',
      'VLDR.F32 S3, [GST_RATE]   ; S3 = 0.05 (5% AC GST)',
      'VMUL.F32 S3, S2, S3       ; S3 = 129.336 (FP32 Rounded GST)',
      'VADD.F32 S0, S2, S3       ; S0 = 2716.056 (Total Payable)',
      'VSTR.F32 S0, [0x2000]     ; Store IEEE 754 result to PNR buffer',
    ],
    initialRegs: { S0: 0, S1: 0, S2: 0, S3: 0, PC: 0 },
    initialMem: { BASE_FARE: 2186.72, TATKAL: 400.0, GST_RATE: 0.05, '0x2000': 0 },
    executeLine: (lineIdx, regs, mem) => {
      const r = { ...regs };
      const m = { ...mem };
      let note = '';
      let nextLine = Math.min(6, lineIdx + 1);
      switch (lineIdx) {
        case 0:
          r.S0 = Math.fround(m.BASE_FARE);
          note = `S0 = ${r.S0} (IEEE 754 FP32)`;
          break;
        case 1:
          r.S1 = Math.fround(m.TATKAL);
          note = `S1 = ${r.S1}`;
          break;
        case 2:
          r.S2 = Math.fround(r.S0 + r.S1);
          note = `FP32 Adder: S2 = ${r.S2}`;
          break;
        case 3:
          r.S3 = Math.fround(m.GST_RATE);
          note = `S3 = ${r.S3}`;
          break;
        case 4:
          r.S3 = Math.fround(r.S2 * r.S3);
          note = `FP32 Multiplier (5% GST): S3 = ${r.S3.toFixed(4)}`;
          break;
        case 5:
          r.S0 = Math.fround(r.S2 + r.S3);
          note = `Final Payable Fare in S0 = ₹${r.S0.toFixed(4)}`;
          break;
        default:
          m['0x2000'] = Number(r.S0.toFixed(2));
          nextLine = 6;
          note = `Stored ₹${m['0x2000']} to memory 0x2000`;
      }
      r.PC = nextLine * 4;
      return { regs: r, mem: m, note, nextLine };
    },
  },
  {
    id: 'dma_ctrl',
    title: '3. DMA Controller Burst Transfer Setup',
    subtitle: 'CPUlator Demo: Programming DMAC registers so CPU executes freely during disk I/O',
    code: [
      'MOV R0, #0x40000000  ; DMAC Base Register Address',
      'MOV R1, #0x00108000  ; DRAM Dest Address (Train 22436 Chart)',
      'STR R1, [R0, #0x04]  ; Write DMA_DAR (Destination Address)',
      'MOV R2, #4096        ; Transfer 4 KB Seat-Chart Block',
      'STR R2, [R0, #0x08]  ; Write DMA_TCR (Transfer Count)',
      'MOV R3, #0x03        ; Enable DMA + Burst Mode + IRQ on Done',
      'STR R3, [R0, #0x00]  ; Start DMA (CPU freed while HOLD/HLDA runs!)',
      'ADD R4, R4, #1       ; CPU processes next PNR concurrently!',
    ],
    initialRegs: { R0: 0, R1: 0, R2: 0, R3: 0, R4: 0, PC: 0 },
    initialMem: { DMA_CR: 0, DMA_DAR: 0, DMA_TCR: 0 },
    executeLine: (lineIdx, regs, mem) => {
      const r = { ...regs };
      const m = { ...mem };
      let note = '';
      let nextLine = Math.min(7, lineIdx + 1);
      switch (lineIdx) {
        case 0:
          r.R0 = 0x40000000;
          note = 'Point R0 to Memory-Mapped DMA Controller';
          break;
        case 1:
          r.R1 = 0x00108000;
          note = 'R1 = DRAM target buffer 0x00108000';
          break;
        case 2:
          m.DMA_DAR = r.R1;
          note = 'Configured DMA Destination Address Register';
          break;
        case 3:
          r.R2 = 4096;
          note = 'R2 = 4096 bytes';
          break;
        case 4:
          m.DMA_TCR = r.R2;
          note = 'Configured DMA Transfer Count = 4096 bytes';
          break;
        case 5:
          r.R3 = 0x03;
          note = 'Control bits: EN=1, BURST=1, IRQ_EN=1';
          break;
        case 6:
          m.DMA_CR = r.R3;
          note = 'DMA Started! Bus Arbiter asserts HOLD -> HLDA';
          break;
        default:
          r.R4 += 1;
          nextLine = 7;
          note = `CPU free! Processing PNR request #${r.R4} while DMA transfers 4KB`;
      }
      r.PC = nextLine * 4;
      return { regs: r, mem: m, note, nextLine };
    },
  },
];

export const HardwareAssemblyLab: React.FC = () => {
  // Circuit 1: 4-Way Tag Comparator Interactive State
  const [reqTag, setReqTag] = useState<string>('1011');
  const [ways, setWays] = useState([
    { way: 0, valid: true, tag: '0110' },
    { way: 1, valid: true, tag: '1011' },
    { way: 2, valid: false, tag: '1011' },
    { way: 3, valid: true, tag: '1101' },
  ]);

  const wayMatches = ways.map((w) => w.valid && w.tag === reqTag);
  const cacheHitSignal = wayMatches.some(Boolean);
  const hitWayIdx = wayMatches.findIndex(Boolean);

  // Circuit 2: DMA Arbiter FSM State
  const [dmaMode, setDmaMode] = useState<'BURST' | 'CYCLE_STEAL'>('BURST');
  const [dmaState, setDmaState] = useState<'IDLE' | 'HOLD_REQ' | 'HLDA_GRANT' | 'XFER' | 'INTR_DONE'>('IDLE');

  const advanceDmaFsm = () => {
    const order: Array<typeof dmaState> = ['IDLE', 'HOLD_REQ', 'HLDA_GRANT', 'XFER', 'INTR_DONE'];
    const idx = order.indexOf(dmaState);
    setDmaState(order[(idx + 1) % order.length]);
  };

  // CPUlator Assembly Stepper State
  const [progIdx, setProgIdx] = useState(0);
  const prog = ASM_PROGRAMS[progIdx];
  const [lineIdx, setLineIdx] = useState(0);
  const [regs, setRegs] = useState<Record<string, number>>(prog.initialRegs);
  const [mem, setMem] = useState<Record<string, number>>(prog.initialMem);
  const [asmNote, setAsmNote] = useState('Click Step or Run to execute assembly instructions');

  const selectProgram = (idx: number) => {
    setProgIdx(idx);
    setLineIdx(0);
    setRegs(ASM_PROGRAMS[idx].initialRegs);
    setMem(ASM_PROGRAMS[idx].initialMem);
    setAsmNote('Program loaded. Ready at PC = 0x00');
  };

  const stepAsm = () => {
    const res = prog.executeLine(lineIdx, regs, mem);
    setRegs(res.regs);
    setMem(res.mem);
    setLineIdx(res.nextLine);
    setAsmNote(res.note);
  };

  const resetAsm = () => selectProgram(progIdx);

  return (
    <div className="space-y-4">
      {/* Section 1: CircuitVerse-style Interactive Hardware Logic Blocks */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 4-Way Tag Comparator Circuit */}
        <div className="panel-3d rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
              <CircuitBoard className="h-4 w-4" /> CircuitVerse Block 1: 4-Way Set-Associative Tag Comparator
            </h3>
            <span
              className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold ${
                cacheHitSignal
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
              }`}
            >
              {cacheHitSignal ? `HIT = 1 (Way ${hitWayIdx})` : 'HIT = 0 (CACHE MISS)'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3 font-mono text-xs">
            <span className="text-slate-300">Incoming CPU Tag (4-bit):</span>
            <input
              value={reqTag}
              maxLength={4}
              onChange={(e) => setReqTag(e.target.value.replace(/[^01]/g, ''))}
              className="w-20 rounded-lg border border-cyan-500/50 bg-slate-900 px-2 py-1 text-center font-bold text-cyan-300 tracking-widest"
            />
            <span className="text-[11px] text-slate-400">Toggle Valid &amp; Tag bits below to see gates fire:</span>
          </div>

          {/* Interactive SVG Gate Schematic */}
          <div className="space-y-2">
            {ways.map((w, idx) => {
              const eq = w.tag === reqTag;
              const hit = w.valid && eq;
              return (
                <div
                  key={w.way}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 font-mono text-xs transition ${
                    hit
                      ? 'border-emerald-500/60 bg-emerald-950/40'
                      : 'border-slate-800 bg-slate-900/60'
                  }`}
                >
                  <span className="font-bold text-slate-300 w-12">Way {w.way}</span>
                  <button
                    onClick={() =>
                      setWays((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, valid: !x.valid } : x))
                      )
                    }
                    className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                      w.valid ? 'bg-sky-500/25 text-sky-300' : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    V={w.valid ? 1 : 0}
                  </button>
                  <input
                    value={w.tag}
                    maxLength={4}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^01]/g, '');
                      setWays((prev) => prev.map((x, i) => (i === idx ? { ...x, tag: val } : x)));
                    }}
                    className="w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-center text-amber-300"
                  />
                  <span className={`px-2 py-0.5 rounded text-[11px] ${eq ? 'bg-cyan-500/20 text-cyan-300' : 'bg-slate-800 text-slate-500'}`}>
                    XNOR({eq ? 1 : 0})
                  </span>
                  <span className="text-slate-500">→</span>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                      hit ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    AND = {hit ? 1 : 0}
                  </span>
                </div>
              );
            })}
            <div
              className={`rounded-xl border p-2.5 text-center font-mono text-xs font-bold ${
                cacheHitSignal
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              4-Input OR Gate (L1_HIT) = {wayMatches.map((m) => (m ? '1' : '0')).join(' OR ')} →{' '}
              {cacheHitSignal ? '1 (SERVE FROM L1)' : '0 (FORWARD TO L2)'}
            </div>
          </div>
        </div>

        {/* CircuitVerse Block 2 & 3: FP Adder Datapath + DMA Controller FSM */}
        <div className="panel-3d rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
              <CircuitBoard className="h-4 w-4" /> CircuitVerse Blocks: DMA Arbiter FSM &amp; FP32 Adder
            </h3>
            <button
              onClick={advanceDmaFsm}
              className="rounded-lg bg-amber-500/20 border border-amber-400/50 px-3 py-1 text-xs font-bold text-amber-200 hover:bg-amber-500/30"
            >
              Clock Pulse (Step FSM)
            </button>
          </div>

          {/* DMA FSM Diagram */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">DMA Bus Arbiter State Machine</span>
              <div className="flex gap-1.5">
                {(['BURST', 'CYCLE_STEAL'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setDmaMode(m)}
                    className={`rounded px-2 py-0.5 font-mono text-[10px] ${
                      dmaMode === m
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-[10px]">
              {[
                { id: 'IDLE', label: 'IDLE', desc: 'CPU owns bus' },
                { id: 'HOLD_REQ', label: 'HOLD=1', desc: 'DMA requests' },
                { id: 'HLDA_GRANT', label: 'HLDA=1', desc: 'CPU grants bus' },
                {
                  id: 'XFER',
                  label: dmaMode === 'BURST' ? 'BURST XFER' : 'STEAL BEAT',
                  desc: dmaMode === 'BURST' ? 'Full block' : '1 beat/cycle',
                },
                { id: 'INTR_DONE', label: 'IRQ=1', desc: 'Done interrupt' },
              ].map((st) => (
                <div
                  key={st.id}
                  onClick={() => setDmaState(st.id as any)}
                  className={`cursor-pointer rounded-xl border p-2 transition ${
                    dmaState === st.id
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200 shadow-amber scale-105'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400'
                  }`}
                >
                  <div className="font-bold">{st.label}</div>
                  <div className="text-[9px] mt-0.5 opacity-80">{st.desc}</div>
                </div>
              ))}
            </div>
          </div>

          {/* IEEE 754 FP32 Hardware Adder Pipeline Diagram */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2">
            <div className="text-xs font-bold text-indigo-300">
              IEEE 754 FP32 Hardware Adder Datapath (5-Stage Combinational Logic)
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-[10px]">
              {[
                { stage: '1. Exp Sub', detail: 'ΔE = |Ea - Eb|' },
                { stage: '2. Barrel Shift', detail: 'Align Mantissa' },
                { stage: '3. 24b ALU', detail: 'Add/Sub Signif.' },
                { stage: '4. LZD + Shift', detail: 'Normalize 1.M' },
                { stage: '5. GRS Round', detail: 'Pack S|E|M' },
              ].map((blk, i) => (
                <div key={i} className="rounded-lg border border-indigo-500/35 bg-indigo-950/35 p-2">
                  <div className="font-bold text-indigo-200">{blk.stage}</div>
                  <div className="text-[9px] text-slate-400 mt-0.5">{blk.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: CPUlator-Style Interactive ARMv7 Assembly Simulator */}
      <div className="panel-3d rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
              <Cpu className="h-4 w-4" /> CPUlator Assembly Execution Lab (ARMv7 / VFP)
            </h3>
            <p className="text-xs text-slate-400">{prog.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {ASM_PROGRAMS.map((p, idx) => (
              <button
                key={p.id}
                onClick={() => selectProgram(idx)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  progIdx === idx
                    ? 'bg-emerald-500/25 border border-emerald-400/60 text-emerald-200'
                    : 'bg-slate-900 border border-slate-700 text-slate-300'
                }`}
              >
                {p.title.split(':')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Code View */}
          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center gap-2">
              <button
                onClick={stepAsm}
                className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:brightness-110"
              >
                <StepForward className="h-3.5 w-3.5" /> Step Instruction
              </button>
              <button
                onClick={() => {
                  let curLine = lineIdx;
                  let curRegs = regs;
                  let curMem = mem;
                  let lastNote = '';
                  for (let k = 0; k < 6; k++) {
                    const out = prog.executeLine(curLine, curRegs, curMem);
                    curLine = out.nextLine;
                    curRegs = out.regs;
                    curMem = out.mem;
                    lastNote = out.note;
                  }
                  setLineIdx(curLine);
                  setRegs(curRegs);
                  setMem(curMem);
                  setAsmNote(lastNote);
                }}
                className="flex items-center gap-1 rounded-lg bg-cyan-500/20 border border-cyan-400/50 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30"
              >
                <Play className="h-3.5 w-3.5" /> Run Burst
              </button>
              <button
                onClick={resetAsm}
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950 p-2 font-mono text-xs space-y-0.5">
              {prog.code.map((line, i) => (
                <div
                  key={i}
                  className={`flex items-center gap-2 rounded px-2 py-1 ${
                    i === lineIdx
                      ? 'bg-emerald-500/20 border-l-2 border-emerald-400 text-emerald-200 font-semibold'
                      : 'text-slate-300'
                  }`}
                >
                  <span className="w-8 text-[10px] text-slate-500">0x{(i * 4).toString(16).padStart(2, '0')}</span>
                  <span>{line}</span>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/30 px-3 py-2 font-mono text-xs text-cyan-200">
              Execution Trace: {asmNote}
            </div>
          </div>

          {/* Registers & Memory */}
          <div className="lg:col-span-5 space-y-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/85 p-3">
              <div className="text-xs font-bold text-slate-300 mb-2">CPU / VFP Registers</div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-xs">
                {Object.entries(regs).map(([k, v]) => (
                  <div key={k} className="flex justify-between rounded bg-slate-900 px-2 py-1 border border-slate-800">
                    <span className="text-amber-300">{k}</span>
                    <span className="text-slate-100">
                      {k.startsWith('S') ? Number(v).toFixed(2) : `0x${Number(v).toString(16)} (${v})`}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/85 p-3">
              <div className="text-xs font-bold text-slate-300 mb-2">Memory Words / DMAC MMIO</div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-xs">
                {Object.entries(mem).map(([k, v]) => (
                  <div key={k} className="flex justify-between rounded bg-slate-900 px-2 py-1 border border-slate-800">
                    <span className="text-cyan-300">{k}</span>
                    <span className="text-emerald-300">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
