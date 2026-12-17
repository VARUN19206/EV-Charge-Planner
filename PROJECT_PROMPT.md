# Handoff prompt — paste this into any AI coding tool (Claude Code, Cursor, ChatGPT, Gemini…) to continue the project

You are continuing an existing project. Read the files first, then help me with the task at the bottom.

## Project
**EV Charge Planner** — college assessment, Group 12.
Topic given by teacher: **"Cheapest-path planner for EV charging stops with charging cost using UCS"**, to be built as an **agentic AI** application.
Team: Tharun L (4PM24CS168), Varun H (4PM24CS175), Venkatesh Doranalli (4PM24CS177), Sultanuddin Badsha Peerzade (4PM25CS415).

## Stack and deployment
Next.js 14 App Router, React 18, TypeScript, plain CSS (`app/globals.css`). No database, no map tiles, no required env vars. Deploys to Vercel with default settings. Optional env var `GEMINI_API_KEY` (and `GEMINI_MODEL`, default gemini-2.5-flash) switches the agent from the rule-based engine to a Gemini function-calling loop; `ANTHROPIC_API_KEY` does the same with Claude. Failures fall back to rule-based. Never commit keys.

## Architecture
- `lib/data.ts` — 17-city road graph (Bengaluru–Mysuru region), 20 charging stations (₹/kWh, kW, session fee, renewable %), 5 EV models, `resolvePlace()` with aliases (Bangalore, Mysore…).
- `lib/ucs.ts` — the core algorithm. **UCS over states (place, battery level in 0.5 kWh units, justCharged flag)** with a binary min-heap. Moves: DRIVE (energy use, never below safety reserve, adds time) and CHARGE (to any higher level at a station: fee + ₹/kWh×kWh, time with 80% taper). Mode weights: `cheapest` (money, tiny time tie-break), `fastest` (time), `eco` (money + CO₂ penalty). Returns path, legs, stops, totals, search stats and the first 15 expansions (`trace`). `compareModes()` runs all three.
- `lib/agent.ts` — agent loop: perceive → think → act (tools) → observe → reflect → answer. Tools: `resolve_place`, `list_vehicles`, `find_stations`, `plan_route`, `compare_modes` (all call the UCS code, nothing is invented). Engines: `runGemini()` (Google AI Studio generateContent function-calling loop), `runClaude()` (Anthropic tool-use loop) and `runRuleBased()` (regex parsing of places/vehicle/battery/priority; works offline). Chain: Gemini → Claude → rule-based.
- `app/api/plan/route.ts` (POST → three plans) and `app/api/agent/route.ts` (POST `{query}` → AgentRun).
- UI (matches the mockup: light hero landing page + navy-sidebar dashboard): `app/page.tsx` landing; `app/(app)/dashboard|planner|agent|stations|group/page.tsx`; `components/RouteMap.tsx` (SVG map), `components/Sidebar.tsx`, `components/Icons.tsx`.
- `lib/trips.ts` — saved trips in localStorage (dashboard totals start from demo seed values).
- `scripts/test-ucs.ts` — `npm test` verifies UCS against an independent brute force (all simple paths + charging DP). All cases pass.

## Status
Working: landing page, dashboard, planner with 3 route options + map + stop table + "How UCS searched" trace, AI agent page with reasoning timeline, stations page with map, group page. Build passes (`npm run build`), tests pass.
Known limits: sample (not real) distances/prices; schematic SVG map; linear energy model; Login/Register are placeholders.

## Rules for changes
Keep UCS correct (non-negative costs; run `npm test` after touching `lib/ucs.ts` or `lib/data.ts`). Keep it deployable on Vercel without extra services. Keep the UI style (navy sidebar, blue primary, rounded white cards).

## My task now
<describe what you want next, e.g. "add real maps with Leaflet", "add A* and compare node expansions with UCS", "add login with Neon Postgres", "write my viva report and PPT">
