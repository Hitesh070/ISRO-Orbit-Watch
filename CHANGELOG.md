# Changelog — ISRO Orbit Watch

## [1.1.1] - 2026-12-10
### Fixed
- Added `api/package.json` (`{"type": "module"}`) and `.js` relative imports so `satellite.js` 7.2.0 ESM exports resolve cleanly in Vercel's Node 26 serverless runtime (`/api/passes`).
- Updated `orbit.test.ts` to validate dynamic in-orbit counts (`>= 77`) after automated GCAT + CelesTrak catalog refreshes (`206` in-orbit / `822` total).
- Resolved critical `cross-spawn` and high `minimatch` dev-dependency advisories via `npm audit fix`.

## [1.1.0] - 2026-12-08
### Added
- Polar Sky Dome radar (`Sky` subview) with station presets, hover readout pill, and proximity-spaced labels.
- Selected spacecraft pass predictor (`Next Passes`), pass alerts, 10° ground footprint ring, and ISTRAC telemetry link beams.
- Multi-satellite `Orbit Compare` (up to 3 spacecraft) with live 3D separation distance and `Close Approaches` conjunction analyzer.
- Serverless API endpoints: `GET /api/health`, `GET /api/satellites`, `GET /api/passes`.
- Official ISRO mission sync (`scripts/sync_isro_missions.py`) bringing catalog to 158 spacecraft (137 ISRO missions + Indian private/student payloads).
- Automated Vitest suite (`orbit.test.ts`, `api.test.ts`), GitHub Actions CI (`.github/workflows/ci.yml`), and full SDLC documentation.

### Fixed
- Smooth `requestAnimationFrame` time-lapse animation at `10x`–`3600x`.
- Search dropdown z-index occlusion, narrow-viewport `TopNav`/`LeftHud` overlap, and mobile filter drawer.
- Hidden native scrollbars across all pages/panels and multi-provider IP geolocation fallback for `GPS`.
- Eliminated ORB-blocked external `isro.gov.in` thumbnail requests.
