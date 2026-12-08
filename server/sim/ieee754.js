// IEEE 754 Single-Precision (32-bit) Floating-Point Engine for Indian Rail Fare, GST, Tatkal & Refunds
// Includes exact binary bit decomposition, FP32 Adder step-by-step pipeline, rounding-error comparison vs FP64/Exact,
// and Overflow / Underflow / NaN exception handling.

const CLASS_TARIFF = {
  SL: { label: 'Sleeper (SL)', ratePerKm: 0.62, gstRate: 0.0, tatkalPct: 0.3, tatkalMin: 100, tatkalMax: 200, convFee: 17.7, cancelFee: 120 },
  '3A': { label: 'AC 3 Tier (3A)', ratePerKm: 1.58, gstRate: 0.05, tatkalPct: 0.3, tatkalMin: 300, tatkalMax: 400, convFee: 35.4, cancelFee: 180 },
  '2A': { label: 'AC 2 Tier (2A)', ratePerKm: 2.25, gstRate: 0.05, tatkalPct: 0.3, tatkalMin: 400, tatkalMax: 500, convFee: 35.4, cancelFee: 200 },
  '1A': { label: 'AC First Class (1A)', ratePerKm: 3.72, gstRate: 0.05, tatkalPct: 0.3, tatkalMin: 400, tatkalMax: 500, convFee: 35.4, cancelFee: 240 },
  CC: { label: 'Vande Bharat Chair Car (CC)', ratePerKm: 1.85, gstRate: 0.05, tatkalPct: 0.3, tatkalMin: 250, tatkalMax: 350, convFee: 35.4, cancelFee: 180 },
};

export function encodeFloat32(value) {
  const buf = new ArrayBuffer(4);
  const view = new DataView(buf);
  view.setFloat32(0, value, false); // big-endian
  const uint = view.getUint32(0, false);
  const f32Value = view.getFloat32(0, false);

  const sign = (uint >>> 31) & 1;
  const exponentRaw = (uint >>> 23) & 0xff;
  const mantissaRaw = uint & 0x7fffff;

  const signBit = sign.toString(2);
  const exponentBits = exponentRaw.toString(2).padStart(8, '0');
  const mantissaBits = mantissaRaw.toString(2).padStart(23, '0');
  const binary32 = `${signBit}${exponentBits}${mantissaBits}`;
  const hex = '0x' + uint.toString(16).toUpperCase().padStart(8, '0');

  let classification = 'Normalized';
  let unbiasedExponent = exponentRaw - 127;
  let implicitBit = 1;

  if (exponentRaw === 0 && mantissaRaw === 0) {
    classification = sign === 1 ? 'Negative Zero (-0)' : 'Zero (+0)';
    unbiasedExponent = 0;
    implicitBit = 0;
  } else if (exponentRaw === 0) {
    classification = 'Subnormal (Underflow Region)';
    unbiasedExponent = -126;
    implicitBit = 0;
  } else if (exponentRaw === 0xff && mantissaRaw === 0) {
    classification = sign === 1 ? 'Negative Infinity (-Inf)' : 'Positive Infinity (+Inf)';
    unbiasedExponent = 128;
  } else if (exponentRaw === 0xff) {
    classification = 'NaN (Not a Number)';
    unbiasedExponent = 128;
  }

  return {
    inputValue: value,
    f32Value,
    sign,
    exponentRaw,
    unbiasedExponent,
    mantissaRaw,
    implicitBit,
    signBit,
    exponentBits,
    mantissaBits,
    binary32,
    hex,
    classification,
  };
}

export function f32(n) {
  return Math.fround(n);
}

