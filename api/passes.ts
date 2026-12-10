import {
  degreesToRadians,
  ecfToLookAngles,
  eciToEcf,
  gstime,
  json2satrec,
  propagate,
  type OMMJsonObject,
} from 'satellite.js';
import { loadCatalog, setSecurityHeaders, type ApiRequest, type ApiResponse } from './health.js';

function firstParam(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

export default function handler(req: ApiRequest, res: ApiResponse) {
  setSecurityHeaders(res);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const noradId = Number(firstParam(req.query?.noradId));
  const lat = Number(firstParam(req.query?.lat) ?? '13.0358');
  const lon = Number(firstParam(req.query?.lon) ?? '77.5150');
  const altM = Number(firstParam(req.query?.altM) ?? '920');
  const maskDeg = Number(firstParam(req.query?.maskDeg) ?? '10');
  const hours = Number(firstParam(req.query?.hours) ?? '72');

  if (!Number.isInteger(noradId) || noradId <= 0) {
    return res.status(400).json({ error: 'Valid positive integer noradId is required.' });
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    return res.status(400).json({ error: 'Invalid lat/lon coordinates.' });
  }
  if (!Number.isFinite(altM) || altM < 0 || altM > 10000 || !Number.isFinite(maskDeg) || maskDeg < 0 || maskDeg > 85) {
    return res.status(400).json({ error: 'Invalid altM or maskDeg.' });
  }
  if (!Number.isFinite(hours) || hours < 1 || hours > 168) {
    return res.status(400).json({ error: 'hours must be between 1 and 168.' });
  }

  try {
    const catalog = loadCatalog();
    const target = catalog.find((o) => Number(o.noradId) === noradId);
    if (!target) return res.status(404).json({ error: `Spacecraft NORAD ${noradId} not found.` });
    if (!target.omm) return res.status(400).json({ error: `Spacecraft ${target.name} has no active orbital elements.` });

    const rec = target.omm as Record<string, unknown>;
    const satrec = json2satrec({
      ...rec,
      NORAD_CAT_ID: Number(rec.NORAD_CAT_ID),
      MEAN_MOTION_DDOT: Number(rec.MEAN_MOTION_DDOT ?? 0),
      BSTAR: Number(rec.BSTAR ?? 0),
      MEAN_MOTION_DOT: Number(rec.MEAN_MOTION_DOT ?? 0),
      ELEMENT_SET_NO: Number(rec.ELEMENT_SET_NO ?? 0),
    } as OMMJsonObject);

    const observerGeo = {
      latitude: degreesToRadians(lat),
      longitude: degreesToRadians(lon),
      height: altM / 1000,
    };

    const startMs = Date.now();
    const endMs = startMs + hours * 3_600_000;
    const stepMs = 30_000;
    const passes: { aosUtc: string; losUtc: string; maxElevationDeg: number; durationMin: number }[] = [];

    let aosMs: number | null = null;
    let maxEl = -90;

    for (let ms = startMs; ms <= endMs; ms += stepMs) {
      const t = new Date(ms);
      const state = propagate(satrec, t);
      if (!state) continue;
      const elDeg = ecfToLookAngles(observerGeo, eciToEcf(state.position, gstime(t))).elevation * (180 / Math.PI);
      if (!Number.isFinite(elDeg)) continue;

      if (aosMs === null && elDeg >= maskDeg) {
        aosMs = ms;
        maxEl = elDeg;
      } else if (aosMs !== null) {
        if (elDeg > maxEl) maxEl = elDeg;
        if (elDeg < maskDeg) {
          passes.push({
            aosUtc: new Date(aosMs).toISOString(),
            losUtc: new Date(ms).toISOString(),
            maxElevationDeg: Number(maxEl.toFixed(1)),
            durationMin: Number(((ms - aosMs) / 60_000).toFixed(1)),
          });
          if (passes.length >= 5) break;
          aosMs = null;
        }
      }
    }

    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    return res.status(200).json({
      noradId,
      name: target.name,
      observer: { lat, lon, altM, maskDeg },
      passes,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to compute pass predictions' });
  }
}
