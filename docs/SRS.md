# Software Requirements Specification (SRS) — ISRO Orbit Watch

## 1. Purpose & Scope
ISRO Orbit Watch is a public orbital-awareness web and desktop application for tracking Indian Space Research Organisation (ISRO) and Indian private/academic spacecraft. It combines real-time SGP4 propagation in the browser, an interactive 3D Earth & Deep Space scene, a local Polar Sky Dome radar, pass predictions, conjunction screening, and a historical mission catalog (1975–present).

## 2. Target Audience & Roles
- **Public / Students / Space Enthusiasts**: Explore Indian spacecraft in 3D, check overhead passes, and browse mission history (no authentication required).
- **Researchers / Amateur Radio / Trackers**: Query `/api/satellites` and `/api/passes`, export CSV catalogs, and compare orbital separations.
- **Maintainers / CI**: Automated GitHub Actions workflows refreshing CelesTrak/ISRO datasets and validating builds.

## 3. Functional Requirements

### Must-Have
- **FR-1**: Propagate all active Indian OMM records (`77` in-orbit) in a Web Worker using SGP4 (`satellite.js`).
- **FR-2**: Interactive 3D Earth Globe with orbit tracks, 10° ground footprint rings, ISTRAC ground station coverage rings, and active telemetry link beams.
- **FR-3**: Smooth time-lapse playback (`1x`, `10x`, `60x`, `600x`, `3600x`) and `1975–present` launch history filter.
- **FR-4**: Polar Sky Dome radar (`Sky` view) plotting azimuth/elevation for Bengaluru, Sriharikota, Hyderabad, Lucknow, Kulasekharapatnam, or user location (GPS + IP fallback).
- **FR-5**: Next-pass predictor (`AOS`, `LOS`, max elevation, duration) for any selected in-orbit spacecraft.
- **FR-6**: Full Indian spacecraft catalog (`158` missions synced from CelesTrak + `isro.gov.in/SpacecraftMissions.html`) with search, sorting, filtering, and CSV export.
- **FR-7**: Serverless API endpoints (`/api/health`, `/api/satellites`, `/api/passes`) with strict input validation.

### Should-Have
- **FR-8**: Multi-satellite Orbit Comparison (up to 3 spacecraft) with live 3D separation distance.
- **FR-9**: Close-Approach / Conjunction Analyzer screening active Indian satellites for minimum orbital separation.
- **FR-10**: Dashboard analytics (`/dashboard`) and Daily Orbit Recap (`/recap`) with upcoming Indian launch manifest.

### Future Enhancements
- Push/email pass alerts with user accounts.
- Historical TLE archive time-series and decay-epoch re-entry simulator.

## 4. Non-Functional Requirements
- **NFR-1 Performance**: 60fps WebGL rendering; SGP4 propagation offloaded to Web Worker; ~30fps smooth animation during `10x+` time-lapse.
- **NFR-2 Security**: No hardcoded secrets, strict input validation on API routes, security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), and CSP in Electron.
- **NFR-3 Reliability**: Offline bundled JSON fallback if external feeds are unreachable; graceful handling of geolocation denials via multi-provider IP fallback.
- **NFR-4 Maintainability**: TypeScript strict mode, Vitest unit/integration tests, and GitHub Actions CI.
