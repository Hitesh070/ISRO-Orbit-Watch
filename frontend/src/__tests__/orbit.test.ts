import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  altitudeToEarthRadii,
  calculatePosition,
  classifyOrbit,
  computeApsisFromOmm,
  computeDistanceKm,
  computeFootprintRadiusKm,
  computeOverheadObjects,
  EARTH_RADIUS_KM,
  findCloseApproaches,
  makeSatRec,
  predictOrbitTrack,
  predictUpcomingPasses,
} from '../orbit';
import type { IsroObject } from '../types';

const dataPath = path.resolve(__dirname, '../../public/data/isro-objects.json');
const objects = JSON.parse(fs.readFileSync(dataPath, 'utf8')) as IsroObject[];
const astrosat = objects.find((o) => o.noradId === 40930)!;
const gsat14 = objects.find((o) => o.noradId === 39498)!;

describe('Orbital Math & SGP4 Engine', () => {
  it('scales altitude to Earth radii accurately', () => {
    expect(altitudeToEarthRadii(0)).toBe(1);
    expect(altitudeToEarthRadii(EARTH_RADIUS_KM)).toBeCloseTo(2, 6);
  });

  it('classifies LEO, MEO, GEO, and HEO orbits', () => {
    expect(classifyOrbit(astrosat.omm!)).toBe('LEO');
    expect(classifyOrbit(gsat14.omm!)).toBe('GEO');
    expect(classifyOrbit({ ...astrosat.omm!, MEAN_MOTION: 2.0 })).toBe('MEO');
    expect(classifyOrbit({ ...astrosat.omm!, ECCENTRICITY: 0.45 })).toBe('HEO');
  });

  it('computes perigee and apogee from OMM elements and rejects invalid input', () => {
    const apsis = computeApsisFromOmm(astrosat.omm);
    expect(apsis).not.toBeNull();
    expect(apsis!.perigeeKm).toBeGreaterThan(550);
    expect(apsis!.apogeeKm).toBeLessThan(700);
    expect(apsis!.apogeeKm).toBeGreaterThanOrEqual(apsis!.perigeeKm);

    expect(computeApsisFromOmm(null)).toBeNull();
    expect(computeApsisFromOmm({ ...astrosat.omm!, MEAN_MOTION: 0 })).toBeNull();
    expect(computeApsisFromOmm({ ...astrosat.omm!, ECCENTRICITY: 1.2 })).toBeNull();
  });

  it('computes footprint radius and 3D separation distance', () => {
    expect(computeFootprintRadiusKm(0)).toBe(0);
    expect(computeFootprintRadiusKm(-10)).toBe(0);
    expect(computeFootprintRadiusKm(620, 10)).toBeGreaterThan(1500);

    const now = new Date();
    const posA = calculatePosition(astrosat.omm!, makeSatRec(astrosat.omm!), now)!;
    const posB = calculatePosition(gsat14.omm!, makeSatRec(gsat14.omm!), now)!;
    const dist = computeDistanceKm(posA, posB);
    expect(dist).toBeGreaterThan(30_000);
  });

  it('propagates all in-orbit catalog records cleanly', () => {
    const inOrbit = objects.filter((o) => o.inOrbit && o.omm && o.noradId);
    expect(inOrbit.length).toBeGreaterThanOrEqual(77);
    const now = new Date();
    for (const obj of inOrbit) {
      const pos = calculatePosition(obj.omm!, makeSatRec(obj.omm!), now);
      expect(pos).not.toBeNull();
      expect(Number.isFinite(pos!.altitudeKm)).toBe(true);
    }
  });

  it('predicts upcoming passes, orbit tracks, overhead objects, and close approaches', () => {
    const now = new Date();
    const blr = { latitudeDeg: 13.0358, longitudeDeg: 77.515, altitudeM: 920, maskDeg: 10 };
    const satrec = makeSatRec(astrosat.omm!);

    const passes = predictUpcomingPasses(satrec, blr, now, 3, 72);
    expect(passes.length).toBeGreaterThan(0);
    expect(passes[0].maxElevationDeg).toBeGreaterThanOrEqual(10);
    expect(passes[0].durationMin).toBeGreaterThan(0);

    const track = predictOrbitTrack(satrec, now, 97);
    expect(track.length).toBe(145);

    const satMap = new Map(objects.filter((o) => o.noradId && o.omm).map((o) => [o.noradId!, makeSatRec(o.omm!)]));
    const overhead = computeOverheadObjects(objects, satMap, blr, now);
    expect(overhead.length).toBeGreaterThan(0);

    const pairs = findCloseApproaches(objects, satMap, now, 5000, 4);
    expect(Array.isArray(pairs)).toBe(true);
  });
});
