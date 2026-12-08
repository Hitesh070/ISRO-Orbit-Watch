# System Architecture — ISRO Orbit Watch

## 1. High-Level Architecture

```mermaid
flowchart LR
  subgraph Sources["External Public Data"]
    CT["CelesTrak GP/OMM"]
    ISRO["ISRO SpacecraftMissions.html"]
    LL2["Launch Library 2"]
  end

  subgraph CI["GitHub Actions (Cron + CI)"]
    PY["refresh_isro_catalog.py + sync_isro_missions.py"]
    VT["Vitest + orbit_smoke.mjs + Vite Build"]
  end

  subgraph Edge["Vercel Edge & Serverless"]
    STATIC["Static SPA (frontend/dist)"]
    API["Serverless Functions (/api/health, /api/satellites, /api/passes)"]
  end

  subgraph Client["Browser / Electron"]
    UI["React 18 + Three.js"]
    WORKER["SGP4 Web Worker"]
  end

  CT --> PY
  ISRO --> PY
  LL2 --> PY
  PY --> STATIC
  STATIC --> UI
  API --> UI
  UI <--> WORKER
```

## 2. Frontend Architecture
- **State & Routing**: `App.tsx` manages route state (`/`, `/dashboard`, `/recap`, `/sats`), sub-views (`earth`, `deepspace`, `sky`), filters, time-lapse simulation, comparison pins, and pass alerts.
- **3D Rendering**: `Globe.tsx` (Three.js `InstancedMesh` for satellites, surface footprint/station rings, telemetry beams) and `DeepSpaceScene.tsx`.
- **Orbital Engine**: `orbit.ts` + `workers/sgp4Worker.ts` using `satellite.js` for SGP4 propagation, apsis calculation, pass prediction, and conjunction screening.

## 3. Serverless API Architecture (`api/`)
- Stateless Vercel Node.js functions reading the bundled `frontend/public/data/isro-objects.json` snapshot.
- Strict query parameter validation, `Cache-Control` headers, and structured JSON error responses (`400`, `404`, `405`, `500`).

## 4. Data & Security
- Zero user PII or persistent database required.
- All external URLs sanitized; no raw HTML injection; Electron enforces `contextIsolation: true`, `sandbox: true`, and CSP.
