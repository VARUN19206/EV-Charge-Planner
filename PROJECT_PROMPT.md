# Handoff prompt — paste into any AI coding tool (Claude Code, Cursor, ChatGPT, Gemini…) to continue the project

You are continuing an existing project. Read the files first, then help with the task at the bottom. Do not rebuild from scratch; preserve the design and working features.

## Project
**EV Charge Planner — Agentic AI + Uniform Cost Search**. College assessment, Group 12. Topic: "Cheapest-path planner for EV charging stops with charging cost using UCS", built as an agentic AI app.
Team: Tharun L (4PM24CS168), Varun H (4PM24CS175), Venkatesh Doranalli (4PM24CS177), Sultanuddin Badsha Peerzade (4PM25CS415).

## Stack
Next.js 14 App Router, React 18, TypeScript, plain CSS (`app/globals.css`). No database, no map tiles. Deploys to Vercel with default settings. Optional env vars: `GEMINI_API_KEY` (+ `GEMINI_MODEL`, default gemini-2.5-flash) or `ANTHROPIC_API_KEY` to let an LLM drive the agent via tool calling; otherwise (or on failure) the rule-based engine runs. Never commit keys.

## Architecture
- `lib/data.ts` — 90 places (all 31 Karnataka district HQs + towns/highway hubs + South & West India cities), 129 road links, 152 SAMPLE stations (price, kW, fee, renewable %, connectors, status), 9 EVs, `resolvePlace()` (aliases, district names), `suggestPlaces()` ("did you mean").
- `lib/ucs.ts` — UCS over (place, battery level in 0.5 kWh units, justCharged) with a binary heap. DRIVE (energy = km·kWh/km·terrain, never below reserve) and CHARGE (fee + ₹/kWh·kWh, 50% power taper above 80%). Modes: cheapest (₹), fastest (minutes), eco (kg CO₂ = kWh/0.92 × 0.71 × (1−renewable)). `planRoute`, `compareModes`, `chargeEstimate`, plain-language diagnosis of infeasible trips.
- `lib/explain.ts` — "why this route": re-runs the planner (e.g. with a stop's station blocked) to compute real alternatives.
- `lib/agent.ts` — tools (resolve_place, list_vehicles, get_vehicle_info, find_stations_near, stations_along_route, compare_stations, check_reachability, plan_route, compare_modes, explain_route); slots + multi-turn memory; engines Gemini → Claude → rule-based.
- `lib/validate.ts`, `lib/storage.ts` (localStorage: saved trips, blocked stations, stats), `lib/client.ts`, `lib/format.ts`.
- API: `/api/plan`, `/api/explain`, `/api/compare-vehicles`, `/api/agent`.
- UI: `app/page.tsx` landing (+ `components/HeroArt.tsx` (SVG fallback) + `components/Hero3D.tsx` (three.js scene, model `public/models/car.glb` = "Car Concept", CC BY 4.0, Eric Chadwick / Khronos Group), optional media `public/hero-ev.mp4`/`.jpg`); `app/(app)/dashboard|planner|agent|stations|trips|vehicles|about`; `components/RouteMap.tsx` (interactive SVG: pan, zoom, hover, click), `PlanView`, `ModeCards`, `PlaceSelect`, `Sidebar`.
- `scripts/test-ucs.ts` — `npm test` (~1,200 checks; independent reference search + exhaustive path enumeration + invariants + agent tests).

## Status
All 12 areas of the enhancement spec are implemented and tested. `/group` redirects to `/about` (the mock groups dashboard was removed on request).

## Known limitations
Station data is sample data (no live API); India = South & West starter network; linear energy model; browser-only persistence; Gemini/Claude engines need a key and have not been exercised live by the original author.

## Ideas / next tasks
Live station data (OpenChargeMap), real distances (OSRM), real map tiles (Leaflet), user accounts (Postgres), toll costs, A* heuristic, more states.

## My task now
(Write here what you want to change next.)

## Update: dark glass UI
Root `/` redirects to `/dashboard`. Theme is `app/theme.css` (override layer). New `/compare` page, `components/Charts.tsx`, `components/Topbar.tsx`, flagged demo-trip seeding in `lib/storage.ts` (`seedDemoTripsOnce`, `clearDemoTrips`). CO₂ saved assumes petrol = 0.12 kg/km. Station data remains SAMPLE.

## Update: auth
`/login`, `/register`, `/forgot-password` (route group `app/(auth)`), `lib/auth.ts` (browser-local accounts, PBKDF2 hashes, security-question reset, no email), `components/AuthGuard.tsx` wraps `app/(app)/layout.tsx`. Upgrade path: swap `lib/auth.ts` for a real auth provider + DB.
