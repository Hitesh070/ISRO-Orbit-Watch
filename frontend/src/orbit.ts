import {
  degreesToRadians,
  eciToEcf,
  eciToGeodetic,
  ecfToLookAngles,
  gstime,
  json2satrec,
  propagate,
  type OMMJsonObject,
  type SatRec,
} from 'satellite.js';
import type { IsroObject, OmmRecord, OrbitClass, OverheadObject, SatellitePosition } from './types';

export const EARTH_RADIUS_KM = 6378.137;
const EARTH_MU_KM3_S2 = 398600.4418;

export function altitudeToEarthRadii(altitudeKm: number): number {
  return 1 + altitudeKm / EARTH_RADIUS_KM;
}

export function computeApsisFromOmm(omm: OmmRecord | null): { perigeeKm: number; apogeeKm: number } | null {
  if (!omm) return null;
  const mm = Number(omm.MEAN_MOTION);
  const ecc = Number(omm.ECCENTRICITY);
  if (!Number.isFinite(mm) || mm <= 0 || !Number.isFinite(ecc) || ecc < 0 || ecc >= 1) return null;
  const nRadPerSec = (mm * 2 * Math.PI) / 86400;
  const semiMajorKm = Math.cbrt(EARTH_MU_KM3_S2 / (nRadPerSec * nRadPerSec));
  const perigeeKm = semiMajorKm * (1 - ecc) - EARTH_RADIUS_KM;
  const apogeeKm = semiMajorKm * (1 + ecc) - EARTH_RADIUS_KM;
  if (!Number.isFinite(perigeeKm) || !Number.isFinite(apogeeKm)) return null;
  return { perigeeKm: Math.max(0, perigeeKm), apogeeKm: Math.max(0, apogeeKm) };
}

export function computeFootprintRadiusKm(altitudeKm: number, minElevationDeg = 10): number {
  if (!Number.isFinite(altitudeKm) || altitudeKm <= 0) return 0;
  const r = EARTH_RADIUS_KM;
  const el = degreesToRadians(minElevationDeg);
  const centralAngle = Math.acos((r / (r + altitudeKm)) * Math.cos(el)) - el;
  return Math.max(0, r * centralAngle);
}

export function computeDistanceKm(a: SatellitePosition, b: SatellitePosition): number {
  const toVec = (p: SatellitePosition) => {
    const lat = degreesToRadians(p.latitude);
    const lon = degreesToRadians(p.longitude);
    const rad = EARTH_RADIUS_KM + p.altitudeKm;
    return [rad * Math.cos(lat) * Math.cos(lon), rad * Math.cos(lat) * Math.sin(lon), rad * Math.sin(lat)];
  };
  const va = toVec(a);
  const vb = toVec(b);
  return Math.hypot(va[0] - vb[0], va[1] - vb[1], va[2] - vb[2]);
}

export function classifyOrbit(record: OmmRecord): OrbitClass {
  const ecc = Number(record.ECCENTRICITY);
  if (ecc >= 0.25) return 'HEO';
  const periodMin = 1440 / Math.max(0.01, Number(record.MEAN_MOTION));
  if (periodMin < 128) return 'LEO';
  if (periodMin < 1300) return 'MEO';
  return 'GEO';
}

export function makeSatRec(record: OmmRecord): SatRec {
  return json2satrec({
    ...record,
    NORAD_CAT_ID: Number(record.NORAD_CAT_ID),
    MEAN_MOTION_DDOT: Number(record.MEAN_MOTION_DDOT ?? 0),
    BSTAR: Number(record.BSTAR ?? 0),
    MEAN_MOTION_DOT: Number(record.MEAN_MOTION_DOT ?? 0),
    ELEMENT_SET_NO: Number(record.ELEMENT_SET_NO ?? 0),
  } as OMMJsonObject);
}

export function calculatePosition(record: OmmRecord, satrec: SatRec, date: Date): SatellitePosition | null {
  const state = propagate(satrec, date);
  if (!state) return null;
  const geodetic = eciToGeodetic(state.position, gstime(date));
  const ageHours = Math.max(0, (date.getTime() - Date.parse(record.EPOCH)) / 3_600_000);
  const speedKmS = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z);
  if (![geodetic.latitude, geodetic.longitude, geodetic.height, speedKmS, ageHours].every(Number.isFinite)) return null;
  return {
    record,
    latitude: geodetic.latitude * (180 / Math.PI),
    longitude: geodetic.longitude * (180 / Math.PI),
    altitudeKm: geodetic.height,
    speedKmS,
    ageHours,
    staleElements: ageHours > 168,
  };
}