export function traceFloat32Addition(aInput, bInput) {
  const a = Number(aInput);
  const b = Number(bInput);
  const exceptions = [];

  if (Number.isNaN(a) || Number.isNaN(b)) {
    exceptions.push({ code: 'FP_NAN', message: 'NaN operand detected in IEEE 754 ALU' });
  }

  const encA = encodeFloat32(a);
  const encB = encodeFloat32(b);
  const sum32 = f32(f32(a) + f32(b));
  const sum64 = a + b;
  const encRes = encodeFloat32(sum32);

  if (!Number.isFinite(sum32) && Number.isFinite(a) && Number.isFinite(b)) {
    exceptions.push({ code: 'FP_OVERFLOW', message: 'IEEE 754 Single-Precision Overflow to Infinity' });
  }
  if (sum32 === 0 && sum64 !== 0) {
    exceptions.push({ code: 'FP_UNDERFLOW', message: 'IEEE 754 Single-Precision Underflow flushed to Zero' });
  }

  const expDiff = Math.abs(encA.unbiasedExponent - encB.unbiasedExponent);
  const larger = Math.abs(a) >= Math.abs(b) ? encA : encB;
  const smaller = Math.abs(a) >= Math.abs(b) ? encB : encA;

  const steps = [
    {
      step: 1,
      stage: 'Unpack IEEE 754 Operands',
      detail: `A: S=${encA.sign}, E=${encA.exponentRaw} (2^${encA.unbiasedExponent}), M=1.${encA.mantissaBits.slice(0, 8)}... | B: S=${encB.sign}, E=${encB.exponentRaw} (2^${encB.unbiasedExponent})`,
    },
    {
      step: 2,
      stage: 'Exponent Comparison & Alignment',
      detail: `Shift smaller significand (${smaller.f32Value}) right by ΔE = ${expDiff} bits to align with exponent 2^${larger.unbiasedExponent}.`,
    },
    {
      step: 3,
      stage: 'Significand ALU Add/Subtract',
      detail: `Perform 24-bit integer addition/subtraction on aligned significands with Guard, Round, Sticky bits.`,
    },
    {
      step: 4,
      stage: 'Normalize & Adjust Exponent',
      detail: `Normalize leading 1 bit -> resulting unbiased exponent = ${encRes.unbiasedExponent} (biased ${encRes.exponentRaw}).`,
    },
    {
      step: 5,
      stage: 'Round-to-Nearest-Even & Pack',
      detail: `FP32 Result = ${sum32} (${encRes.hex}) | FP64 Exact = ${sum64} | Rounding Δ = ${Math.abs(sum64 - sum32).toExponential(3)}`,
    },
  ];

  return {
    operandA: encA,
    operandB: encB,
    result32: encRes,
    exact64: sum64,
    roundingError: Math.abs(sum64 - sum32),
    steps,
    exceptions,
  };
}

