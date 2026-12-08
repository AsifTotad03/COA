// I/O Interfacing & DMA Controller Model
// Compares Programmed I/O (PIO), Interrupt-Driven I/O, DMA Burst Mode, and DMA Cycle-Stealing Mode.

export function simulateIOModes(ioConfig = {}) {
  const {
    mode = 'DMA_BURST',
    transferSizeKB = 64,
    blockSizeBytes = 4096,
    busWidthBytes = 8,
    burstLengthBeats = 16,
    stealFraction = 0.25,
    diskSeekCycles = 800,
    interruptOverheadCycles = 140,
  } = ioConfig;

  if (!['PIO', 'INTERRUPT', 'DMA_BURST', 'DMA_CYCLE_STEAL'].includes(mode)) {
    const err = new Error(`Invalid I/O mode "${mode}"`);
    err.code = 'INVALID_IO_MODE';
    throw err;
  }
  if (transferSizeKB < 1 || transferSizeKB > 4096) {
    const err = new Error(`transferSizeKB (${transferSizeKB}) must be between 1 and 4096 KB`);
    err.code = 'INVALID_IO_CONFIG';
    throw err;
  }

  const totalBytes = transferSizeKB * 1024;
  const totalWords = Math.ceil(totalBytes / busWidthBytes);
  const numBlocks = Math.max(1, Math.ceil(totalBytes / blockSizeBytes));
  const busTransferCycles = totalWords; // 1 bus beat per busWidthBytes
  const dmaSetupCycles = 24;

  // 1. Programmed I/O (PIO): CPU busy-waits during disk seek + executes load/store loop for every word
  const pioPollCyclesPerBlock = diskSeekCycles;
  const pioCpuWordLoopCycles = totalWords * 4; // status check + load + store + branch
  const pioCpuCycles = numBlocks * pioPollCyclesPerBlock + pioCpuWordLoopCycles;
  const pioTotalCycles = pioCpuCycles;

  // 2. Interrupt-Driven I/O: CPU initiates each block, freed during seek, interrupted per word/sector (sector = 512B)
  const sectorsPerTransfer = Math.max(1, Math.ceil(totalBytes / 512));
  const intCpuSetupAndService = numBlocks * 18 + sectorsPerTransfer * (interruptOverheadCycles + 16);
  const intTotalIoCycles = numBlocks * diskSeekCycles + sectorsPerTransfer * (interruptOverheadCycles + 64);

  // 3. DMA Burst Mode: CPU sets up DMA once per block, DMA holds bus in bursts, 1 interrupt on completion
  const numBursts = Math.ceil(totalWords / burstLengthBeats);
  const dmaBurstCpuCycles = numBlocks * dmaSetupCycles + interruptOverheadCycles + numBursts * 2;
  const dmaBurstTotalIoCycles =
    numBlocks * diskSeekCycles + dmaSetupCycles + busTransferCycles + interruptOverheadCycles;

  // 4. DMA Cycle-Stealing Mode: DMA steals 1 bus cycle every (1/stealFraction) cycles; CPU runs almost uninterrupted
  const effectiveSteal = Math.min(0.8, Math.max(0.05, stealFraction));
  const dmaStealCpuStallCycles = Math.round(busTransferCycles * effectiveSteal * 0.35);
  const dmaStealCpuCycles = numBlocks * dmaSetupCycles + interruptOverheadCycles + dmaStealCpuStallCycles;
  const dmaStealTotalIoCycles =
    numBlocks * diskSeekCycles +
    dmaSetupCycles +
    Math.ceil(busTransferCycles / effectiveSteal) +
    interruptOverheadCycles;

  const modes = {
    PIO: {
      mode: 'PIO',
      label: 'Programmed I/O (Polling)',
      cpuCyclesConsumed: pioCpuCycles,
      totalIoCycles: pioTotalCycles,
      cpuCyclesSavedVsPIO: 0,
      cpuSavedPct: 0,
      cpuFreePct: 0,
      busUtilizationPct: 100,
    },
    INTERRUPT: {
      mode: 'INTERRUPT',
      label: 'Interrupt-Driven I/O',
      cpuCyclesConsumed: intCpuSetupAndService,
      totalIoCycles: intTotalIoCycles,
      cpuCyclesSavedVsPIO: Math.max(0, pioCpuCycles - intCpuSetupAndService),
      cpuSavedPct: Number((((pioCpuCycles - intCpuSetupAndService) / pioCpuCycles) * 100).toFixed(2)),
      cpuFreePct: Number((((intTotalIoCycles - intCpuSetupAndService) / Math.max(1, intTotalIoCycles)) * 100).toFixed(1)),
      busUtilizationPct: 68,
    },
    DMA_BURST: {
      mode: 'DMA_BURST',
      label: 'DMA (Burst Mode)',
      cpuCyclesConsumed: dmaBurstCpuCycles,
      totalIoCycles: dmaBurstTotalIoCycles,
      cpuCyclesSavedVsPIO: Math.max(0, pioCpuCycles - dmaBurstCpuCycles),
      cpuSavedPct: Number((((pioCpuCycles - dmaBurstCpuCycles) / pioCpuCycles) * 100).toFixed(2)),
      cpuFreePct: Number((((dmaBurstTotalIoCycles - dmaBurstCpuCycles) / Math.max(1, dmaBurstTotalIoCycles)) * 100).toFixed(1)),
      busUtilizationPct: 92,
    },
    DMA_CYCLE_STEAL: {
      mode: 'DMA_CYCLE_STEAL',
      label: 'DMA (Cycle-Stealing)',
      cpuCyclesConsumed: dmaStealCpuCycles,
      totalIoCycles: dmaStealTotalIoCycles,
      cpuCyclesSavedVsPIO: Math.max(0, pioCpuCycles - dmaStealCpuCycles),
      cpuSavedPct: Number((((pioCpuCycles - dmaStealCpuCycles) / pioCpuCycles) * 100).toFixed(2)),
      cpuFreePct: Number((((dmaStealTotalIoCycles - dmaStealCpuCycles) / Math.max(1, dmaStealTotalIoCycles)) * 100).toFixed(1)),
      busUtilizationPct: Number((effectiveSteal * 100).toFixed(1)),
    },
  };

  return {
    selectedMode: mode,
    transferSizeKB,
    totalBytes,
    totalWords,
    numBlocks,
    selected: modes[mode],
    comparison: Object.values(modes),
  };
}