export interface PassPrediction {
  aos: Date;
  los: Date;
  maxElevationDeg: number;
  maxAzimuthDeg: number;
  aosAzimuthDeg: number;
  losAzimuthDeg: number;
  durationMin: number;
}

export interface ObserverInput {
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeM: number;
  maskDeg: number;
}

function lookAt(satrec: SatRec, observer: ObserverInput, time: Date): { elevationDeg: number; azimuthDeg: number } | null {
  const state = propagate(satrec, time);
  if (!state) return null;
  const observerGeodetic = {
    latitude: degreesToRadians(observer.latitudeDeg),
    longitude: degreesToRadians(observer.longitudeDeg),
    height: observer.altitudeM / 1000,
  };
  const satelliteEcf = eciToEcf(state.position, gstime(time));
  const look = ecfToLookAngles(observerGeodetic, satelliteEcf);
  return {
    elevationDeg: look.elevation * (180 / Math.PI),
    azimuthDeg: ((look.azimuth * (180 / Math.PI)) + 360) % 360,
  };
}

function elevationAt(satrec: SatRec, observer: ObserverInput, time: Date): number | null {
  return lookAt(satrec, observer, time)?.elevationDeg ?? null;
}

function refineCrossing(satrec: SatRec, observer: ObserverInput, left: Date, right: Date, rising: boolean): Date {
  let lo = left.getTime();
  let hi = right.getTime();
  for (let i = 0; i < 24 && hi - lo > 1000; i += 1) {
    const mid = (lo + hi) / 2;
    const elevation = elevationAt(satrec, observer, new Date(mid));
    if (elevation === null) break;
    if ((elevation >= observer.maskDeg) === rising) hi = mid;
    else lo = mid;
  }
  return new Date(hi);
}

export function predictUpcomingPasses(
  satrec: SatRec,
  observer: ObserverInput,
  startDate: Date,
  count = 5,
  hoursAhead = 72,
): PassPrediction[] {
  const passes: PassPrediction[] = [];
  const stepMs = 30_000;
  const endMs = startDate.getTime() + hoursAhead * 3_600_000;
  let prevDate = startDate;
  let prevLook = lookAt(satrec, observer, prevDate);
  if (!prevLook) return passes;

  let aos: Date | null = prevLook.elevationDeg >= observer.maskDeg ? startDate : null;
  let aosAz = prevLook.azimuthDeg;
  let maxEl = prevLook.elevationDeg;
  let maxAz = prevLook.azimuthDeg;

  for (let ms = startDate.getTime() + stepMs; ms <= endMs; ms += stepMs) {
    const curDate = new Date(ms);
    const curLook = lookAt(satrec, observer, curDate);
    if (!curLook) continue;
    if (aos === null && prevLook.elevationDeg < observer.maskDeg && curLook.elevationDeg >= observer.maskDeg) {
      aos = refineCrossing(satrec, observer, prevDate, curDate, true);
      aosAz = lookAt(satrec, observer, aos)?.azimuthDeg ?? curLook.azimuthDeg;
      maxEl = curLook.elevationDeg;
      maxAz = curLook.azimuthDeg;
    } else if (aos !== null) {
      if (curLook.elevationDeg > maxEl) {
        maxEl = curLook.elevationDeg;
        maxAz = curLook.azimuthDeg;
      }
      if (curLook.elevationDeg < observer.maskDeg) {
        const los = refineCrossing(satrec, observer, prevDate, curDate, false);
        const losAz = lookAt(satrec, observer, los)?.azimuthDeg ?? curLook.azimuthDeg;
        passes.push({
          aos,
          los,
          maxElevationDeg: maxEl,
          maxAzimuthDeg: maxAz,
          aosAzimuthDeg: aosAz,
          losAzimuthDeg: losAz,
          durationMin: Math.max(0.1, (los.getTime() - aos.getTime()) / 60_000),
        });
        if (passes.length >= count) return passes;
        aos = null;
      }
    }
    prevDate = curDate;
    prevLook = curLook;
  }
  return passes;
}

export function predictNextPass(
  satrec: SatRec,
  observer: ObserverInput,
  startDate: Date,
  hoursAhead = 72,
): PassPrediction | null {
  return predictUpcomingPasses(satrec, observer, startDate, 1, hoursAhead)[0] ?? null;
}

