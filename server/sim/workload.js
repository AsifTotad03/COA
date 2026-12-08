// Indian Rail Ticketing Server Synthetic Workload Generator
// Models Normal vs Peak Tatkal booking windows with hot trains, seat-map arrays, and repeated PNR enquiries.

export const HOT_TRAINS = [
  { number: '12951', name: 'Mumbai Rajdhani Express', baseAddr: 0x00100000, weight: 0.32 },
  { number: '12002', name: 'Bhopal Shatabdi Express', baseAddr: 0x00104000, weight: 0.24 },
  { number: '22436', name: 'Vande Bharat Express', baseAddr: 0x00108000, weight: 0.20 },
  { number: '12301', name: 'Howrah Rajdhani Express', baseAddr: 0x0010c000, weight: 0.14 },
  { number: '12627', name: 'Karnataka Express', baseAddr: 0x00110000, weight: 0.10 },
];

const COLD_TRAINS_BASE = 0x00200000;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateWorkload(params) {
  const {
    workloadMode = 'peak_tatkal',
    numAccesses = 2000,
    arrivalRate = 10000,
    locality = 0.75,
    writeRatio = 0.28,
    hotTrainRatio = 0.78,
    cores = 4,
    seed = 2026,
  } = params;

  if (numAccesses < 50 || numAccesses > 50000) {
    const err = new Error('numAccesses must be between 50 and 50,000');
    err.code = 'INVALID_WORKLOAD_SIZE';
    throw err;
  }
  if (locality < 0 || locality > 1 || writeRatio < 0 || writeRatio > 1) {
    const err = new Error('locality and writeRatio must be within [0, 1]');
    err.code = 'INVALID_WORKLOAD_RATIO';
    throw err;
  }

  const rng = mulberry32(Number(seed) || 2026);
  const effectiveHotRatio =
    workloadMode === 'peak_tatkal'
      ? Math.min(0.96, Math.max(hotTrainRatio, 0.7))
      : Math.min(0.7, hotTrainRatio);

  const effectiveWriteRatio =
    workloadMode === 'peak_tatkal' ? Math.max(writeRatio, 0.22) : writeRatio;

  // Maintain a rolling pool of recent PNRs to create realistic temporal locality
  const recentPnrs = [];
  for (let i = 0; i < 24; i++) {
    recentPnrs.push(0x00400000 + i * 64);
  }

  const events = [];
  const counts = {
    SEAT_MAP_READ: 0,
    PNR_ENQUIRY: 0,
    BOOKING_WRITE: 0,
    FARE_COMPUTE: 0,
    STORAGE_SYNC: 0,
  };

  for (let i = 0; i < numAccesses; i++) {
    const coreId = i % cores;
    const isWrite = rng() < effectiveWriteRatio;
    const isHot = rng() < effectiveHotRatio;
    const useLocality = rng() < locality;

    let opType = 'SEAT_MAP_READ';
    let address = 0;
    let train = HOT_TRAINS[0];

    // Pick train
    if (isHot) {
      const r = rng();
      let acc = 0;
      for (const t of HOT_TRAINS) {
        acc += t.weight;
        if (r <= acc) {
          train = t;
          break;
        }
      }
    } else {
      const coldIdx = Math.floor(rng() * 48);
      train = {
        number: String(11000 + coldIdx * 7),
        name: `Regional Express #${coldIdx + 1}`,
        baseAddr: COLD_TRAINS_BASE + coldIdx * 0x4000,
      };
    }

    if (isWrite) {
      if (rng() < 0.16) {
        opType = 'STORAGE_SYNC';
        address = 0x00600000 + (Math.floor(rng() * 16) * 256);
      } else {
        opType = 'BOOKING_WRITE';
        // Seat-map berth table write (aligned to 8-byte words across 64-byte cache lines)
        const coachOffset = useLocality
          ? Math.floor(rng() * 6) * 64
          : Math.floor(rng() * 64) * 64;
        const berthOffset = Math.floor(rng() * 8) * 8;
        address = train.baseAddr + coachOffset + berthOffset;
      }
    } else {
      const readSelector = rng();
      if (readSelector < 0.34) {
        opType = 'PNR_ENQUIRY';
        if (useLocality) {
          const pnrIdx = Math.floor(rng() * Math.min(8, recentPnrs.length));
          address = recentPnrs[pnrIdx];
        } else {
          address = 0x00400000 + Math.floor(rng() * 512) * 64;
        }
      } else if (readSelector < 0.52) {
        opType = 'FARE_COMPUTE';
        // Fare tariff & GST lookup table
        address = 0x00500000 + (useLocality ? Math.floor(rng() * 4) * 64 : Math.floor(rng() * 32) * 64);
      } else {
        opType = 'SEAT_MAP_READ';
        const coachOffset = useLocality
          ? Math.floor(rng() * 8) * 64
          : Math.floor(rng() * 96) * 64;
        const berthOffset = Math.floor(rng() * 8) * 8;
        address = train.baseAddr + coachOffset + berthOffset;
      }
    }

    events.push({
      id: i,
      coreId,
      opType,
      isWrite,
      address: address >>> 0,
      addressHex: '0x' + (address >>> 0).toString(16).padStart(8, '0'),
      trainNumber: train.number,
      trainName: train.name,
    });

    counts[opType]++;
  }

  return {
    events,
    summary: {
      workloadMode,
      numAccesses,
      arrivalRate,
      effectiveHotRatio: Number(effectiveHotRatio.toFixed(3)),
      effectiveWriteRatio: Number(effectiveWriteRatio.toFixed(3)),
      counts,
    },
  };
}
