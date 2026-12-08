// Automated verification test for the COA Simulation Engine & SQLite database
import assert from 'node:assert/strict';
import { initDatabase, db } from './db.js';
import { runFullSimulation } from './sim/engine.js';
import { calculateRailFareIEEE754, traceFloat32Addition } from './sim/ieee754.js';

initDatabase();

const presets = db.prepare('SELECT * FROM presets').all();
assert.ok(presets.length >= 4, 'Should seed at least 4 presets');

const pnrs = db.prepare('SELECT * FROM pnr_transactions').all();
assert.ok(pnrs.length >= 3, 'Should seed initial PNR transactions');

const baselineConfig = JSON.parse(presets[0].config_json);
const optimizedConfig = JSON.parse(presets[1].config_json);

const resBase = runFullSimulation(baselineConfig);
const resOpt = runFullSimulation(optimizedConfig);

assert.ok(resOpt.headlineMetrics.l1HitRatioPct > resBase.headlineMetrics.l1HitRatioPct, 'Optimized 4-way L1 should beat DM L1');
assert.ok(resOpt.headlineMetrics.amatCycles < resBase.headlineMetrics.amatCycles, 'Optimized AMAT should be lower than Baseline AMAT');
assert.ok(resOpt.headlineMetrics.cpuCyclesSavedByDMA > 0, 'DMA should save CPU cycles vs PIO');
assert.ok(resOpt.playbackEvents.length > 50, 'Should generate 3D playback events');

// Verify Exception Handling
let caughtCacheErr = false;
try {
  runFullSimulation({ ...baselineConfig, l1: { ...baselineConfig.l1, sizeBytes: 3000 } });
} catch (e) {
  caughtCacheErr = e.code === 'INVALID_CACHE_CONFIG';
}
assert.ok(caughtCacheErr, 'Should catch non-power-of-2 cache size');

const overflowTrace = traceFloat32Addition(3.4e38, 3.4e38);
assert.ok(overflowTrace.exceptions.some((x) => x.code === 'FP_OVERFLOW'), 'Should detect FP32 overflow');

const fare = calculateRailFareIEEE754({ trainClass: '3A', distanceKm: 1384, isTatkal: true, passengerCount: 4, isRefund: true });
assert.ok(fare.fp32.grandTotal > 0 && fare.fp32.refundAmount > 0, 'Fare and refund should compute cleanly');

console.log('ALL COA SIMULATION ENGINE & SQLITE DB TESTS PASSED!');
