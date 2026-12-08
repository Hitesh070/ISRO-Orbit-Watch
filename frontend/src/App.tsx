import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Globe from './Globe';
import TopNav from './components/TopNav';
import LeftHud from './components/LeftHud';
import RightHud from './components/RightHud';
import TimeBar from './components/TimeBar';
import DeepSpaceScene from './components/DeepSpaceScene';
import DashboardPage from './pages/DashboardPage';
import RecapPage from './pages/RecapPage';
import CatalogPage from './pages/CatalogPage';
import { convertLegacyOmmToIsroObject } from './isroData';
import { calculatePosition, computeOverheadObjects, makeSatRec, predictOrbitTrack } from './orbit';
import type {
  AppRoute, ColorMode, DisplayOptions, IsroMeta, IsroObject,
  IsroRecap, ObjectKind, OmmRecord, OrbitClass, SubView,
} from './types';

const BUNDLED_ROOT = 'data';
const PUBLIC_ROOT = 'https://raw.githubusercontent.com/Hitesh070/ISRO-Orbit-Watch/main/frontend/public/data';

function resolveInitialRoute(): AppRoute {
  const path = window.location.pathname;
  if (path === '/dashboard' || path === '/recap' || path === '/sats') return path;
  return '/';
}

async function fetchWithFallback<T>(filename: string): Promise<T | null> {
  try {
    const pub = await fetch(`${PUBLIC_ROOT}/${filename}?t=${Date.now()}`, { cache: 'no-store' });
    if (pub.ok) return (await pub.json()) as T;
  } catch {
    // Fall back to local bundled data
  }
  try {
    const loc = await fetch(`${BUNDLED_ROOT}/${filename}`, { cache: 'no-store' });
    if (loc.ok) return (await loc.json()) as T;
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
        setObjects(richObjs);
        setMeta(richMeta);
        setRecap(richRecap);
        return;
      }

      // Bootstrap cleanly from existing catalog.json until refresh_isro_catalog.py runs
      const legacy = await fetchWithFallback<OmmRecord[]>('catalog.json');
      if (!active || !legacy) return;
      const converted = legacy.map(convertLegacyOmmToIsroObject);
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
    const timer = window.setInterval(() => {
      setNow(new Date());
      if (playing && speed !== 1) {
        setOffsetMs((prev) => prev + (speed - 1) * 1000);
      }
    }, 1000);
    return () => window.clearInterval(timer);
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

      {route === '/' && subView !== 'deepspace' && (
        <main className="stage-3d">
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
            skyMode={subView === 'sky'}
            onSelect={(noradId) => setSelectedNoradId(noradId)}
          />

          <LeftHud
            objects={objects}
            query={query}
            onQueryChange={setQuery}
            selectedObj={selectedObj}
            selectedPos={selectedPos}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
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
