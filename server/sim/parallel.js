// Parallel Processing & Multi-Core Contention Model
// Models concurrent booking threads/cores, MESI cache coherence invalidations on hot train seat-maps,
// shared L2/bus contention, CPI, Speedup, and Throughput (bookings/sec).

export function simulateParallelExecution({
  events,
  cores = 4,
  cacheResult,
  vmResult,
  ioResult,
  arrivalRate = 10000,
  hotTrainRatio = 0.78,
}) {
  if (!Number.isInteger(cores) || cores < 1 || cores > 32) {
    const err = new Error(`cores (${cores}) must be an integer between 1 and 32`);
    err.code = 'INVALID_CORE_COUNT';
    throw err;
  }

  const numAccesses = Math.max(1, events.length);
  const writeCount = events.filter((e) => e.isWrite).length;

  // Base compute cycles per request (instruction decode + ALU fee check + branch)
  const baseComputeCyclesPerReq = 6;
  const totalBaseComputeCycles = numAccesses * baseComputeCyclesPerReq;

  // Coherence invalidations happen when multiple cores write to shared hot-train seat-map lines
  const sharingFactor = cores === 1 ? 0 : Math.min(0.95, hotTrainRatio * (1 - 1 / cores));
  const coherenceInvalidations = Math.round(writeCount * sharingFactor * 0.65);
  const coherencePenaltyPerEvent = 34; // snoop + invalidate + RFO (Read For Ownership)
  const coherenceCycles = coherenceInvalidations * coherencePenaltyPerEvent;

  // Bus / Lock contention factor scales non-linearly on hot trains when cores > 4
  const contentionMultiplier =
    cores === 1 ? 1.0 : 1 + 0.045 * Math.pow(cores - 1, 1.35) * hotTrainRatio;

  const memoryCycles = cacheResult.totalMemoryAccessCycles + vmResult.metrics.totalVmCycles;
  const ioCpuCycles = ioResult.selected.cpuCyclesConsumed;

  const singleCoreTotalCycles = totalBaseComputeCycles + memoryCycles + ioCpuCycles;

  // Parallel execution distributes compute + non-contended memory across cores,
  // while serializing critical seat-map locks, coherence traffic, and I/O interrupts.
  const serialFraction = Math.min(0.45, 0.06 + hotTrainRatio * 0.14);
  const parallelWork = (totalBaseComputeCycles + memoryCycles) * (1 - serialFraction);
  const serialWork = (totalBaseComputeCycles + memoryCycles) * serialFraction + ioCpuCycles;

  const parallelExecutionCycles = Math.round(
    (parallelWork / cores) * contentionMultiplier + serialWork + coherenceCycles
  );

  const speedup = Number((singleCoreTotalCycles / Math.max(1, parallelExecutionCycles)).toFixed(2));
  const efficiencyPct = Number(((speedup / cores) * 100).toFixed(1));

  // CPI: assuming 2.4 instructions per memory-subsystem booking event on average
  const totalInstructions = numAccesses * 2.4;
  const effectiveCPI = Number((parallelExecutionCycles / totalInstructions).toFixed(3));

  // Assuming 3.0 GHz server clock for realistic throughput projection
  const clockHz = 3.0e9;
  const cyclesPerBooking = parallelExecutionCycles / Math.max(1, numAccesses / 3);
  const maxServerThroughput = Math.round(clockHz / Math.max(1, cyclesPerBooking * 2500));
  const queuePressureRatio = Number((arrivalRate / Math.max(1, maxServerThroughput)).toFixed(2));

  // Generate scaling curve across 1, 2, 4, 8, 16 cores for graphs
  const scalingCurve = [1, 2, 4, 8, 16].map((c) => {
    const sf = c === 1 ? 0 : Math.min(0.95, hotTrainRatio * (1 - 1 / c));
    const coh = Math.round(writeCount * sf * 0.65) * coherencePenaltyPerEvent;
    const cm = c === 1 ? 1.0 : 1 + 0.045 * Math.pow(c - 1, 1.35) * hotTrainRatio;
    const cyc = Math.round((parallelWork / c) * cm + serialWork + coh);
    const sp = Number((singleCoreTotalCycles / Math.max(1, cyc)).toFixed(2));
    return {
      cores: c,
      executionCycles: cyc,
      speedup: sp,
      coherenceInvalidations: Math.round(writeCount * sf * 0.65),
      efficiencyPct: Number(((sp / c) * 100).toFixed(1)),
    };
  });

  return {
    cores,
    singleCoreTotalCycles,
    parallelExecutionCycles,
    speedup,
    efficiencyPct,
    effectiveCPI,
    coherenceInvalidations,
    coherenceCycles,
    contentionOverheadPct: Number(((contentionMultiplier - 1) * 100).toFixed(1)),
    maxServerThroughputBookingsPerSec: maxServerThroughput,
    arrivalRate,
    queuePressureRatio,
    bottleneckStatus:
      queuePressureRatio > 1.0
        ? 'SATURATED (Queue Backlog Forming)'
        : queuePressureRatio > 0.75
        ? 'HIGH LOAD (Near Saturation)'
        : 'HEALTHY (Real-Time Headroom)',
    scalingCurve,
  };
}
