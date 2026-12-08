// Unified Simulation Orchestrator
import { generateWorkload } from './workload.js';
import { simulateVirtualMemory } from './virtualMemory.js';
import { simulateCacheHierarchy } from './cache.js';
import { calculateRailFareIEEE754 } from './ieee754.js';
import { simulateIOModes } from './dma.js';
import { simulateParallelExecution } from './parallel.js';

export function runFullSimulation(rawConfig = {}) {
  const config = {
    name: rawConfig.name || 'Custom Indian Rail Server Run',
    workloadMode: rawConfig.workloadMode || 'peak_tatkal',
    numAccesses: Number(rawConfig.numAccesses ?? 2000),
    arrivalRate: Number(rawConfig.arrivalRate ?? 10000),
    locality: Number(rawConfig.locality ?? 0.75),
    writeRatio: Number(rawConfig.writeRatio ?? 0.28),
    hotTrainRatio: Number(rawConfig.hotTrainRatio ?? 0.78),
    seed: Number(rawConfig.seed ?? 2026),
    cores: Number(rawConfig.cores ?? 4),
    dramLatency: Number(rawConfig.dramLatency ?? 120),
    l1: {
      sizeBytes: Number(rawConfig.l1?.sizeBytes ?? 4096),
      blockSize: Number(rawConfig.l1?.blockSize ?? 64),
      associativity: rawConfig.l1?.associativity === 'full' ? 'full' : Number(rawConfig.l1?.associativity ?? 4),
      replacementPolicy: rawConfig.l1?.replacementPolicy || 'LRU',
      writePolicy: rawConfig.l1?.writePolicy || 'WRITE_BACK',
      hitLatency: Number(rawConfig.l1?.hitLatency ?? 2),
    },
    l2: {
      sizeBytes: Number(rawConfig.l2?.sizeBytes ?? 32768),
      blockSize: Number(rawConfig.l2?.blockSize ?? 64),
      associativity: rawConfig.l2?.associativity === 'full' ? 'full' : Number(rawConfig.l2?.associativity ?? 8),
      replacementPolicy: rawConfig.l2?.replacementPolicy || 'LRU',
      writePolicy: rawConfig.l2?.writePolicy || 'WRITE_BACK',
      hitLatency: Number(rawConfig.l2?.hitLatency ?? 12),
    },
    vm: {
      pageSize: Number(rawConfig.vm?.pageSize ?? 4096),
      numPhysicalFrames: Number(rawConfig.vm?.numPhysicalFrames ?? 32),
      tlbEntries: Number(rawConfig.vm?.tlbEntries ?? 16),
      tlbLatency: Number(rawConfig.vm?.tlbLatency ?? 1),
      pageTableLatency: Number(rawConfig.vm?.pageTableLatency ?? 28),
      pageFaultPenalty: Number(rawConfig.vm?.pageFaultPenalty ?? 4500),
      replacementPolicy: rawConfig.vm?.replacementPolicy || 'LRU',
    },
    io: {
      mode: rawConfig.io?.mode || 'DMA_BURST',
      transferSizeKB: Number(rawConfig.io?.transferSizeKB ?? 64),
      blockSizeBytes: Number(rawConfig.io?.blockSizeBytes ?? 4096),
      busWidthBytes: Number(rawConfig.io?.busWidthBytes ?? 8),
      burstLengthBeats: Number(rawConfig.io?.burstLengthBeats ?? 16),
      stealFraction: Number(rawConfig.io?.stealFraction ?? 0.25),
      diskSeekCycles: Number(rawConfig.io?.diskSeekCycles ?? 800),
      interruptOverheadCycles: Number(rawConfig.io?.interruptOverheadCycles ?? 140),
    },
    fare: {
      trainClass: rawConfig.fare?.trainClass || '3A',
      distanceKm: Number(rawConfig.fare?.distanceKm ?? 1384),
      isTatkal: rawConfig.fare?.isTatkal ?? true,
      passengerCount: Number(rawConfig.fare?.passengerCount ?? 4),
      isRefund: rawConfig.fare?.isRefund ?? false,
      batchScale: Number(rawConfig.fare?.batchScale ?? 10000),
    },
  };

  if (!Number.isFinite(config.dramLatency) || config.dramLatency < 20 || config.dramLatency > 2000) {
    const err = new Error(`dramLatency (${config.dramLatency}) must be between 20 and 2000 cycles`);
    err.code = 'INVALID_DRAM_LATENCY';
    throw err;
  }

  // 1. Workload Trace
  const workload = generateWorkload(config);

  // 2. Virtual Memory + TLB + Page Table
  const vmResult = simulateVirtualMemory(workload.events, config.vm);

  // 3. Multi-Level L1 + L2 + DRAM Cache Hierarchy
  const cacheResult = simulateCacheHierarchy(
    vmResult.physicalAccesses,
    config.l1,
    config.l2,
    config.dramLatency
  );

  // 4. IEEE 754 Floating-Point Fare / GST / Tatkal / Refund Processing
  const fareResult = calculateRailFareIEEE754(config.fare);

  // 5. DMA & I/O Interfacing
  const ioResult = simulateIOModes(config.io);

  // 6. Multi-Core Parallelism & Cache Contention
  const parallelResult = simulateParallelExecution({
    events: workload.events,
    cores: config.cores,
    cacheResult,
    vmResult,
    ioResult,
    arrivalRate: config.arrivalRate,
    hotTrainRatio: config.hotTrainRatio,
  });

  // 7. Merge 3D Playback Timeline (first 120 events combining VM + Cache outcomes)
  const playbackEvents = vmResult.sampleTranslations.map((vmStep, idx) => {
    const cStep = cacheResult.stepOutcomes[idx] || {};
    return {
      ...vmStep,
      levelHit: cStep.levelHit || 'L1',
      l1Hit: Boolean(cStep.l1Hit),
      l2Hit: cStep.l2Hit,
      cacheCycles: cStep.cycles || 2,
      totalStepCycles: vmStep.vmCycles + (cStep.cycles || 2),
      missType: cStep.missType || null,
      coreId: workload.events[idx]?.coreId ?? 0,
      trainName: workload.events[idx]?.trainName ?? '',
    };
  });

  const headlineMetrics = {
    l1HitRatioPct: cacheResult.l1.hitRatioPct,
    l2HitRatioPct: cacheResult.l2.hitRatioPct,
    globalHitRatioPct: cacheResult.globalHitRatePct,
    amatCycles: cacheResult.observedAMAT,
    theoreticalAMAT: cacheResult.theoreticalAMAT,
    tlbHitRatePct: vmResult.metrics.tlbHitRatePct,
    pageFaultRatePct: vmResult.metrics.pageFaultRatePct,
    pageFaults: vmResult.metrics.pageFaults,
    totalExecutionCycles: parallelResult.parallelExecutionCycles,
    cpi: parallelResult.effectiveCPI,
    speedup: parallelResult.speedup,
    cpuCyclesSavedByDMA: ioResult.selected.cpuCyclesSavedVsPIO,
    dmaSavedPct: ioResult.selected.cpuSavedPct,
    fp32RoundingDriftRupees: fareResult.roundingComparison.cumulativeDriftRupees,
    bottleneckStatus: parallelResult.bottleneckStatus,
  };

  return {
    config,
    headlineMetrics,
    workload: workload.summary,
    virtualMemory: {
      metrics: vmResult.metrics,
      sampleTranslations: vmResult.sampleTranslations.slice(0, 40),
    },
    cache: {
      l1: cacheResult.l1,
      l2: cacheResult.l2,
      dramLatency: cacheResult.dramLatency,
      dramReads: cacheResult.dramReads,
      dramWrites: cacheResult.dramWrites,
      totalMemoryAccessCycles: cacheResult.totalMemoryAccessCycles,
      theoreticalAMAT: cacheResult.theoreticalAMAT,
      observedAMAT: cacheResult.observedAMAT,
      globalHitRatePct: cacheResult.globalHitRatePct,
    },
    ieee754: fareResult,
    io: ioResult,
    parallel: parallelResult,
    playbackEvents,
  };
}
