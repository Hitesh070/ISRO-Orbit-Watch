# ISRO Orbit Watch — Project Plan

## 1. Objective
Deliver a production-grade, serverless web and desktop platform for tracking Indian & ISRO spacecraft in real time, featuring 3D SGP4 orbital visualization, local Polar Sky Dome radar, pass prediction, close-approach conjunction analysis, historical mission catalog (1975–present), and a documented, tested, CI-verified architecture.

## 2. Milestones & Deliverables
- **M1 — Requirements & Architecture**: `docs/SRS.md`, `docs/ARCHITECTURE.md`, `PROJECT_PLAN.md`, `TASKS.md`.
- **M2 — Serverless API & Security**: Vercel Node.js serverless endpoints (`/api/health`, `/api/satellites`, `/api/passes`) with strict query validation, CORS/security headers, and `Cache-Control` policies; `.env.example` and `docs/SECURITY.md`.
- **M3 — Conjunction & Thumbnail Reliability**:
  - Client-side **Close-Approach / Conjunction Analyzer** in `orbit.ts` + `LeftHud.tsx` / `DashboardPage.tsx` (detecting minimum 3D orbital distance between active Indian spacecraft).
  - Fix `ERR_BLOCKED_BY_ORB` on external `isro.gov.in` spacecraft thumbnails via a clean SVG/badge fallback or `/api/image` safe proxy / local fallback so 0 broken/blocked image requests occur.
- **M4 — Automated Testing & CI/CD**:
  - `vitest` unit & integration test suite (`orbit.ts`, `isroData.ts`, API handlers).
  - `.github/workflows/ci.yml` (orbit smoke check, Vitest, TypeScript + Vite production build).
  - Enhanced `.github/workflows/refresh-data.yml` (includes `sync_isro_missions.py`).
- **M5 — Full Documentation & Acceptance**:
  - `docs/API_DOCUMENTATION.md`, `docs/TESTING_REPORT.md`, `docs/DEPLOYMENT.md`, `docs/SECURITY.md`, updated `README.md`, and `CHANGELOG.md`.
  - Live browser verification, GitHub push (`beta`), and Vercel production deployment.

## 3. Tech Stack Rationale
- **Frontend**: React 18 + TypeScript + Vite 6 + Three.js + `satellite.js` (SGP4 propagation in a dedicated Web Worker for 60fps rendering).
- **Serverless API**: Vercel Node.js Functions (`api/*.ts`) — zero server maintenance, scales automatically, shares `orbit.ts` / `satellite.js` math.
- **Data Pipeline**: Python (`scripts/refresh_isro_catalog.py`, `scripts/sync_isro_missions.py`) + GitHub Actions cron committing static JSON snapshots to `frontend/public/data/`.
- **Testing**: Vitest + Node `orbit_smoke.mjs` + live browser E2E verification.
