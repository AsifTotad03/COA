// Virtual Memory Subsystem Simulator
// Models TLB, Page Table, Page Faults, and FIFO / LRU Page Replacement

function isPowerOfTwo(n) {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

export function simulateVirtualMemory(events, vmConfig) {
  const {
    pageSize = 4096,
    numPhysicalFrames = 32,
    tlbEntries = 16,
    tlbLatency = 1,
    pageTableLatency = 28,
    pageFaultPenalty = 4500,
    replacementPolicy = 'LRU',
  } = vmConfig;

  if (!isPowerOfTwo(pageSize) || pageSize < 256 || pageSize > 65536) {
    const err = new Error(`VM: pageSize (${pageSize}) must be a power of 2 between 256B and 64KB`);
    err.code = 'INVALID_VM_CONFIG';
    throw err;
  }
  if (numPhysicalFrames < 2 || numPhysicalFrames > 1024) {
    const err = new Error(`VM: numPhysicalFrames (${numPhysicalFrames}) must be between 2 and 1024`);
    err.code = 'INVALID_VM_CONFIG';
    throw err;
  }
  if (tlbEntries < 1 || tlbEntries > 256) {
    const err = new Error(`VM: tlbEntries (${tlbEntries}) must be between 1 and 256`);
    err.code = 'INVALID_VM_CONFIG';
    throw err;
  }
  if (!['LRU', 'FIFO'].includes(replacementPolicy)) {
    const err = new Error(`VM: replacementPolicy must be LRU or FIFO`);
    err.code = 'INVALID_VM_CONFIG';
    throw err;
  }

  const pageOffsetBits = Math.log2(pageSize);
  const pageMask = pageSize - 1;

  // TLB: array of { vpn, ppn, dirty, lastUsed, insertedAt }
  const tlb = [];
  // Page Table: Map<vpn, { ppn, valid, dirty, lastUsed, insertedAt }>
  const pageTable = new Map();
  // Physical Frames: array of { ppn, vpn, dirty, lastUsed, insertedAt }
  const frames = [];

  let tlbHits = 0;
  let tlbMisses = 0;
  let pageHits = 0;
  let pageFaults = 0;
  let pageEvictions = 0;
  let dirtyPageWriteBacks = 0;
  let totalVmCycles = 0;

  const physicalAccesses = [];
  const sampleTranslations = [];

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const vAddr = ev.address >>> 0;
    const vpn = vAddr >>> pageOffsetBits;
    const offset = vAddr & pageMask;
    const tick = i + 1;

    let cycles = tlbLatency;
    let tlbHit = false;
    let pageFault = false;
    let evictedVpn = null;
    let ppn = 0;

    const tlbIdx = tlb.findIndex((entry) => entry.vpn === vpn);
    if (tlbIdx !== -1) {
      tlbHit = true;
      tlbHits++;
      pageHits++;
      const tlbEntry = tlb[tlbIdx];
      tlbEntry.lastUsed = tick;
      ppn = tlbEntry.ppn;
      const frame = frames.find((f) => f.ppn === ppn);
      if (frame) {
        frame.lastUsed = tick;
        if (ev.isWrite) frame.dirty = true;
      }
    } else {
      tlbMisses++;
      cycles += pageTableLatency;

      const ptEntry = pageTable.get(vpn);
      if (ptEntry && ptEntry.valid) {
        pageHits++;
        ppn = ptEntry.ppn;
        const frame = frames.find((f) => f.ppn === ppn);
        if (frame) {
          frame.lastUsed = tick;
          if (ev.isWrite) frame.dirty = true;
        }
      } else {
        // Page Fault!
        pageFault = true;
        pageFaults++;
        cycles += pageFaultPenalty;

        if (frames.length < numPhysicalFrames) {
          ppn = frames.length;
        } else {
          pageEvictions++;
          let victimIdx = 0;
          if (replacementPolicy === 'LRU') {
            let minUsed = Infinity;
            for (let k = 0; k < frames.length; k++) {
              if (frames[k].lastUsed < minUsed) {
                minUsed = frames[k].lastUsed;
                victimIdx = k;
              }
            }
          } else {
            let minInserted = Infinity;
            for (let k = 0; k < frames.length; k++) {
              if (frames[k].insertedAt < minInserted) {
                minInserted = frames[k].insertedAt;
                victimIdx = k;
              }
            }
          }

          const victim = frames[victimIdx];
          evictedVpn = victim.vpn;
          ppn = victim.ppn;
          if (victim.dirty) {
            dirtyPageWriteBacks++;
            cycles += Math.round(pageFaultPenalty * 0.35);
          }

          // Invalidate evicted VPN in Page Table and TLB
          const oldPt = pageTable.get(victim.vpn);
          if (oldPt) oldPt.valid = false;
          const oldTlbIdx = tlb.findIndex((t) => t.vpn === victim.vpn);
          if (oldTlbIdx !== -1) tlb.splice(oldTlbIdx, 1);

          frames.splice(victimIdx, 1);
        }

        frames.push({
          ppn,
          vpn,
          dirty: Boolean(ev.isWrite),
          lastUsed: tick,
          insertedAt: tick,
        });

        pageTable.set(vpn, {
          ppn,
          valid: true,
          dirty: Boolean(ev.isWrite),
          lastUsed: tick,
        });
      }

      // Update TLB (LRU replacement in TLB)
      if (tlb.length >= tlbEntries) {
        let minTlbTick = Infinity;
        let victimTlbIdx = 0;
        for (let t = 0; t < tlb.length; t++) {
          if (tlb[t].lastUsed < minTlbTick) {
            minTlbTick = tlb[t].lastUsed;
            victimTlbIdx = t;
          }
        }
        tlb.splice(victimTlbIdx, 1);
      }
      tlb.push({ vpn, ppn, lastUsed: tick, insertedAt: tick });
    }

    const physicalAddress = ((ppn << pageOffsetBits) | offset) >>> 0;
    totalVmCycles += cycles;

    physicalAccesses.push({
      ...ev,
      vpn,
      ppn,
      offset,
      physicalAddress,
      physicalHex: '0x' + physicalAddress.toString(16).padStart(8, '0'),
      tlbHit,
      pageFault,
      vmCycles: cycles,
    });

    if (i < 120) {
      sampleTranslations.push({
        id: ev.id,
        opType: ev.opType,
        trainNumber: ev.trainNumber,
        virtualHex: ev.addressHex,
        vpnHex: '0x' + vpn.toString(16),
        ppnHex: '0x' + ppn.toString(16),
        physicalHex: '0x' + physicalAddress.toString(16).padStart(8, '0'),
        tlbHit,
        pageFault,
        evictedVpn: evictedVpn !== null ? '0x' + evictedVpn.toString(16) : null,
        vmCycles: cycles,
      });
    }
  }

  const total = Math.max(1, events.length);
  return {
    physicalAccesses,
    metrics: {
      pageSize,
      pageOffsetBits,
      numPhysicalFrames,
      tlbEntries,
      replacementPolicy,
      tlbHits,
      tlbMisses,
      tlbHitRatePct: Number(((tlbHits / total) * 100).toFixed(2)),
      pageHits,
      pageFaults,
      pageFaultRatePct: Number(((pageFaults / total) * 100).toFixed(2)),
      pageEvictions,
      dirtyPageWriteBacks,
      totalVmCycles,
      avgVmTranslationCycles: Number((totalVmCycles / total).toFixed(2)),
      uniquePagesAccessed: pageTable.size,
      tlbSnapshot: tlb.slice(0, 12).map((t) => ({
        vpnHex: '0x' + t.vpn.toString(16),
        ppnHex: '0x' + t.ppn.toString(16),
        lastUsed: t.lastUsed,
      })),
      frameSnapshot: frames.slice(0, 16).map((f) => ({
        ppn: f.ppn,
        vpnHex: '0x' + f.vpn.toString(16),
        dirty: f.dirty,
        lastUsed: f.lastUsed,
      })),
    },
    sampleTranslations,
  };
}
