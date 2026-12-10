# Testing Report — ISRO Orbit Watch

## 1. Automated Tests Executed
| Suite | Command | Scope | Result |
| :--- | :--- | :--- | :--- |
| Orbit Smoke Check | `npm run check:orbit` | Legacy `catalog.json` (77 records), orbit scale, ASTROSAT pass | **PASSED** (77/77) |
| Unit & API Tests | `npm test` (Vitest) | `orbit.test.ts` (6 tests, 206 active OMM records), `api.test.ts` (4 tests) | **PASSED** (10/10) |
| TypeScript & Bundle | `npm run build:web` | `tsc -b && vite build` | **PASSED** |
| API Typecheck | `tsc --noEmit` on `api/*.ts` | Strict typecheck for Vercel serverless handlers | **PASSED** |
| Python Syntax & Env | `py_compile`, `pip check` | `refresh_isro_catalog.py`, `refresh_india_catalog.py`, `sync_isro_missions.py` | **PASSED** |

## 2. Live Vercel API Verification (`dpl_2Dqo4RtyqkrXTMmWwLVhwyqLkC2F`)
Verified via `vercel curl` against `https://isro-orbit-watch-mjowzm3iz-hitesh-3254.vercel.app`:
- `GET /api/health`: **200 OK** (`catalogCount: 822`, `inOrbitCount: 206`).
- `GET /api/satellites?q=ASTROSAT&limit=1`: **200 OK** (`massKg: 1513`, `perigeeKm: 632`, `apogeeKm: 650`).
- `GET /api/passes?noradId=40930&hours=24`: **200 OK** (`5` upcoming passes returned).

## 3. Browser End-to-End Verification (`http://127.0.0.1:4173/`)
- **9 / 9 checks passed** with `0` console/page errors and `0` ORB/broken image requests:
  - Main 3D Globe (`/`), `Close Approaches`, `Orbit Compare`, `.mission-crest`, `60x` accelerated playback, `Planets & stars`, `Sky` Polar Dome, `/dashboard`, `/recap`, and `/sats`.

## 4. Security & Vulnerability Audit
- `npm --prefix frontend audit`: **0 vulnerabilities**.
- `npm audit --omit=dev` (root): **0 vulnerabilities**.
- `npm audit` (root devDependencies): **11 dev-only advisories** (`10` moderate in `glob` via `electron-builder`, `1` high in `tar`), none shipped in web or serverless runtime.
