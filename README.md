# Indian Rail COA Simulator

An interactive, educational simulator for exploring how computer-organization concepts affect a synthetic Indian railway ticketing workload. The project brings together a React dashboard, a 3D server visualization, configurable simulation models, and an Express API with SQLite persistence.

> **Scope:** This is a classroom/Project-Based Learning simulator, not an IRCTC service or a hardware-accurate performance predictor. Workloads, train and fare examples, PNRs, latencies, throughput estimates, and policy models are synthetic and intended to illustrate concepts.

## What it demonstrates

- **A 3D server model:** Explore a modeled CPU, cache, memory, I/O, and storage path; animate a request trace and inspect individual hardware nodes.
- **Configurable cache hierarchy:** Simulate L1/L2 geometry, direct-mapped through fully associative placement, LRU/FIFO/deterministic-random replacement, write-through/write-back behavior, 3C miss counts, dirty write-backs, and observed/formula AMAT.
- **Virtual memory:** Follow virtual-to-physical address translation through a TLB, page table, physical frames, page faults, and LRU/FIFO frame replacement.
- **Synthetic workloads:** Generate repeatable normal-booking or peak-Tatkal traces with configurable access counts, locality, write mix, hot-train mix, arrival rate, and seed.
- **IEEE 754 fare arithmetic:** Compare chained Float32 fare calculations with a Float64 reference, display binary32 sign/exponent/mantissa, accumulate rounding drift across a batch, and trace addition including overflow/underflow cases.
- **I/O and DMA:** Compare programmed I/O, interrupt-driven I/O, DMA burst, and DMA cycle-stealing models, including estimated CPU cycles, transfer time, and bus use.
- **Multi-core effects:** Visualize estimated speedup, CPI, scaling efficiency, queue pressure, contention overhead, and coherence invalidations.
- **Hands-on architecture labs:** Step through illustrative ARM-style assembly programs and a DMA controller state machine.
- **Persistence and comparison:** Save simulation runs, benchmark sweeps, and demo fare/PNR transactions to a local SQLite database.

## Architecture

```text
Browser (React + TypeScript + Vite)
  - 3D scene: React Three Fiber / Three.js
  - Charts: Recharts
  - JSON requests under /api
        | Vite development proxy
        v
Express API (Node.js ES modules)
  - Simulation orchestration
    - synthetic workload generator
    - virtual memory and TLB
    - L1/L2 cache hierarchy
    - IEEE 754 fare model
    - I/O and DMA model
    - multi-core contention model
  - SQLite (node:sqlite): presets, runs, benchmarks, demo transactions
```

The simulation engine normalizes configuration, produces a seeded memory-access trace, passes it through the VM and cache models, computes fare and I/O results, estimates parallel execution, and returns both aggregate metrics and sample events for visualization. The frontend is divided into five tabs: 3D overview/configuration, cache and VM, fare/PNR and IEEE 754, DMA and parallelism, and circuits/assembly.

## Requirements

- Node.js **22.5 or newer** (the server uses the built-in `node:sqlite` module)
- npm

## Run locally

```bash
npm install
npm run dev
```

The development command starts the API on `http://localhost:3001` and Vite on `http://localhost:5173`. Open the Vite URL in a browser. Vite forwards `/api` requests to the local API.

The server creates `data/railwaycoa.db` when it starts and inserts the built-in presets and sample records if those tables are empty. This database is local runtime state and is intentionally excluded from version control.

### Build and production-style run

```bash
npm run build
npm start
```

The build writes the frontend to `dist/`; the Express server serves that directory when it exists. Set `PORT` to change the API/server port (default `3001`).

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API and Vite development server together |
| `npm run server` | Start only the Express API |
| `npm run client` | Start only Vite |
| `npm run build` | Type-check/build the browser application with Vite |
| `npm start` | Start the server; serves `dist/` if a production build exists |
| `npm run test:api` | Run the simulation and SQLite smoke/assertion script |

## API overview

The browser uses these JSON endpoints:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service and SQLite record counts |
| `GET` | `/api/presets` | Built-in simulation configurations |
| `POST` | `/api/simulate` | Run a simulation; saves it by default (`saveRun: false` skips saving) |
| `POST` | `/api/memory/lookup` | Decode a virtual address into cache and VM fields |
| `POST` | `/api/benchmark-suite` | Run and save cache-mapping/replacement-policy comparisons |
| `GET` | `/api/benchmarks` | Retrieve recent benchmark results |
| `POST` | `/api/ieee754/calculate` | Calculate fare and optionally save a demo transaction |
| `POST` | `/api/ieee754/trace` | Return an illustrative Float32 addition trace |
| `GET` / `DELETE` | `/api/pnrs`, `/api/pnrs/:id` | List or remove demo transaction records |
| `GET` / `DELETE` | `/api/runs`, `/api/runs/:id` | List or remove saved simulation runs |

Simulation and fare routes return JSON errors with an error code for invalid input. The memory lookup accepts 32-bit hexadecimal addresses and the modeled server address space is restricted to `0x00000000` to `0x00FFFFFF`.

## Configuration and model notes

- The normal and peak-Tatkal modes adjust the generated workload's effective hot-train and write ratios.
- Workload generation uses a seed, so the same supported configuration produces a repeatable trace.
- Cache geometry, replacement/write policy, TLB/frame capacity, DRAM latency, I/O transfer mode, and core count can be changed in the UI or with the configuration command field.
- Benchmark sweeps compare L1 associativity and replacement policies; their results are saved locally.
- The displayed multi-core, MESI/coherence, I/O timing, and throughput values are simplified analytical estimates. The implementation is not a cycle-accurate CPU, a complete MESI protocol, a real disk model, or a calibrated railway-server benchmark.
- Fare tariffs and transaction records are illustrative demo data. Do not use the computed values for real bookings or financial decisions.

## Project layout

```text
src/
  App.tsx                  Dashboard, tabs, simulation state, 3D playback
  components/              Configuration, charts, interactive labs, 3D scene
  lib/api.ts               Typed frontend API wrapper
  types/sim.ts             Shared simulation types
  index.css                Tailwind layers and visual styling
server/
  index.js                 Express routes and static frontend serving
  db.js                    SQLite schema initialization and sample seeding
  sim/                     Workload, VM, cache, IEEE 754, DMA, parallel models
  test_sim.js              API-engine/database smoke assertions
data/                      Runtime-generated SQLite database (not committed)
```

## Technology

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide, Recharts
- **3D:** Three.js, React Three Fiber, and Drei
- **Backend:** Node.js ES modules, Express, `node:sqlite`

## Course context

The package metadata identifies this project as **Simulation and Evaluation of Cache-Memory Hierarchy and Interfacing for Indian Rail Ticketing Servers**, for COA PBL course **UE25CS2302**.
