// Multi-level Configurable Cache Hierarchy Simulator (L1 + L2 + DRAM)
// Supports Direct-Mapped, N-Way Set-Associative, Fully Associative
// Replacement: LRU, FIFO, RANDOM | Write Policies: WRITE_THROUGH, WRITE_BACK
// Tracks 3C misses (Compulsory, Capacity, Conflict) & computes full AMAT.

function isPowerOfTwo(n) {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

export class CacheLevel {
  constructor(name, config) {
    this.name = name;
    const {
      sizeBytes,
      blockSize,
      associativity,
      replacementPolicy = 'LRU',
      writePolicy = 'WRITE_BACK',
      hitLatency = 2,
    } = config;

    if (!isPowerOfTwo(sizeBytes) || sizeBytes < 64 || sizeBytes > 16 * 1024 * 1024) {
      const err = new Error(`${name}: sizeBytes (${sizeBytes}) must be a power of 2 between 64B and 16MB`);
      err.code = 'INVALID_CACHE_CONFIG';
      throw err;
    }
    if (!isPowerOfTwo(blockSize) || blockSize < 4 || blockSize > sizeBytes) {
      const err = new Error(`${name}: blockSize (${blockSize}) must be a power of 2 <= sizeBytes (${sizeBytes})`);
      err.code = 'INVALID_CACHE_CONFIG';
      throw err;
    }

    const totalBlocks = sizeBytes / blockSize;
    const ways = associativity === 'full' ? totalBlocks : Number(associativity);

    if (!Number.isInteger(ways) || ways < 1 || ways > totalBlocks || !isPowerOfTwo(ways)) {
      const err = new Error(
        `${name}: associativity (${associativity}) must be a power of 2 between 1 and total blocks (${totalBlocks})`
      );
      err.code = 'INVALID_CACHE_CONFIG';
      throw err;
    }

    if (!['LRU', 'FIFO', 'RANDOM'].includes(replacementPolicy)) {
      const err = new Error(`${name}: unsupported replacementPolicy "${replacementPolicy}"`);
      err.code = 'INVALID_CACHE_CONFIG';
      throw err;
    }
    if (!['WRITE_THROUGH', 'WRITE_BACK'].includes(writePolicy)) {
      const err = new Error(`${name}: unsupported writePolicy "${writePolicy}"`);
      err.code = 'INVALID_CACHE_CONFIG';
      throw err;
    }

    this.sizeBytes = sizeBytes;
    this.blockSize = blockSize;
    this.totalBlocks = totalBlocks;
    this.ways = ways;
    this.numSets = totalBlocks / ways;
    this.replacementPolicy = replacementPolicy;
    this.writePolicy = writePolicy;
    this.hitLatency = Number(hitLatency);

    this.offsetBits = Math.log2(this.blockSize);
    this.indexBits = Math.log2(this.numSets);
    this.tagBits = 32 - this.offsetBits - this.indexBits;

    // Initialize sets
    this.sets = Array.from({ length: this.numSets }, () => []);
    this.seenBlocks = new Set();
    this.tick = 0;

    // Metrics
    this.accesses = 0;
    this.reads = 0;
    this.writes = 0;
    this.hits = 0;
    this.misses = 0;
    this.compulsoryMisses = 0;
    this.capacityMisses = 0;
    this.conflictMisses = 0;
    this.evictions = 0;
    this.writeBacks = 0;
    this.writeThroughs = 0;

    // Deterministic random state
    this._randState = 0x12345678;
  }

  _nextRand() {
    this._randState = (1664525 * this._randState + 1013904223) >>> 0;
    return this._randState / 4294967296;
  }

  decodeAddress(address) {
    const addr = address >>> 0;
    const blockAddr = addr >>> this.offsetBits;
    const offset = addr & (this.blockSize - 1);
    const setIndex = this.indexBits > 0 ? blockAddr & (this.numSets - 1) : 0;
    const tag = blockAddr >>> this.indexBits;
    return { addr, blockAddr, offset, setIndex, tag };
  }

  access(address, isWrite = false) {
    this.tick++;
    this.accesses++;
    if (isWrite) this.writes++;
    else this.reads++;

    const { blockAddr, setIndex, tag, offset } = this.decodeAddress(address);
    const set = this.sets[setIndex];

    const hitIdx = set.findIndex((line) => line.valid && line.tag === tag);

    if (hitIdx !== -1) {
      this.hits++;
      const line = set[hitIdx];
      line.lastUsed = this.tick;

      let lowerWrite = false;
      if (isWrite) {
        if (this.writePolicy === 'WRITE_BACK') {
          line.dirty = true;
        } else {
          this.writeThroughs++;
          lowerWrite = true;
        }
      }

      return {
        hit: true,
        tag,
        setIndex,
        offset,
        evictedDirty: false,
        evictedAddress: null,
        lowerWrite,
        missType: null,
      };
    }

    // Cache Miss
    this.misses++;
    let missType = 'CONFLICT';
    if (!this.seenBlocks.has(blockAddr)) {
      this.compulsoryMisses++;
      this.seenBlocks.add(blockAddr);
      missType = 'COMPULSORY';
    } else if (this.ways === this.totalBlocks) {
      // Fully associative miss on previously seen block => pure capacity miss
      this.capacityMisses++;
      missType = 'CAPACITY';
    } else {
      const totalOccupied = this.sets.reduce((acc, s) => acc + s.length, 0);
      if (totalOccupied >= this.totalBlocks) {
        this.capacityMisses++;
        missType = 'CAPACITY';
      } else {
        this.conflictMisses++;
        missType = 'CONFLICT';
      }
    }

    let evictedDirty = false;
    let evictedAddress = null;

    if (set.length >= this.ways) {
      this.evictions++;
      let victimIdx = 0;
      if (this.replacementPolicy === 'LRU') {
        let minTick = Infinity;
        for (let i = 0; i < set.length; i++) {
          if (set[i].lastUsed < minTick) {
            minTick = set[i].lastUsed;
            victimIdx = i;
          }
        }
      } else if (this.replacementPolicy === 'FIFO') {
        let minInserted = Infinity;
        for (let i = 0; i < set.length; i++) {
          if (set[i].insertedAt < minInserted) {
            minInserted = set[i].insertedAt;
            victimIdx = i;
          }
        }
      } else {
        victimIdx = Math.floor(this._nextRand() * set.length);
      }

      const victim = set.splice(victimIdx, 1)[0];
      if (victim.dirty && this.writePolicy === 'WRITE_BACK') {
        evictedDirty = true;
        this.writeBacks++;
        evictedAddress = ((victim.tag << this.indexBits) | setIndex) << this.offsetBits;
      }
    }

    // Install new block (write-allocate on write miss for write-back; no-write-allocate or write-through)
    const dirtyOnInstall = isWrite && this.writePolicy === 'WRITE_BACK';
    let lowerWrite = false;
    if (isWrite && this.writePolicy === 'WRITE_THROUGH') {
      this.writeThroughs++;
      lowerWrite = true;
    }

    set.push({
      valid: true,
      tag,
      dirty: dirtyOnInstall,
      insertedAt: this.tick,
      lastUsed: this.tick,
      blockAddr,
    });

    return {
      hit: false,
      tag,
      setIndex,
      offset,
      evictedDirty,
      evictedAddress,
      lowerWrite,
      missType,
    };
  }

  getMetrics() {
    const hitRate = this.accesses > 0 ? this.hits / this.accesses : 0;
    const missRate = this.accesses > 0 ? this.misses / this.accesses : 0;
    const occupiedLines = this.sets.reduce((acc, s) => acc + s.length, 0);
    return {
      name: this.name,
      sizeBytes: this.sizeBytes,
      blockSize: this.blockSize,
      associativity: this.ways === this.totalBlocks && this.numSets === 1 ? 'Fully Associative' : `${this.ways}-Way`,
      ways: this.ways,
      numSets: this.numSets,
      totalBlocks: this.totalBlocks,
      replacementPolicy: this.replacementPolicy,
      writePolicy: this.writePolicy,
      hitLatency: this.hitLatency,
      bitBreakdown: {
        tagBits: this.tagBits,
        indexBits: this.indexBits,
        offsetBits: this.offsetBits,
      },
      accesses: this.accesses,
      reads: this.reads,
      writes: this.writes,
      hits: this.hits,
      misses: this.misses,
      hitRate: Number(hitRate.toFixed(4)),
      missRate: Number(missRate.toFixed(4)),
      hitRatioPct: Number((hitRate * 100).toFixed(2)),
      missRatioPct: Number((missRate * 100).toFixed(2)),
      compulsoryMisses: this.compulsoryMisses,
      capacityMisses: this.capacityMisses,
      conflictMisses: this.conflictMisses,
      evictions: this.evictions,
      writeBacks: this.writeBacks,
      writeThroughs: this.writeThroughs,
      utilizationPct: Number(((occupiedLines / this.totalBlocks) * 100).toFixed(1)),
      sampleSets: this.sets.slice(0, 8).map((set, idx) => ({
        setIndex: idx,
        lines: set.map((l) => ({
          tagHex: '0x' + l.tag.toString(16),
          dirty: l.dirty,
          lastUsed: l.lastUsed,
        })),
      })),
    };
  }
}

export function simulateCacheHierarchy(physicalAccesses, l1Config, l2Config, dramLatency = 120) {
  const l1 = new CacheLevel('L1', l1Config);
  const l2 = new CacheLevel('L2', l2Config);

  let dramReads = 0;
  let dramWrites = 0;
  let totalMemoryAccessCycles = 0;
  const stepOutcomes = [];

  for (let i = 0; i < physicalAccesses.length; i++) {
    const req = physicalAccesses[i];
    let cycles = l1.hitLatency;
    const l1Res = l1.access(req.physicalAddress, req.isWrite);

    let l2Res = null;
    let levelHit = 'L1';

    if (!l1Res.hit) {
      cycles += l2.hitLatency;
      l2Res = l2.access(req.physicalAddress, false);
      if (l2Res.hit) {
        levelHit = 'L2';
      } else {
        levelHit = 'DRAM';
        dramReads++;
        cycles += dramLatency;
        if (l2Res.evictedDirty) {
          dramWrites++;
          cycles += Math.round(dramLatency * 0.5);
        }
      }
      if (l1Res.evictedDirty && l1Res.evictedAddress !== null) {
        const wbRes = l2.access(l1Res.evictedAddress, true);
        if (!wbRes.hit) {
          dramWrites++;
        }
      }
    } else if (l1Res.lowerWrite) {
      // Write-through to L2
      const wtRes = l2.access(req.physicalAddress, true);
      if (wtRes.lowerWrite || !wtRes.hit) {
        dramWrites++;
        cycles += Math.round(dramLatency * 0.3);
      }
    }

    totalMemoryAccessCycles += cycles;

    if (i < 160) {
      stepOutcomes.push({
        id: req.id,
        levelHit,
        l1Hit: l1Res.hit,
        l2Hit: l2Res ? l2Res.hit : null,
        cycles,
        tagBits: l1Res.tag,
        setIndex: l1Res.setIndex,
        offset: l1Res.offset,
        missType: l1Res.missType,
      });
    }
  }

  const l1Metrics = l1.getMetrics();
  const l2Metrics = l2.getMetrics();

  // Standard multi-level AMAT formula:
  // AMAT = HitTime_L1 + MissRate_L1 * (HitTime_L2 + MissRate_L2 * MissPenalty_DRAM)
  const theoreticalAMAT =
    l1Metrics.hitLatency +
    l1Metrics.missRate * (l2Metrics.hitLatency + l2Metrics.missRate * dramLatency);

  const observedAMAT =
    physicalAccesses.length > 0 ? totalMemoryAccessCycles / physicalAccesses.length : 0;

  return {
    l1: l1Metrics,
    l2: l2Metrics,
    dramLatency,
    dramReads,
    dramWrites,
    totalMemoryAccessCycles,
    theoreticalAMAT: Number(theoreticalAMAT.toFixed(3)),
    observedAMAT: Number(observedAMAT.toFixed(3)),
    globalHitRatePct: Number(
      (((l1Metrics.hits + l2Metrics.hits) / Math.max(1, physicalAccesses.length)) * 100).toFixed(2)
    ),
    stepOutcomes,
  };
}
