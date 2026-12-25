# EV Charge Planner — Agentic AI + Uniform Cost Search

**Assessment Group 12** · *Cheapest-path planner for EV charging stops with charging cost using UCS*

Team: Tharun L (4PM24CS168) · Varun H (4PM24CS175) · Venkatesh Doranalli (4PM24CS177) · Sultanuddin Badsha Peerzade (4PM25CS415)

## Features
- **Dashboard** – trips planned, stations, recent journeys, expenses, cheapest saved route / charger, stats. All from real app data; empty states when there is none.
- **Trip Planner** – any of 90 places (all 31 Karnataka districts + South & West India), 9 EVs, battery %, reserve, charge limit. Cheapest / Fastest / Eco-friendly side by side, timeline, interactive map, "Why this route?", save trip.
- **AI Assistant** – natural language → slots → asks for missing info → calls real tools (plan, compare, stations, feasibility, explain). Multi-turn memory. Engines: Gemini → Claude → rule-based fallback.
- **Charging Stations** – search/filter, near a place, along a journey, compare up to 3 with a charging calculator (kWh, time, cost, CO₂), report a station unavailable (planner then avoids it). All data labelled *sample*.
- **Saved Trips** – open, compare, delete, expense totals, re-plan.
- **EV Models** – specs, and "compare all EVs on one route".
- **About / Team** – team and project title. (The old mock "Groups" dashboard was removed; `/group` redirects to `/about`.)

## UCS model (`lib/ucs.ts`)
State = (place, battery in 0.5 kWh units, justCharged). Moves: DRIVE (energy = km × kWh/km × terrain, never below reserve) and CHARGE (session fee + ₹/kWh × kWh; time with 50% power taper above 80%). Binary-heap priority queue; the first goal pop is optimal.

| Journey | Cost function |
|---|---|
| Cheapest | ₹ charging cost (+ tiny time tie-break) |
| Fastest | minutes = driving + charging |
| Eco | kg CO₂ = kWh ÷ 0.92 × 0.71 kg/kWh × (1 − station renewable share) |

## Testing
`npm test` runs ~1,200 checks: UCS vs an independent label-correcting search on random cases with perturbed prices, fees, power and unavailable stations; UCS vs exhaustive simple-path enumeration; invariants (battery ≥ reserve, costs add up, cheapest ≤ others); every Karnataka district is reachable; validation, error messages, explanation and agent behaviour.

## Run / deploy
```bash
npm install && npm run dev    # http://localhost:3000
npm test
```
Vercel: push to GitHub → Import → Deploy. Optional env var `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY`). Never commit keys.

## Hero (3D)
The landing page renders a real-time 3D scene (three.js): a physically-based concept EV drives in at dusk, parks at a wooden charging post, plugs in, charges with a live % on the station screen, then drives off. The 2D SVG animation sits underneath as a fallback if WebGL or the model fails to load. The 3D model (`public/models/car.glb`, textures resized and converted to WebP) is **"Car Concept" by Eric Chadwick / Khronos Group, licensed CC BY 4.0** - keep the credit line on the page. Optional: put a licensed clip at `public/hero-ev.mp4` (or photo `public/hero-ev.jpg`) to show real media over the scene.

## Limitations (be honest in your viva)
- Stations, prices, power and availability are **sample data**; no live charger API. Road distances are estimates; "India" means a South & West starter network, not all of India.
- Linear energy model (+15% on ghat roads); no traffic or temperature.
- Saved trips and "unavailable" reports live in the browser (localStorage).
- The Gemini/Claude paths need your own key and were not exercised in the build sandbox; the rule-based engine is fully tested.

## Dark glass UI (v3)
- The site opens on `/dashboard` (`/` redirects there); the old landing page lives at `/welcome`.
- Styling: `app/globals.css` + the glass override layer `app/theme.css`. Charts: `components/Charts.tsx` (`Spark`, `LineChart`).
- New page `/compare` (Route Comparison): cheapest vs fastest vs eco for one trip, from `/api/plan`.
- First open seeds 12 **demo trips** (planned by the real UCS engine, back-dated, flagged `demo`). A yellow chip on the dashboard says so; "Clear demo data" removes them. Nothing is hardcoded: all dashboard numbers are computed from saved trips.
- CO₂ saved is an estimate: petrol 0.12 kg/km minus the trip's grid CO₂.

## Accounts (login / register / forgot password)
Pages: `/login`, `/register`, `/forgot-password`. All app pages require a session (`components/AuthGuard.tsx`); the avatar menu has Sign out.
**Honest scope:** there is no database or mail server, so accounts live in the browser's localStorage (`lib/auth.ts`). Passwords are hashed with PBKDF2-SHA256 (150k iterations, random salt) and never stored as text. Forgot-password uses a security question instead of an email link. Accounts do not sync between browsers/devices. For real multi-user auth, replace `lib/auth.ts` with NextAuth/Clerk/Supabase + a database.

**Gemini model names:** Google retires model names. The agent tries `GEMINI_MODEL` (optional env var), then `gemini-flash-latest`, `gemini-flash-lite-latest`, `gemini-2.0-flash`, then asks Google which models your key can use. If all fail, the rule-based assistant answers (same planner tools).

## UI notes
- `/` redirects to the public home page `/welcome` (features, how-to-use, Sign in / Create account). Signed-in visitors see "Open dashboard".
- Place pickers (`components/PlaceSelect.tsx`) are searchable: type "s" to list places starting with S (then word-start, alias and partial matches); arrow keys + Enter work.
