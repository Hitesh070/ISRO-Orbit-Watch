# Security Engineering — ISRO Orbit Watch

## 1. Security Controls Implemented
- **No Hardcoded Secrets**: Zero API keys or credentials are embedded in source code. `.env.example` documents optional runtime variables; `.gitignore` and `.vercelignore` exclude `.env*` and `.vercel`.
- **Input Validation & Bounds**:
  - `/api/satellites` validates `orbit` (`LEO|MEO|GEO|HEO`), `limit` (`1..200`), `offset` (`>=0`), and truncates `q` to 80 chars.
  - `/api/passes` validates `noradId` (positive integer), `lat` (`-90..90`), `lon` (`-180..180`), `altM` (`0..10000`), `maskDeg` (`0..85`), and `hours` (`1..168`).
- **HTTP Security Headers**: Configured in `vercel.json` and `api/health.ts` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).
- **Electron Sandbox**: `desktop/main.cjs` enforces `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, path-traversal guards on `app://`, and Content-Security-Policy on `index.html`.
- **XSS Prevention**: React JSX auto-escaping throughout; zero `dangerouslySetInnerHTML` usage.

## 2. Dependency & Vulnerability Status
- **Frontend (`npm --prefix frontend audit`)**: `0` vulnerabilities.
- **Root Production (`npm audit --omit=dev`)**: `0` vulnerabilities.
- **Root DevDependencies (`npm audit`)**: `11` dev-only packaging advisories (`10` moderate `glob`, `1` high `tar` via `electron-builder`), which do not ship in the web app or Vercel serverless runtime.

## 3. Known Limitations & Remaining Risks
- **Public Catalog Read-Only**: Because there is no authentication layer, `/api/passes` and `/api/satellites` are public endpoints relying on Vercel's edge caching (`Cache-Control: s-maxage=...`) and platform DDoS protection rather than per-IP rate-limiting middleware.
- **Third-Party Geolocation Fallback**: When browser geolocation is unavailable, `detectCurrentLocation()` queries public IP geolocation providers (`get.geojs.io`, `ipapi.co`, `ipwho.is`) directly from the client.
