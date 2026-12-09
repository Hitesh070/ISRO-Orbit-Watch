# Deployment Guide — ISRO Orbit Watch

## 1. Environments
- **Development**: `npm run dev:web` (Vite dev server at `http://127.0.0.1:5173`).
- **Preview / Staging**: `npm run build:web` + `npm --prefix frontend run preview` or Vercel Preview deployments on `beta`.
- **Production**: `npx vercel --prod --yes` -> `https://isro-orbit-watch.vercel.app`.
- **Windows Desktop**: `npm run dist:win` (produces portable executable via `electron-builder`).

## 2. Vercel Configuration
Configured in `vercel.json`:
- `framework`: `null` (prevents Python auto-detection from root `requirements.txt`).
- `buildCommand`: `npm --prefix frontend install && npm run build:web`
- `outputDirectory`: `frontend/dist`
- `rewrites`: SPA fallback for `/dashboard`, `/recap`, `/sats`.
- `api/*.ts`: Automatically deployed as Vercel Serverless Functions.

## 3. Automated Data Refresh (GitHub Actions)
- `.github/workflows/refresh-data.yml` runs every 6 hours (`17 */6 * * *`) to execute `scripts/refresh_isro_catalog.py` and `scripts/sync_isro_missions.py`, committing updated JSON snapshots.
- `.github/workflows/ci.yml` runs `npm run check:orbit`, `npm test`, and `npm run build:web` on pushes/PRs to `main` and `beta`.
