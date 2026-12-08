# Testing Report — ISRO Orbit Watch

## 1. Automated Tests Executed
| Suite | Command | Scope | Result |
| :--- | :--- | :--- | :--- |
| Orbit Smoke Check | `npm run check:orbit` | All 77 active OMM records, orbit scale, ASTROSAT pass | **PASSED** (77/77) |
| Unit & API Tests | `npm test` (Vitest) | `orbit.test.ts` (6 tests), `api.test.ts` (4 tests) | **PASSED** (10/10) |
| TypeScript & Bundle | `npm run build:web` | `tsc -b && vite build` | **PASSED** |

## 2. Browser End-to-End Verification (`http://127.0.0.1:4173/`)
- **Main 3D Globe (`/`)**: Passed — 0 console/page errors; search dropdown, inspector, `Perigee × apogee`, `10° Footprint`, `Next Passes`, `Pass Alert`, `Orbit Compare`, and `860×800` responsive filter drawer verified.
- **Sky Dome (`Sky`)**: Passed — Polar SVG radar with proximity-spaced labels, station switching, hover pill readout, and hidden scrollbars verified.
- **Deep Space (`Planets & stars`)**: Passed — Solar system + Aditya-L1 scene renders with 0 errors.
- **Dashboard (`/dashboard`), Recap (`/recap`), Catalog (`/sats`)**: Passed — `158` cataloged missions (`77` in orbit), launch vehicle share, clean `Mission info` links, and CSV export verified.
- **Not Tested in Live Serverless Runtime**: Live Vercel edge execution of `/api/health`, `/api/satellites`, `/api/passes` behind Vercel Deployment Protection (handlers verified via Vitest unit/integration tests in `api.test.ts`).
