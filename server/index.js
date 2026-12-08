import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { db, initDatabase } from './db.js';
import { runFullSimulation } from './sim/engine.js';
import { calculateRailFareIEEE754, traceFloat32Addition } from './sim/ieee754.js';
import { HOT_TRAINS } from './sim/workload.js';

initDatabase();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (req, res) => {
  const runCount = db.prepare('SELECT COUNT(*) as c FROM simulation_runs').get().c;
  const pnrCount = db.prepare('SELECT COUNT(*) as c FROM pnr_transactions').get().c;
  const benchmarkCount = db.prepare('SELECT COUNT(*) as c FROM benchmarks').get().c;
  res.json({
    ok: true,
    service: 'Indian Rail COA Simulator API',
    course: 'UE25CS2302',
    database: 'SQLite (node:sqlite)',
    savedRuns: runCount,
    pnrCount,
    benchmarkCount,
  });
});

app.get('/api/presets', (req, res) => {
  const rows = db.prepare('SELECT * FROM presets ORDER BY id ASC').all();
  res.json(
    rows.map((r) => ({
      ...r,
      config: JSON.parse(r.config_json),
    }))
  );
});

app.post('/api/simulate', (req, res) => {
  try {
    const { saveRun = true, ...config } = req.body || {};
    const result = runFullSimulation(config);

    let savedId = null;
    if (saveRun) {
      const stmt = db.prepare(
        'INSERT INTO simulation_runs (name, workload_mode, config_json, metrics_json, summary_json) VALUES (?, ?, ?, ?, ?)'
      );
      const info = stmt.run(
        result.config.name,
        result.config.workloadMode,
        JSON.stringify(result.config),
        JSON.stringify(result.headlineMetrics),
        JSON.stringify({
          workload: result.workload,
          l1: result.cache.l1,
          l2: result.cache.l2,
          vm: result.virtualMemory.metrics,
          io: result.io.selected,
          parallel: result.parallel,
        })
      );
      savedId = Number(info.lastInsertRowid);
    }

    res.json({ savedId, ...result });
  } catch (err) {
    res.status(400).json({
      error: err.message || 'Simulation configuration error',
      code: err.code || 'SIMULATION_ERROR',
    });
  }
});

// Single-address lookup & bit decomposition with strict invalid-address exception handling
app.post('/api/memory/lookup', (req, res) => {
  try {
    const { addressInput, l1Config, vmConfig } = req.body || {};
    const raw = String(addressInput ?? '').trim();

    if (!/^0x[0-9a-fA-F]{1,8}$/i.test(raw)) {
      const err = new Error(
        `Invalid virtual address "${raw}". Must be a 32-bit hex string like 0x00104040.`
      );
      err.code = 'INVALID_ADDRESS_FORMAT';
      throw err;
    }

    const addr = Number.parseInt(raw, 16) >>> 0;
    if (addr > 0x00ffffff) {
      const err = new Error(
        `Segmentation / Address Out-of-Bounds: ${raw} exceeds server virtual address space (0x00000000 - 0x00FFFFFF).`
      );
      err.code = 'ADDRESS_OUT_OF_BOUNDS';
      throw err;
    }

    const blockSize = Number(l1Config?.blockSize ?? 64);
    const sizeBytes = Number(l1Config?.sizeBytes ?? 8192);
    const ways = l1Config?.associativity === 'full' ? sizeBytes / blockSize : Number(l1Config?.associativity ?? 4);
    const numSets = Math.max(1, sizeBytes / blockSize / ways);

    const offsetBits = Math.log2(blockSize);
    const indexBits = Math.log2(numSets);
    const tagBits = 32 - offsetBits - indexBits;

    const offset = addr & (blockSize - 1);
    const blockAddr = addr >>> offsetBits;
    const setIndex = indexBits > 0 ? blockAddr & (numSets - 1) : 0;
    const tag = blockAddr >>> indexBits;

    const pageSize = Number(vmConfig?.pageSize ?? 4096);
    const pageOffsetBits = Math.log2(pageSize);
    const vpn = addr >>> pageOffsetBits;
    const pageOffset = addr & (pageSize - 1);

    res.json({
      valid: true,
      hex: '0x' + addr.toString(16).toUpperCase().padStart(8, '0'),
      binary: addr.toString(2).padStart(32, '0'),
      cacheSplit: {
        tagBits,
        indexBits,
        offsetBits,
        tagHex: '0x' + tag.toString(16).toUpperCase(),
        setIndex,
        offset,
      },
      vmSplit: {
        pageSize,
        vpnHex: '0x' + vpn.toString(16).toUpperCase(),
        pageOffsetHex: '0x' + pageOffset.toString(16).toUpperCase(),
      },
    });
  } catch (err) {
    res.status(400).json({
      error: err.message,
      code: err.code || 'INVALID_ADDRESS',
    });
  }
});

