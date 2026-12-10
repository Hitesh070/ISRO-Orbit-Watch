# API Documentation — ISRO Orbit Watch

All API endpoints are served as stateless Vercel Serverless Functions (ESM via `api/package.json`) under `/api/*` with `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin`.

---

## `GET /api/health`
Returns service status and catalog counts.

**Response (`200 OK`)**:
```json
{
  "status": "ok",
  "service": "isro-orbit-watch",
  "timestampUtc": "2026-12-10T09:09:56.337Z",
  "catalogCount": 822,
  "inOrbitCount": 206
}
```

---

## `GET /api/satellites`
Query the Indian & ISRO spacecraft catalog.

**Query Parameters**:
- `q` *(optional, string, max 80 chars)*: Filter by name, NORAD ID, or COSPAR ID.
- `orbit` *(optional)*: One of `LEO`, `MEO`, `GEO`, `HEO`.
- `inOrbit` *(optional)*: `true` or `false`.
- `limit` *(optional, integer `1..200`, default `50`)*.
- `offset` *(optional, integer `>= 0`, default `0`)*.

**Error Responses**: `400 Bad Request` on invalid `orbit`, `limit`, or `offset`; `405 Method Not Allowed` for non-GET/HEAD.

---

## `GET /api/passes`
Compute upcoming SGP4 pass predictions for an in-orbit spacecraft over an observer location.

**Query Parameters**:
- `noradId` *(required, positive integer)*: NORAD catalog ID (e.g., `40930` for ASTROSAT).
- `lat` *(optional, `-90..90`, default `13.0358`)*.
- `lon` *(optional, `-180..180`, default `77.5150`)*.
- `altM` *(optional, `0..10000`, default `920`)*.
- `maskDeg` *(optional, `0..85`, default `10`)*.
- `hours` *(optional, `1..168`, default `72`)*.

**Response (`200 OK`)**:
```json
{
  "noradId": 40930,
  "name": "ASTROSAT",
  "observer": { "lat": 13.0358, "lon": 77.515, "altM": 920, "maskDeg": 10 },
  "passes": [
    {
      "aosUtc": "2026-12-08T15:47:00.000Z",
      "losUtc": "2026-12-08T15:55:00.000Z",
      "maxElevationDeg": 29.0,
      "durationMin": 8.0
    }
  ]
}
```

**Error Responses**: `400 Bad Request` (invalid params or no active OMM), `404 Not Found` (NORAD ID not found), `405 Method Not Allowed`.