export function predictOrbitTrack(satrec: SatRec, date: Date, periodMinutes: number): [number, number, number][] {
  const samples = 144;
  const points: [number, number, number][] = [];
  const durationMs = Math.min(periodMinutes, 1600) * 60_000;
  for (let i = 0; i <= samples; i += 1) {
    const sampleDate = new Date(date.getTime() + (i / samples) * durationMs);
    const state = propagate(satrec, sampleDate);
    if (!state) continue;
    const geo = eciToGeodetic(state.position, gstime(sampleDate));
    if (![geo.latitude, geo.longitude, geo.height].every(Number.isFinite)) continue;
    points.push([geo.longitude * (180 / Math.PI), geo.latitude * (180 / Math.PI), geo.height]);
  }
  return points;
}

export function computeOverheadObjects(
  objects: IsroObject[],
  satrecMap: Map<number, SatRec>,
  observer: ObserverInput,
  date: Date,
): OverheadObject[] {
  const observerGeo = {
    latitude: degreesToRadians(observer.latitudeDeg),
    longitude: degreesToRadians(observer.longitudeDeg),
    height: observer.altitudeM / 1000,
  };
  const gmst = gstime(date);
  const results: OverheadObject[] = [];

  for (const obj of objects) {
    if (!obj.noradId) continue;
    const satrec = satrecMap.get(obj.noradId);
    if (!satrec) continue;
    const state = propagate(satrec, date);
    if (!state) continue;
    const ecf = eciToEcf(state.position, gmst);
    const look = ecfToLookAngles(observerGeo, ecf);
    const elDeg = look.elevation * (180 / Math.PI);
    if (!Number.isFinite(elDeg) || elDeg < observer.maskDeg) continue;
    const geo = eciToGeodetic(state.position, gmst);
    results.push({
      obj,
      elevationDeg: elDeg,
      azimuthDeg: ((look.azimuth * (180 / Math.PI)) + 360) % 360,
      rangeKm: look.rangeSat,
      altitudeKm: geo.height,
    });
  }
  return results.sort((a, b) => b.elevationDeg - a.elevationDeg);
}

export interface ConjunctionPair {
  objA: IsroObject;
  objB: IsroObject;
  distanceKm: number;
}

export function findCloseApproaches(
  objects: IsroObject[],
  satrecMap: Map<number, SatRec>,
  date: Date,
  thresholdKm = 500,
  maxResults = 4,
): ConjunctionPair[] {
  const vectors: { obj: IsroObject; x: number; y: number; z: number }[] = [];
  for (const obj of objects) {
    if (!obj.noradId) continue;
    const satrec = satrecMap.get(obj.noradId);
    if (!satrec) continue;
    const state = propagate(satrec, date);
    if (!state) continue;
    const { x, y, z } = state.position;
    if ([x, y, z].every(Number.isFinite)) vectors.push({ obj, x, y, z });
  }

  const pairs: ConjunctionPair[] = [];
  for (let i = 0; i < vectors.length; i += 1) {
    const a = vectors[i];
    for (let j = i + 1; j < vectors.length; j += 1) {
      const b = vectors[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (dist <= thresholdKm) {
        pairs.push({ objA: a.obj, objB: b.obj, distanceKm: dist });
      }
    }
  }
  return pairs.sort((p1, p2) => p1.distanceKm - p2.distanceKm).slice(0, maxResults);
}

export function getSunDirection(date: Date): [number, number, number] {
  const days = (date.getTime() - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86_400_000;
  const meanLon = ((280.460 + 0.9856474 * days) % 360) * (Math.PI / 180);
  const meanAnom = ((357.528 + 0.9856003 * days) % 360) * (Math.PI / 180);
  const eclLon = meanLon + (1.915 * Math.sin(meanAnom) + 0.020 * Math.sin(2 * meanAnom)) * (Math.PI / 180);
  const obliq = 23.439 * (Math.PI / 180);
  const sx = Math.cos(eclLon);
  const sy = Math.sin(eclLon) * Math.sin(obliq);
  const sz = -Math.sin(eclLon) * Math.cos(obliq);
  return [sx, sy, sz];
}

export function getMoonDirection(date: Date): [number, number, number] {
  const days = (date.getTime() - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86_400_000;
  const lon = ((218.316 + 13.176396 * days) % 360) * (Math.PI / 180);
  const lat = (5.128 * Math.sin(((93.272 + 13.229350 * days) % 360) * (Math.PI / 180))) * (Math.PI / 180);
  return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)];
}