// Quantitative benchmark sweep (DM vs 2-Way vs 4-Way vs Full, LRU vs FIFO, PIO vs DMA) saved to SQLite
app.post('/api/benchmark-suite', (req, res) => {
  try {
    const baseConfig = req.body?.config;
    if (!baseConfig) {
      return res.status(400).json({ error: 'config is required', code: 'MISSING_CONFIG' });
    }

    const mappingSweep = [
      { label: 'Direct-Mapped', assoc: 1 },
      { label: '2-Way Set', assoc: 2 },
      { label: '4-Way Set', assoc: 4 },
      { label: '8-Way Set', assoc: 8 },
      { label: 'Fully Assoc', assoc: 'full' },
    ].map((item) => {
      const r = runFullSimulation({
        ...baseConfig,
        l1: { ...baseConfig.l1, associativity: item.assoc },
      });
      return {
        label: item.label,
        l1HitRatioPct: r.headlineMetrics.l1HitRatioPct,
        amatCycles: r.headlineMetrics.amatCycles,
        conflictMisses: r.cache.l1.conflictMisses,
      };
    });

    const policySweep = ['LRU', 'FIFO', 'RANDOM'].map((pol) => {
      const r = runFullSimulation({
        ...baseConfig,
        l1: { ...baseConfig.l1, replacementPolicy: pol },
        vm: { ...baseConfig.vm, replacementPolicy: pol === 'RANDOM' ? 'FIFO' : pol },
      });
      return {
        policy: pol,
        l1HitRatioPct: r.headlineMetrics.l1HitRatioPct,
        pageFaultRatePct: r.headlineMetrics.pageFaultRatePct,
        amatCycles: r.headlineMetrics.amatCycles,
      };
    });

    const payload = { mappingSweep, policySweep };
    const info = db
      .prepare('INSERT INTO benchmarks (title, workload_mode, results_json) VALUES (?, ?, ?)')
      .run(
        `Mapping & Policy Sweep (${baseConfig.workloadMode})`,
        baseConfig.workloadMode,
        JSON.stringify(payload)
      );

    res.json({ benchmarkId: Number(info.lastInsertRowid), ...payload });
  } catch (err) {
    res.status(400).json({ error: err.message, code: err.code || 'BENCHMARK_ERROR' });
  }
});

app.get('/api/benchmarks', (req, res) => {
  const rows = db.prepare('SELECT * FROM benchmarks ORDER BY id DESC LIMIT 15').all();
  res.json(rows.map((r) => ({ ...r, results: JSON.parse(r.results_json) })));
});

// IEEE 754 Fare + PNR Transaction Persistence in SQLite
app.post('/api/ieee754/calculate', (req, res) => {
  try {
    const { saveTransaction = false, trainNumber = '12951', ...fareInput } = req.body || {};
    const result = calculateRailFareIEEE754(fareInput);

    let savedPnr = null;
    if (saveTransaction) {
      const trainObj = HOT_TRAINS.find((t) => t.number === trainNumber) || HOT_TRAINS[0];
      const pnrNumber = String(Math.floor(4000000000 + Math.random() * 5999999999));
      const cacheHit = result.isTatkal ? 'L1' : 'L2';
      const execCycles = cacheHit === 'L1' ? 14 : 36;

      const info = db
        .prepare(
          `INSERT INTO pnr_transactions (
            pnr_number, train_number, train_name, train_class, distance_km, passengers,
            is_tatkal, is_refund, fare_fp32, fare_fp64, rounding_error, ieee754_hex,
            refund_amount, cache_level_hit, execution_cycles
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          pnrNumber,
          trainObj.number,
          trainObj.name,
          result.trainClass,
          result.distanceKm,
          result.passengerCount,
          result.isTatkal ? 1 : 0,
          result.isRefund ? 1 : 0,
          result.fp32.grandTotal,
          result.fp64.grandTotal,
          Number(Math.abs(result.fp64.grandTotal - result.fp32.grandTotal).toFixed(6)),
          result.fp32.encodedGrandTotal.hex,
          result.fp32.refundAmount,
          cacheHit,
          execCycles
        );

      savedPnr = db
        .prepare('SELECT * FROM pnr_transactions WHERE id = ?')
        .get(Number(info.lastInsertRowid));
    }

    res.json({ ...result, savedPnr });
  } catch (err) {
    res.status(400).json({
      error: err.message || 'IEEE 754 Fare error',
      code: err.code || 'IEEE754_ERROR',
    });
  }
});

app.post('/api/ieee754/trace', (req, res) => {
  try {
    const { a = 1540.75, b = 77.04 } = req.body || {};
    const trace = traceFloat32Addition(a, b);
    res.json(trace);
  } catch (err) {
    res.status(400).json({
      error: err.message || 'IEEE 754 Trace error',
      code: err.code || 'IEEE754_TRACE_ERROR',
    });
  }
});

app.get('/api/pnrs', (req, res) => {
  const rows = db.prepare('SELECT * FROM pnr_transactions ORDER BY id DESC LIMIT 40').all();
  res.json(rows);
});

app.delete('/api/pnrs/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM pnr_transactions WHERE id = ?').run(id);
  res.json({ deleted: true, id });
});

app.get('/api/runs', (req, res) => {
  const rows = db
    .prepare('SELECT id, name, workload_mode, config_json, metrics_json, summary_json, created_at FROM simulation_runs ORDER BY id DESC LIMIT 40')
    .all();
  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      workloadMode: r.workload_mode,
      config: JSON.parse(r.config_json),
      metrics: JSON.parse(r.metrics_json),
      summary: JSON.parse(r.summary_json),
      createdAt: r.created_at,
    }))
  );
});

app.delete('/api/runs/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM simulation_runs WHERE id = ?').run(id);
  res.json({ deleted: true, id });
});

// Serve built frontend in production if dist/ exists
const distPath = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Indian Rail COA Simulator API running at http://localhost:${PORT}`);
});
