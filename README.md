# EV Charge Planner — Agentic AI + Uniform Cost Search

**Assessment Group 12** · Topic: *Cheapest-path planner for EV charging stops with charging cost using UCS*

Team: Tharun L (4PM24CS168) · Varun H (4PM24CS175) · Venkatesh Doranalli (4PM24CS177) · Sultanuddin Badsha Peerzade (4PM25CS415)

## What it does
Given a start, destination, EV model and current battery %, the app finds the **cheapest sequence of roads and charging stops** using **Uniform Cost Search (UCS)**.
An **AI agent** wraps the planner: it reads a natural-language request, calls tools (`resolve_place`, `find_stations`, `plan_route`, `compare_modes`), compares cheapest / fastest / eco plans, reflects on the trade-off and explains the result.

## How UCS is modelled (`lib/ucs.ts`)
| Item | Definition |
|---|---|
| State | (place, battery level in 0.5 kWh units, justCharged) |
| Drive move | along a road; uses `km × kWh/km` energy; never allowed to drop below the safety reserve; adds travel time |
| Charge move | at a station to any higher level; cost = session fee + ₹/kWh × kWh; time uses station vs. car power with taper above 80% |
| Edge cost (cheapest) | ₹ charging cost (+ tiny time tie-break) |
| Goal | destination reached with battery ≥ reserve |
| Data structure | binary min-heap (priority queue) with lazy deletion |

Because all costs are ≥ 0, the first time the goal is popped the plan is optimal. Fastest / eco modes reuse the same search with different weights.

`npm test` verifies UCS against an **independent brute force** (all simple road paths + DP for charging) — objectives match exactly on every case.

## Stack
Next.js 14 (App Router) + React 18 + TypeScript. No database, no external map tiles — deploys to Vercel with zero config.
- `app/` pages: landing, dashboard, planner, AI agent, stations, group
- `app/api/plan`, `app/api/agent` serverless routes
- `lib/data.ts` road network, stations, vehicles · `lib/ucs.ts` planner · `lib/agent.ts` agent

## Run locally
```bash
npm install
npm run dev        # http://localhost:3000
npm test           # UCS vs brute-force verification
```

## Deploy to Vercel
1. Push this folder to a GitHub repo.
2. vercel.com → *Add New Project* → import the repo → *Deploy* (framework auto-detected).
3. *(Optional)* add env var `GEMINI_API_KEY` (Google AI Studio) so Gemini drives the tools via function calling (or `ANTHROPIC_API_KEY` for Claude); without a key the built-in rule-based agent is used. If the LLM call fails, the app falls back automatically.

## Limitations (be honest in your viva)
- Road distances, prices and stations are **sample data** for the Bengaluru–Mysuru region; replace `lib/data.ts` with real data (OpenChargeMap / OSRM) to go further.
- Energy model is linear (kWh/km); no traffic, elevation or temperature.
- The map is a schematic SVG, not real tiles.
- Login/Register are demo links; saved trips live in the browser's localStorage.

## Ideas to extend
A* with a heuristic, live station prices, real maps (Leaflet/OSM), per-user accounts (Neon/Postgres), toll costs, multi-vehicle group trips.
