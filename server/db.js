import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'railwaycoa.db');
export const db = new DatabaseSync(DB_PATH);

export function initDatabase() {
  db.exec(`
    DROP TABLE IF EXISTS team_contributions;
    DROP TABLE IF EXISTS report_sections;

    CREATE TABLE IF NOT EXISTS simulation_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      workload_mode TEXT NOT NULL,
      config_json TEXT NOT NULL,
      metrics_json TEXT NOT NULL,
      summary_json TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS presets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      config_json TEXT NOT NULL,
      is_default INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS pnr_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pnr_number TEXT NOT NULL,
      train_number TEXT NOT NULL,
      train_name TEXT NOT NULL,
      train_class TEXT NOT NULL,
      distance_km REAL NOT NULL,
      passengers INTEGER NOT NULL,
      is_tatkal INTEGER NOT NULL,
      is_refund INTEGER NOT NULL,
      fare_fp32 REAL NOT NULL,
      fare_fp64 REAL NOT NULL,
      rounding_error REAL NOT NULL,
      ieee754_hex TEXT NOT NULL,
      refund_amount REAL NOT NULL,
      cache_level_hit TEXT NOT NULL,
      execution_cycles INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS benchmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      workload_mode TEXT NOT NULL,
      results_json TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  seedPresets();
  seedPnrTransactions();
}

function seedPresets() {
  const count = db.prepare('SELECT COUNT(*) as c FROM presets').get().c;
  if (count > 0) return;

  const presets = [
    {
      title: 'Tatkal Peak Surge — Baseline (Direct-Mapped + PIO)',
      description:
        '10:00 AM Tatkal surge with 1 core, Direct-Mapped L1, FIFO paging, and Programmed I/O. Exposes severe conflict misses, CPU stalls, and high AMAT.',
      category: 'Baseline Bottleneck',
      is_default: 0,
      config_json: JSON.stringify({
        name: 'Tatkal Baseline (DM + PIO)',
        workloadMode: 'peak_tatkal',
        numAccesses: 2400,
        arrivalRate: 12000,
        locality: 0.72,
        writeRatio: 0.3,
        hotTrainRatio: 0.78,
        seed: 2026,
        cores: 1,
        dramLatency: 120,
        l1: {
          sizeBytes: 2048,
          blockSize: 64,
          associativity: 1,
          replacementPolicy: 'FIFO',
          writePolicy: 'WRITE_THROUGH',
          hitLatency: 2,
        },
        l2: {
          sizeBytes: 16384,
          blockSize: 64,
          associativity: 2,
          replacementPolicy: 'FIFO',
          writePolicy: 'WRITE_THROUGH',
          hitLatency: 12,
        },
        vm: {
          pageSize: 4096,
          numPhysicalFrames: 16,
          tlbEntries: 8,
          tlbLatency: 1,
          pageTableLatency: 28,
          pageFaultPenalty: 4500,
          replacementPolicy: 'FIFO',
        },
        io: {
          mode: 'PIO',
          transferSizeKB: 64,
          blockSizeBytes: 4096,
          busWidthBytes: 8,
          burstLengthBeats: 16,
          stealFraction: 0.25,
          diskSeekCycles: 800,
          interruptOverheadCycles: 140,
        },
        fare: {
          trainClass: '3A',
          distanceKm: 1384,
          isTatkal: true,
          passengerCount: 4,
          isRefund: false,
        },
      }),
    },
    {
      title: 'Tatkal Peak Optimized — 4-Way L1/L2 LRU + DMA Burst + 8 Cores',
      description:
        'High-concurrency server: 4-way/8-way set-associative Write-Back caches with LRU, larger TLB, DMA Burst mode, and 8 cores.',
      category: 'Optimized Server',
      is_default: 1,
      config_json: JSON.stringify({
        name: 'Tatkal Optimized (4-Way LRU + DMA Burst)',
        workloadMode: 'peak_tatkal',
        numAccesses: 2400,
        arrivalRate: 12000,
        locality: 0.72,
        writeRatio: 0.3,
        hotTrainRatio: 0.78,
        seed: 2026,
        cores: 8,
        dramLatency: 120,
        l1: {
          sizeBytes: 8192,
          blockSize: 64,
          associativity: 4,
          replacementPolicy: 'LRU',
          writePolicy: 'WRITE_BACK',
          hitLatency: 2,
        },
        l2: {
          sizeBytes: 65536,
          blockSize: 64,
          associativity: 8,
          replacementPolicy: 'LRU',
          writePolicy: 'WRITE_BACK',
          hitLatency: 12,
        },
        vm: {
          pageSize: 4096,
          numPhysicalFrames: 48,
          tlbEntries: 32,
          tlbLatency: 1,
          pageTableLatency: 28,
          pageFaultPenalty: 4500,
          replacementPolicy: 'LRU',
        },
        io: {
          mode: 'DMA_BURST',
          transferSizeKB: 64,
          blockSizeBytes: 4096,
          busWidthBytes: 8,
          burstLengthBeats: 16,
          stealFraction: 0.25,
          diskSeekCycles: 800,
          interruptOverheadCycles: 140,
        },
        fare: {
          trainClass: '2A',
          distanceKm: 1450,
          isTatkal: true,
          passengerCount: 2,
          isRefund: false,
        },
      }),
    },
    {
      title: 'Normal Booking Window — Cycle-Stealing DMA & 4 Cores',
      description:
        'Steady off-peak PNR enquiries and bookings with high locality, 2-way L1 cache, and non-blocking DMA Cycle-Stealing.',
      category: 'Normal Traffic',
      is_default: 0,
      config_json: JSON.stringify({
        name: 'Normal Window (Cycle-Stealing DMA)',
        workloadMode: 'normal',
        numAccesses: 1800,
        arrivalRate: 2500,
        locality: 0.88,
        writeRatio: 0.15,
        hotTrainRatio: 0.45,
        seed: 2026,
        cores: 4,
        dramLatency: 100,
        l1: {
          sizeBytes: 4096,
          blockSize: 64,
          associativity: 2,
          replacementPolicy: 'LRU',
          writePolicy: 'WRITE_BACK',
          hitLatency: 2,
        },
        l2: {
          sizeBytes: 32768,
          blockSize: 64,
          associativity: 4,
          replacementPolicy: 'LRU',
          writePolicy: 'WRITE_BACK',
          hitLatency: 10,
        },
        vm: {
          pageSize: 4096,
          numPhysicalFrames: 32,
          tlbEntries: 16,
          tlbLatency: 1,
          pageTableLatency: 24,
          pageFaultPenalty: 4000,
          replacementPolicy: 'LRU',
        },
        io: {
          mode: 'DMA_CYCLE_STEAL',
          transferSizeKB: 32,
          blockSizeBytes: 4096,
          busWidthBytes: 8,
          burstLengthBeats: 8,
          stealFraction: 0.2,
          diskSeekCycles: 700,
          interruptOverheadCycles: 120,
        },
        fare: {
          trainClass: 'SL',
          distanceKm: 820,
          isTatkal: false,
          passengerCount: 3,
          isRefund: true,
        },
      }),
    },
    {
      title: 'Multi-Core Coherence & Contention Stress (16 Cores)',
      description:
        '16 concurrent threads hammering hot Rajdhani/Vande Bharat seat-map lines, exposing MESI coherence invalidations and L2 contention.',
      category: 'Parallel Stress',
      is_default: 0,
      config_json: JSON.stringify({
        name: '16-Core Coherence Stress',
        workloadMode: 'peak_tatkal',
        numAccesses: 3200,
        arrivalRate: 24000,
        locality: 0.65,
        writeRatio: 0.45,
        hotTrainRatio: 0.9,
        seed: 99,
        cores: 16,
        dramLatency: 120,
        l1: {
          sizeBytes: 4096,
          blockSize: 64,
          associativity: 4,
          replacementPolicy: 'LRU',
          writePolicy: 'WRITE_BACK',
          hitLatency: 2,
        },
        l2: {
          sizeBytes: 32768,
          blockSize: 64,
          associativity: 4,
          replacementPolicy: 'LRU',
          writePolicy: 'WRITE_BACK',
          hitLatency: 14,
        },
        vm: {
          pageSize: 4096,
          numPhysicalFrames: 32,
          tlbEntries: 16,
          tlbLatency: 1,
          pageTableLatency: 28,
          pageFaultPenalty: 4500,
          replacementPolicy: 'LRU',
        },
        io: {
          mode: 'INTERRUPT',
          transferSizeKB: 64,
          blockSizeBytes: 4096,
          busWidthBytes: 8,
          burstLengthBeats: 16,
          stealFraction: 0.25,
          diskSeekCycles: 800,
          interruptOverheadCycles: 140,
        },
        fare: {
          trainClass: '1A',
          distanceKm: 1384,
          isTatkal: true,
          passengerCount: 2,
          isRefund: false,
        },
      }),
    },
  ];

  const stmt = db.prepare(
    'INSERT INTO presets (title, description, category, config_json, is_default) VALUES (?, ?, ?, ?, ?)'
  );
  for (const p of presets) {
    stmt.run(p.title, p.description, p.category, p.config_json, p.is_default);
  }
}

function seedPnrTransactions() {
  const count = db.prepare('SELECT COUNT(*) as c FROM pnr_transactions').get().c;
  if (count > 0) return;

  const initialPnrs = [
    [
      '8429104512',
      '12951',
      'Mumbai Rajdhani Express',
      '3A',
      1384,
      4,
      1,
      0,
      10898.612,
      10898.6128,
      0.0008,
      '0x462A4A73',
      0,
      'L1',
      14,
    ],
    [
      '6190348821',
      '22436',
      'Vande Bharat Express',
      'CC',
      759,
      2,
      1,
      0,
      3719.01,
      3719.0125,
      0.0025,
      '0x45687029',
      0,
      'L1',
      16,
    ],
    [
      '4501928374',
      '12627',
      'Karnataka Express',
      'SL',
      820,
      3,
      0,
      1,
      1542.9,
      1542.9,
      0,
      '0x44C0DCCD',
      1165.2,
      'L2',
      38,
    ],
  ];

  const stmt = db.prepare(`
    INSERT INTO pnr_transactions (
      pnr_number, train_number, train_name, train_class, distance_km, passengers,
      is_tatkal, is_refund, fare_fp32, fare_fp64, rounding_error, ieee754_hex,
      refund_amount, cache_level_hit, execution_cycles
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const row of initialPnrs) {
    stmt.run(...row);
  }
}