export function calculateRailFareIEEE754(fareConfig = {}) {
  const {
    trainClass = '3A',
    distanceKm = 1384,
    isTatkal = true,
    passengerCount = 4,
    isRefund = false,
    batchScale = 10000,
  } = fareConfig;

  const exceptions = [];
  if (!CLASS_TARIFF[trainClass]) {
    const err = new Error(`Invalid trainClass "${trainClass}". Supported: ${Object.keys(CLASS_TARIFF).join(', ')}`);
    err.code = 'INVALID_TRAIN_CLASS';
    throw err;
  }
  if (!Number.isFinite(distanceKm) || distanceKm <= 0 || distanceKm > 10000) {
    const err = new Error(`Invalid distanceKm (${distanceKm}). Must be in (0, 10000]`);
    err.code = 'INVALID_FARE_DISTANCE';
    throw err;
  }
  if (!Number.isInteger(passengerCount) || passengerCount < 1 || passengerCount > 6) {
    const err = new Error(`Invalid passengerCount (${passengerCount}). IRCTC max is 1..6 per PNR`);
    err.code = 'INVALID_PASSENGER_COUNT';
    throw err;
  }

  const t = CLASS_TARIFF[trainClass];

  // 1) IEEE 754 Single Precision (FP32) chained calculation
  const basePerPax32 = f32(f32(distanceKm) * f32(t.ratePerKm));
  const baseTotal32 = f32(basePerPax32 * f32(passengerCount));

  let tatkalPerPax32 = 0;
  if (isTatkal) {
    const rawTatkal32 = f32(basePerPax32 * f32(t.tatkalPct));
    tatkalPerPax32 = Math.min(t.tatkalMax, Math.max(t.tatkalMin, rawTatkal32));
    tatkalPerPax32 = f32(tatkalPerPax32);
  }
  const tatkalTotal32 = f32(tatkalPerPax32 * f32(passengerCount));

  const subtotal32 = f32(baseTotal32 + tatkalTotal32);
  const gst32 = f32(subtotal32 * f32(t.gstRate));
  const convFee32 = f32(t.convFee);
  const grandTotal32 = f32(f32(subtotal32 + gst32) + convFee32);

  let refund32 = 0;
  if (isRefund) {
    const cancelDeduction32 = f32(f32(t.cancelFee) * f32(passengerCount));
    refund32 = Math.max(0, f32(f32(baseTotal32 + gst32) - cancelDeduction32));
  }

  // 2) FP64 / Exact Reference calculation
  const basePerPax64 = distanceKm * t.ratePerKm;
  const baseTotal64 = basePerPax64 * passengerCount;
  const tatkalPerPax64 = isTatkal
    ? Math.min(t.tatkalMax, Math.max(t.tatkalMin, basePerPax64 * t.tatkalPct))
    : 0;
  const tatkalTotal64 = tatkalPerPax64 * passengerCount;
  const subtotal64 = baseTotal64 + tatkalTotal64;
  const gst64 = subtotal64 * t.gstRate;
  const grandTotal64 = subtotal64 + gst64 + t.convFee;
  const refund64 = isRefund
    ? Math.max(0, baseTotal64 + gst64 - t.cancelFee * passengerCount)
    : 0;

  // Rounding Error Accumulation across N tickets (e.g., 10,000 peak Tatkal bookings)
  let acc32 = f32(0);
  let acc64 = 0;
  for (let i = 0; i < batchScale; i++) {
    acc32 = f32(acc32 + grandTotal32);
    acc64 += grandTotal64;
  }

  const singleTicketError = Math.abs(grandTotal64 - grandTotal32);
  const cumulativeRoundingDrift = Math.abs(acc64 - acc32);

  // Check extreme stress conditions for overflow/underflow demonstration
  if (!Number.isFinite(acc32)) {
    exceptions.push({ code: 'FP_OVERFLOW', message: 'Batch accumulator overflowed IEEE 754 Float32' });
  }

  return {
    trainClass,
    classLabel: t.label,
    distanceKm,
    passengerCount,
    isTatkal,
    isRefund,
    fp32: {
      baseTotal: baseTotal32,
      tatkalTotal: tatkalTotal32,
      gst: gst32,
      convenienceFee: convFee32,
      grandTotal: grandTotal32,
      refundAmount: refund32,
      encodedGrandTotal: encodeFloat32(grandTotal32),
      encodedGst: encodeFloat32(gst32),
      encodedTatkal: encodeFloat32(tatkalTotal32),
      encodedRefund: encodeFloat32(refund32),
    },
    fp64: {
      baseTotal: Number(baseTotal64.toFixed(6)),
      tatkalTotal: Number(tatkalTotal64.toFixed(6)),
      gst: Number(gst64.toFixed(6)),
      convenienceFee: t.convFee,
      grandTotal: Number(grandTotal64.toFixed(6)),
      refundAmount: Number(refund64.toFixed(6)),
    },
    roundingComparison: {
      singleTicketError: Number(singleTicketError.toExponential(4)),
      batchScale,
      batchTotalFP32: acc32,
      batchTotalFP64: Number(acc64.toFixed(4)),
      cumulativeDriftRupees: Number(cumulativeRoundingDrift.toFixed(4)),
      driftPct: Number(((cumulativeRoundingDrift / Math.max(1, acc64)) * 100).toFixed(6)),
    },
    adderTrace: traceFloat32Addition(subtotal32, gst32),
    exceptions,
  };
}
