import type { SimConfig, SimulationResult } from '../types/sim';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || 'API Request Failed') as Error & { code?: string };
    err.code = data.code;
    throw err;
  }
  return data as T;
}

export const api = {
  health: () =>
    request<{ ok: boolean; savedRuns: number; pnrCount: number; benchmarkCount: number }>(
      '/api/health'
    ),
  getPresets: () =>
    request<
      Array<{ id: number; title: string; description: string; category: string; config: SimConfig }>
    >('/api/presets'),
  simulate: (config: SimConfig & { saveRun?: boolean }) =>
    request<SimulationResult>('/api/simulate', {
      method: 'POST',
      body: JSON.stringify(config),
    }),
  lookupAddress: (addressInput: string, l1Config: any, vmConfig: any) =>
    request<any>('/api/memory/lookup', {
      method: 'POST',
      body: JSON.stringify({ addressInput, l1Config, vmConfig }),
    }),
  runBenchmarkSuite: (config: SimConfig) =>
    request<any>('/api/benchmark-suite', {
      method: 'POST',
      body: JSON.stringify({ config }),
    }),
  getBenchmarks: () => request<any[]>('/api/benchmarks'),
  calcIEEE754: (fare: any) =>
    request<any>('/api/ieee754/calculate', {
      method: 'POST',
      body: JSON.stringify(fare),
    }),
  traceIEEE754: (a: number, b: number) =>
    request<any>('/api/ieee754/trace', {
      method: 'POST',
      body: JSON.stringify({ a, b }),
    }),
  getPnrs: () => request<any[]>('/api/pnrs'),
  deletePnr: (id: number) => request<{ deleted: boolean }>(`/api/pnrs/${id}`, { method: 'DELETE' }),
  getRuns: () => request<any[]>('/api/runs'),
  deleteRun: (id: number) => request<{ deleted: boolean }>(`/api/runs/${id}`, { method: 'DELETE' }),
};
