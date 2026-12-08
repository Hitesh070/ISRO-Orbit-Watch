import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Globe from './Globe';
import TopNav from './components/TopNav';
import LeftHud from './components/LeftHud';
import RightHud from './components/RightHud';
import TimeBar from './components/TimeBar';
import DeepSpaceScene from './components/DeepSpaceScene';
import SkyDomeView from './components/SkyDomeView';
import DashboardPage from './pages/DashboardPage';
import RecapPage from './pages/RecapPage';
import CatalogPage from './pages/CatalogPage';
import { convertLegacyOmmToIsroObject } from './isroData';
import { calculatePosition, computeApsisFromOmm, computeOverheadObjects, findCloseApproaches, makeSatRec, predictOrbitTrack, predictUpcomingPasses } from './orbit';
import type {
  AppRoute, ColorMode, DisplayOptions, IsroMeta, IsroObject,
  IsroRecap, ObjectKind, OmmRecord, OrbitClass, SubView,
} from './types';

const BUNDLED_ROOT = 'data';
const PUBLIC_ROOT = 'https://raw.githubusercontent.com/Hitesh070/ISRO-Orbit-Watch/beta/frontend/public/data';

function resolveInitialRoute(): AppRoute {
  const path = window.location.pathname;
  if (path === '/dashboard' || path === '/recap' || path === '/sats') return path;
  return '/';
}

function inferVehicleFamily(obj: IsroObject): string {
  if (obj.vehicleFamily && obj.vehicleFamily !== 'Other') return obj.vehicleFamily;
  const n = obj.name.toUpperCase();
  const r = obj.rocket.toUpperCase();
  if (r.includes('LVM3') || r.includes('GSLV MK III') || n.includes('CHANDRAYAAN-3') || n.includes('CHANDRAYAAN-2') || n.includes('LVM3')) return 'LVM3';
  if (r.includes('SSLV') || n.includes('EOS-07') || n.includes('EOS-08') || n.includes('AZADISAT') || n.includes('JANUS-1')) return 'SSLV';
  if (r.includes('GSLV') || n.includes('INSAT') || n.includes('GSAT') || n.includes('NVS-') || n.includes('CMS-')) return 'GSLV';
  if (r.includes('PSLV') || n.includes('CARTOSAT') || n.includes('RESOURCESAT') || n.includes('OCEANSAT') || n.includes('RISAT') || n.includes('EOS-') || n.includes('IRNSS') || n.includes('ADITYA') || n.includes('ASTROSAT') || n.includes('XPOSAT') || n.includes('SPADEX') || n.includes('SCATSAT') || n.includes('SARAL')) return 'PSLV';
  return obj.vehicleFamily || 'Foreign / Other';
}

function enrichObject(obj: IsroObject): IsroObject {
  const apsis = (obj.perigeeKm == null || obj.apogeeKm == null) ? computeApsisFromOmm(obj.omm) : null;
  const vehicleFamily = inferVehicleFamily(obj);
  return {
    ...obj,
    vehicleFamily,
    perigeeKm: obj.perigeeKm ?? (apsis ? Math.round(apsis.perigeeKm) : null),
    apogeeKm: obj.apogeeKm ?? (apsis ? Math.round(apsis.apogeeKm) : null),
  };
}

