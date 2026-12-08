import { eciToGeodetic, gstime, json2satrec, propagate, type OMMJsonObject, type SatRec } from 'satellite.js';
import type { OmmRecord } from '../types';

const EARTH_RADIUS_KM = 6378.137;

interface CompiledSat {
  id: number;
  satrec: SatRec;
}

let compiled: CompiledSat[] = [];

self.onmessage = (event: MessageEvent) => {
  const data = event.data;
  if (data.type === 'init') {
    const records = data.records as OmmRecord[];
    compiled = [];
    for (const record of records) {
      try {
        compiled.push({
          id: Number(record.NORAD_CAT_ID),
          satrec: json2satrec({
            ...record,
            NORAD_CAT_ID: Number(record.NORAD_CAT_ID),
            MEAN_MOTION_DDOT: Number(record.MEAN_MOTION_DDOT ?? 0),
            BSTAR: Number(record.BSTAR ?? 0),
            MEAN_MOTION_DOT: Number(record.MEAN_MOTION_DOT ?? 0),
            ELEMENT_SET_NO: Number(record.ELEMENT_SET_NO ?? 0),
          } as OMMJsonObject),
        });
      } catch {
        // Skip invalid OMM
      }
    }
    self.postMessage({ type: 'ready', count: compiled.length });
    return;
  }

  if (data.type === 'propagate') {
    const epochMs = Number(data.epochMs);
    const date = new Date(epochMs);
    const gmst = gstime(date);
    const count = compiled.length;
    const coords = new Float32Array(count * 3);
    const ids = new Int32Array(count);
    let valid = 0;

    for (let i = 0; i < count; i += 1) {
      const item = compiled[i];
      const state = propagate(item.satrec, date);
      if (!state) continue;
      const geo = eciToGeodetic(state.position, gmst);
      if (!Number.isFinite(geo.latitude) || !Number.isFinite(geo.longitude) || !Number.isFinite(geo.height)) continue;
      if (geo.height < -100 || geo.height > 200_000) continue;
      const radius = 1 + geo.height / EARTH_RADIUS_KM;
      const cosLat = Math.cos(geo.latitude);
      const offset = valid * 3;
      coords[offset] = radius * cosLat * Math.cos(geo.longitude);
      coords[offset + 1] = radius * Math.sin(geo.latitude);
      coords[offset + 2] = -radius * cosLat * Math.sin(geo.longitude);
      ids[valid] = item.id;
      valid += 1;
    }

    const outCoords = coords.slice(0, valid * 3);
    const outIds = ids.slice(0, valid);
    self.postMessage(
      { type: 'frame', epochMs, count: valid, coords: outCoords, ids: outIds },
      { transfer: [outCoords.buffer, outIds.buffer] },
    );
  }
};
