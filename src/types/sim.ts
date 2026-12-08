export interface CacheLevelConfig {
  sizeBytes: number;
  blockSize: number;
  associativity: number | 'full';
  replacementPolicy: 'LRU' | 'FIFO' | 'RANDOM';
  writePolicy: 'WRITE_THROUGH' | 'WRITE_BACK';
  hitLatency: number;
}

export interface VMConfig {
  pageSize: number;
  numPhysicalFrames: number;
  tlbEntries: number;
  tlbLatency: number;
  pageTableLatency: number;
  pageFaultPenalty: number;
  replacementPolicy: 'LRU' | 'FIFO';
}

export interface IOConfig {
  mode: 'PIO' | 'INTERRUPT' | 'DMA_BURST' | 'DMA_CYCLE_STEAL';
  transferSizeKB: number;
  blockSizeBytes: number;
  busWidthBytes: number;
  burstLengthBeats: number;
  stealFraction: number;
  diskSeekCycles: number;
  interruptOverheadCycles: number;
}

export interface FareConfig {
  trainClass: 'SL' | '3A' | '2A' | '1A' | 'CC';
  distanceKm: number;
  isTatkal: boolean;
  passengerCount: number;
  isRefund: boolean;
  batchScale?: number;
}

export interface SimConfig {
  name: string;
  workloadMode: 'normal' | 'peak_tatkal';
  numAccesses: number;
  arrivalRate: number;
  locality: number;
  writeRatio: number;
  hotTrainRatio: number;
  seed: number;
  cores: number;
  dramLatency: number;
  l1: CacheLevelConfig;
  l2: CacheLevelConfig;
  vm: VMConfig;
  io: IOConfig;
  fare: FareConfig;
}

export interface PlaybackEvent {
  id: number;
  opType: 'SEAT_MAP_READ' | 'PNR_ENQUIRY' | 'BOOKING_WRITE' | 'FARE_COMPUTE' | 'STORAGE_SYNC';
  trainNumber: string;
  trainName: string;
  virtualHex: string;
  vpnHex: string;
  ppnHex: string;
  physicalHex: string;
  tlbHit: boolean;
  pageFault: boolean;
  evictedVpn: string | null;
  vmCycles: number;
  levelHit: 'L1' | 'L2' | 'DRAM';
  l1Hit: boolean;
  l2Hit: boolean | null;
  cacheCycles: number;
  totalStepCycles: number;
  missType: string | null;
  coreId: number;
}

export interface SimulationResult {
  savedId?: number | null;
  config: SimConfig;
  headlineMetrics: {
    l1HitRatioPct: number;
    l2HitRatioPct: number;
    globalHitRatioPct: number;
    amatCycles: number;
    theoreticalAMAT: number;
    tlbHitRatePct: number;
    pageFaultRatePct: number;
    pageFaults: number;
    totalExecutionCycles: number;
    cpi: number;
    speedup: number;
    cpuCyclesSavedByDMA: number;
    dmaSavedPct: number;
    fp32RoundingDriftRupees: number;
    bottleneckStatus: string;
  };
  workload: any;
  virtualMemory: {
    metrics: any;
    sampleTranslations: any[];
  };
  cache: {
    l1: any;
    l2: any;
    dramLatency: number;
    dramReads: number;
    dramWrites: number;
    totalMemoryAccessCycles: number;
    theoreticalAMAT: number;
    observedAMAT: number;
    globalHitRatePct: number;
  };
  ieee754: any;
  io: any;
  parallel: any;
  playbackEvents: PlaybackEvent[];
}