async function fetchWithFallback<T>(filename: string): Promise<T | null> {
  try {
    const loc = await fetch(`${BUNDLED_ROOT}/${filename}`, { cache: 'no-store' });
    if (loc.ok) return (await loc.json()) as T;
  } catch {
    // Fall back to public GitHub raw
  }
  try {
    const pub = await fetch(`${PUBLIC_ROOT}/${filename}?t=${Date.now()}`, { cache: 'no-store' });
    if (pub.ok) return (await pub.json()) as T;
  } catch {
    // Unavailable
  }
  return null;
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => resolveInitialRoute());
  const [subView, setSubView] = useState<SubView>('earth');

  const [objects, setObjects] = useState<IsroObject[]>([]);
  const [meta, setMeta] = useState<IsroMeta | null>(null);
  const [recap, setRecap] = useState<IsroRecap | null>(null);

  const [query, setQuery] = useState('');
  const [selectedNoradId, setSelectedNoradId] = useState<number | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('isro-favorites-v1');
      return new Set(saved ? (JSON.parse(saved) as string[]) : []);
    } catch {
      return new Set();
    }
  });

  const [orbitFilters, setOrbitFilters] = useState<Set<OrbitClass>>(() => new Set());
  const [purposeFilters, setPurposeFilters] = useState<Set<string>>(() => new Set());
  const [vehicleFilters, setVehicleFilters] = useState<Set<string>>(() => new Set());
  const [typeFilters, setTypeFilters] = useState<Set<ObjectKind>>(() => new Set(['PAY', 'R/B']));
  const [colorMode, setColorMode] = useState<ColorMode>('orbit');
  const [displayOptions, setDisplayOptions] = useState<DisplayOptions>({
    showOrbitLines: true,
    showSunMoon: true,
    showStations: true,
    showNightLights: true,
  });

  const currentYear = new Date().getUTCFullYear();
  const [historicalMode, setHistoricalMode] = useState(false);
  const [historicalYear, setHistoricalYear] = useState(currentYear);
  const [now, setNow] = useState(() => new Date());
  const [offsetMs, setOffsetMs] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);

  const [observer, setObserver] = useState({
    lat: 13.0358,
    lon: 77.5150,
    altM: 920,
    label: 'Bengaluru, KA',
  });

  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [alertNoradIds, setAlertNoradIds] = useState<Set<number>>(() => new Set());
  const [alertBanner, setAlertBanner] = useState<string | null>(null);
  const [workerFrame, setWorkerFrame] = useState<{ coords: Float32Array; ids: Int32Array }>({
    coords: new Float32Array(0),
    ids: new Int32Array(0),
  });
  const workerRef = useRef<Worker | null>(null);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    if (window.location.protocol.startsWith('http') && window.location.pathname !== next) {
      window.history.pushState({}, '', next);
    }
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(resolveInitialRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadAll() {
      const [richObjs, richMeta, richRecap] = await Promise.all([
        fetchWithFallback<IsroObject[]>('isro-objects.json'),
        fetchWithFallback<IsroMeta>('isro-meta.json'),
        fetchWithFallback<IsroRecap>('isro-recap.json'),
      ]);
      if (!active) return;

      if (richObjs && richObjs.length > 0) {
        setObjects(richObjs.map(enrichObject));
        setMeta(richMeta);
        setRecap(richRecap);
        return;
      }

      // Bootstrap cleanly from existing catalog.json until refresh_isro_catalog.py runs
      const legacy = await fetchWithFallback<OmmRecord[]>('catalog.json');
      if (!active || !legacy) return;
      const converted = legacy.map(convertLegacyOmmToIsroObject).map(enrichObject);
      setObjects(converted);
      setMeta({
        source: 'CelesTrak India Active Catalog',
        fetch_time_utc: new Date().toISOString(),
        in_orbit: converted.length,
        payloads_in_orbit: converted.length,
        launched_to_date: converted.length,
        total_mass_in_orbit_kg: 0,
      });
    }
    void loadAll();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (speed === 1) {
      const timer = window.setInterval(() => setNow(new Date()), 1000);
      return () => window.clearInterval(timer);
    }

    let rafId = 0;
    let lastFrame = performance.now();
    let lastEmit = lastFrame;
    const step = (ts: number) => {
      const dt = ts - lastFrame;
      lastFrame = ts;
      if (ts - lastEmit >= 33) {
        const elapsed = ts - lastEmit;
        lastEmit = ts;
        setNow(new Date());
        setOffsetMs((prev) => prev + (speed - 1) * elapsed);
      } else if (dt > 100) {
        setOffsetMs((prev) => prev + (speed - 1) * dt);
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, speed]);

  const simTime = useMemo(() => new Date(now.getTime() + offsetMs), [now, offsetMs]);

  const visibleInOrbit = useMemo(() => {
    return objects.filter((obj) => {
      if (!obj.inOrbit || !obj.omm || !obj.noradId) return false;
      if (!typeFilters.has(obj.objectType)) return false;
      if (orbitFilters.size > 0 && !orbitFilters.has(obj.orbitClass)) return false;
      if (purposeFilters.size > 0 && !purposeFilters.has(obj.purpose)) return false;
      if (vehicleFilters.size > 0 && !vehicleFilters.has(obj.vehicleFamily)) return false;
      if (historicalMode && obj.launchDate) {
        const yr = Number(obj.launchDate.slice(0, 4));
        if (Number.isFinite(yr) && yr > historicalYear) return false;
      }
      return true;
    });
  }, [objects, typeFilters, orbitFilters, purposeFilters, vehicleFilters, historicalMode, historicalYear]);

  const objectByNorad = useMemo(() => {
    const map = new Map<number, IsroObject>();
    for (const o of objects) {
      if (o.noradId) map.set(o.noradId, o);
    }
    return map;
  }, [objects]);

  const satrecByNorad = useMemo(() => {
    const map = new Map<number, ReturnType<typeof makeSatRec>>();
    for (const o of objects) {
      if (!o.noradId || !o.omm) continue;
      try { map.set(o.noradId, makeSatRec(o.omm)); } catch { /* ignore invalid */ }
    }
    return map;
  }, [objects]);

  useEffect(() => {
    const worker = new Worker(new URL('./workers/sgp4Worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent) => {
      if (event.data.type === 'frame') {
        setWorkerFrame({ coords: event.data.coords, ids: event.data.ids });
      }
    };
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const worker = workerRef.current;
    if (!worker) return;
    const ommList = visibleInOrbit.map((o) => o.omm).filter((r): r is OmmRecord => r !== null);
    worker.postMessage({ type: 'init', records: ommList });
    worker.postMessage({ type: 'propagate', epochMs: simTime.getTime() });
  }, [visibleInOrbit]);

  useEffect(() => {
    const worker = workerRef.current;
    if (!worker || visibleInOrbit.length === 0) return;
    worker.postMessage({ type: 'propagate', epochMs: simTime.getTime() });
  }, [simTime, visibleInOrbit.length]);

  const selectedObj = selectedNoradId ? objectByNorad.get(selectedNoradId) ?? null : null;
  const selectedPos = useMemo(() => {
    if (!selectedObj?.omm || !selectedObj.noradId) return null;
    const satrec = satrecByNorad.get(selectedObj.noradId);
    if (!satrec) return null;
    return calculatePosition(selectedObj.omm, satrec, simTime);
  }, [selectedObj, satrecByNorad, simTime]);

  const orbitTrack = useMemo(() => {
    if (!selectedObj?.omm || !selectedObj.noradId) return [];
    const satrec = satrecByNorad.get(selectedObj.noradId);
    if (!satrec) return [];
    return predictOrbitTrack(satrec, simTime, 1440 / Number(selectedObj.omm.MEAN_MOTION));
  }, [selectedObj, satrecByNorad, simTime]);

  const overhead = useMemo(() => {
    return computeOverheadObjects(
      visibleInOrbit,
      satrecByNorad,
      { latitudeDeg: observer.lat, longitudeDeg: observer.lon, altitudeM: observer.altM, maskDeg: 10 },
      simTime,
    );
  }, [visibleInOrbit, satrecByNorad, observer, simTime]);

  const overheadAll = useMemo(() => {
    return computeOverheadObjects(
      visibleInOrbit,
      satrecByNorad,
      { latitudeDeg: observer.lat, longitudeDeg: observer.lon, altitudeM: observer.altM, maskDeg: 0 },
      simTime,
    );
  }, [visibleInOrbit, satrecByNorad, observer, simTime]);

  const upcomingPasses = useMemo(() => {
    if (!selectedObj?.inOrbit || !selectedObj.noradId) return [];
    const satrec = satrecByNorad.get(selectedObj.noradId);
    if (!satrec) return [];
    return predictUpcomingPasses(
      satrec,
      { latitudeDeg: observer.lat, longitudeDeg: observer.lon, altitudeM: observer.altM, maskDeg: 10 },
      simTime,
      3,
      72,
    );
  }, [selectedObj, satrecByNorad, observer, simTime]);

  const closeApproaches = useMemo(() => {
    return findCloseApproaches(visibleInOrbit, satrecByNorad, simTime, 500, 4);
  }, [visibleInOrbit, satrecByNorad, simTime]);

  const compareEntries = useMemo(() => {
    return compareIds
      .map((id) => {
        const obj = objectByNorad.get(id);
        if (!obj) return null;
        const satrec = satrecByNorad.get(id);
        const pos = obj.omm && satrec ? calculatePosition(obj.omm, satrec, simTime) : null;
        return { obj, pos };
      })
      .filter((x): x is { obj: IsroObject; pos: ReturnType<typeof calculatePosition> } => x !== null);
  }, [compareIds, objectByNorad, satrecByNorad, simTime]);

  const toggleCompare = (noradId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(noradId)) return prev.filter((id) => id !== noradId);
      if (prev.length >= 3) return [...prev.slice(1), noradId];
      return [...prev, noradId];
    });
  };

  const togglePassAlert = (noradId: number) => {
    const obj = objectByNorad.get(noradId);
    setAlertNoradIds((prev) => {
      const next = new Set(prev);
      if (next.has(noradId)) {
        next.delete(noradId);
        setAlertBanner(null);
      } else {
        next.add(noradId);
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
          void Notification.requestPermission();
        }
        setAlertBanner(`Pass alert active for ${obj?.name ?? noradId} over ${observer.label.split(',')[0]}.`);
      }
      return next;
    });
  };

  useEffect(() => {
    if (alertNoradIds.size === 0) return;
    const hit = overhead.find((item) => item.obj.noradId && alertNoradIds.has(item.obj.noradId));
    if (hit) {
      setAlertBanner(`${hit.obj.name} is overhead ${observer.label.split(',')[0]} at ${hit.elevationDeg.toFixed(0)}° el!`);
    }
  }, [overhead, alertNoradIds, observer.label]);

  const toggleSet = <T,>(setter: React.Dispatch<React.SetStateAction<Set<T>>>, item: T) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(item)) next.delete(item);
      else next.add(item);
      return next;
    });
  };

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      localStorage.setItem('isro-favorites-v1', JSON.stringify([...next]));
      return next;
    });
  };

  const openIn3D = (noradId: number) => {
    setSelectedNoradId(noradId);
    setSubView('earth');
    navigate('/');
  };

  return (
    <div className="app-root">
      <TopNav
        route={route}
        subView={subView}
        meta={meta}
        onNavigate={navigate}
        onSubViewChange={setSubView}
      />

      {route === '/' && subView === 'deepspace' && <DeepSpaceScene />}

      {route === '/' && subView === 'sky' && (
        <SkyDomeView
          observer={observer}
          onObserverChange={setObserver}
          overheadAll={overheadAll}
          selectedNoradId={selectedNoradId}
          onSelectObject={(obj) => {
            if (obj.noradId) setSelectedNoradId(obj.noradId);
          }}
          simTime={simTime}
        />
      )}

      {route === '/' && subView === 'earth' && (
        <main className="stage-3d">
          {alertBanner && (
            <div className="alert-toast" role="status">
              <span>{alertBanner}</span>
              <button onClick={() => setAlertBanner(null)} aria-label="Dismiss alert">×</button>
            </div>
          )}
          <Globe
            coords={workerFrame.coords}
            ids={workerFrame.ids}
            objectMap={objectByNorad}
            selectedPosition={selectedPos}
            selectedId={selectedNoradId}
            orbitTrack={orbitTrack}
            colorMode={colorMode}
            displayOptions={displayOptions}
            simTime={simTime}
            skyMode={false}
            observer={observer}
            overhead={overhead}
            onSelect={(noradId) => setSelectedNoradId(noradId)}
          />

          <LeftHud
            objects={objects}
            query={query}
            onQueryChange={setQuery}
            selectedObj={selectedObj}
            selectedPos={selectedPos}
            upcomingPasses={upcomingPasses}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            alertNoradIds={alertNoradIds}
            onTogglePassAlert={togglePassAlert}
            compareEntries={compareEntries}
            closeApproaches={closeApproaches}
            onComparePair={(idA, idB) => setCompareIds([idA, idB])}
            onToggleCompare={toggleCompare}
            onClearCompare={() => setCompareIds([])}
            onSelectObject={(obj) => {
              if (obj.noradId) setSelectedNoradId(obj.noradId);
            }}
            onClearSelection={() => setSelectedNoradId(null)}
            observer={observer}
            onObserverChange={setObserver}
            overhead={overhead}
            simTime={simTime}
          />

          <RightHud
            orbitFilters={orbitFilters}
            purposeFilters={purposeFilters}
            vehicleFilters={vehicleFilters}
            typeFilters={typeFilters}
            colorMode={colorMode}
            displayOptions={displayOptions}
            onToggleOrbit={(c) => toggleSet(setOrbitFilters, c)}
            onTogglePurpose={(p) => toggleSet(setPurposeFilters, p)}
            onToggleVehicle={(v) => toggleSet(setVehicleFilters, v)}
            onToggleType={(t) => toggleSet(setTypeFilters, t)}
            onColorModeChange={setColorMode}
            onDisplayOptionChange={(k) => setDisplayOptions((d) => ({ ...d, [k]: !d[k] }))}
          />

          <TimeBar
            simTime={simTime}
            playing={playing}
            speed={speed}
            historicalYear={historicalYear}
            maxYear={currentYear}
            historicalMode={historicalMode}
            onTogglePlay={() => setPlaying((p) => !p)}
            onSpeedChange={setSpeed}
            onHistoricalYearChange={setHistoricalYear}
            onToggleHistorical={setHistoricalMode}
            onResetLive={() => { setHistoricalMode(false); setOffsetMs(0); setSpeed(1); setPlaying(true); }}
          />
        </main>
      )}

      {route === '/dashboard' && (
        <DashboardPage
          objects={objects}
          meta={meta}
          onJumpToOrbitFilter={(orbitClass) => {
            setOrbitFilters(new Set([orbitClass]));
            navigate('/');
          }}
        />
      )}

      {route === '/recap' && (
        <RecapPage recap={recap} objects={objects} onOpenIn3D={openIn3D} />
      )}

      {route === '/sats' && (
        <CatalogPage objects={objects} onOpenIn3D={openIn3D} />
      )}
    </div>
  );
}
