import { useMemo } from 'react';
import { Activity, Layers, Orbit, Rocket } from 'lucide-react';
import type { IsroMeta, IsroObject, OrbitClass } from '../types';

interface Props {
  objects: IsroObject[];
  meta: IsroMeta | null;
  onJumpToOrbitFilter: (orbitClass: OrbitClass) => void;
}

const ORBIT_META: { key: OrbitClass; label: string; color: string }[] = [
  { key: 'LEO', label: 'Low Earth Orbit (LEO)', color: '#38bdf8' },
  { key: 'MEO', label: 'Medium Earth Orbit (MEO / NavIC)', color: '#4ade80' },
  { key: 'GEO', label: 'Geostationary (GEO / INSAT-GSAT)', color: '#fb923c' },
  { key: 'HEO', label: 'Highly Elliptical (HEO / GTO)', color: '#f472b6' },
];

export default function DashboardPage({ objects, meta, onJumpToOrbitFilter }: Props) {
  const stats = useMemo(() => {
    const orbits: Record<OrbitClass, number> = { LEO: 0, MEO: 0, GEO: 0, HEO: 0 };
    const vehicles = new Map<string, number>();
    const purposes = new Map<string, number>();
    const years = new Map<number, { pay: number; rb: number; deb: number }>();
    let payloadsInOrbit = 0;
    let totalMassKg = 0;
    let decayed = 0;
    let rbInOrbit = 0;
    let debInOrbit = 0;

    for (const o of objects) {
      if (o.inOrbit) {
        orbits[o.orbitClass] += 1;
        if (o.objectType === 'PAY') payloadsInOrbit += 1;
        else if (o.objectType === 'R/B') rbInOrbit += 1;
        else debInOrbit += 1;
        if (o.massKg) totalMassKg += o.massKg;
      } else {
        decayed += 1;
      }
      vehicles.set(o.vehicleFamily, (vehicles.get(o.vehicleFamily) ?? 0) + 1);
      purposes.set(o.purpose, (purposes.get(o.purpose) ?? 0) + 1);

      const yr = o.launchDate ? Number(o.launchDate.slice(0, 4)) : null;
      if (yr && yr >= 1975 && yr <= 2100) {
        const bucket = years.get(yr) ?? { pay: 0, rb: 0, deb: 0 };
        if (o.objectType === 'PAY') bucket.pay += 1;
        else if (o.objectType === 'R/B') bucket.rb += 1;
        else bucket.deb += 1;
        years.set(yr, bucket);
      }
    }

    const sortedYears = [...years.entries()].sort((a, b) => a[0] - b[0]);
    let running = 0;
    const cumulative = sortedYears.map(([yr, b]) => {
      running += b.pay + b.rb + b.deb;
      return { yr, total: running, annual: b.pay + b.rb + b.deb };
    });

    return {
      orbits,
      vehicles: [...vehicles.entries()].sort((a, b) => b[1] - a[1]),
      purposes: [...purposes.entries()].sort((a, b) => b[1] - a[1]),
      cumulative,
      payloadsInOrbit,
      rbInOrbit,
      debInOrbit,
      decayed,
      totalMassTons: totalMassKg / 1000,
    };
  }, [objects]);

  const totalInOrbit = Math.max(1, stats.payloadsInOrbit + stats.rbInOrbit + stats.debInOrbit);
  const maxVehicle = Math.max(1, ...stats.vehicles.map(([, c]) => c));
  const maxPurpose = Math.max(1, ...stats.purposes.map(([, c]) => c));
  const maxCum = Math.max(1, stats.cumulative.at(-1)?.total ?? 1);
  const cumPoints = stats.cumulative.map((d, idx) => {
    const x = stats.cumulative.length > 1 ? 28 + (idx / (stats.cumulative.length - 1)) * 664 : 360;
    const y = 152 - (d.total / maxCum) * 124;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <div className="eyebrow">INDIA &amp; ISRO ORBITAL INTELLIGENCE</div>
          <h1>India Space Dashboard</h1>
          <p>Quantitative overview of Indian spacecraft, launch vehicles, orbital regimes, and tracked debris from Aryabhata (1975) to today.</p>
        </div>
        {meta && <span className="page-meta">Synced {new Date(meta.fetch_time_utc).toUTCString()}</span>}
      </div>

      <section className="kpi-strip">
        <div className="hud-card kpi-box">
          <Orbit size={16} className="cyan-icon" />
          <span>Objects in Orbit</span>
          <strong>{(stats.payloadsInOrbit + stats.rbInOrbit + stats.debInOrbit).toLocaleString()}</strong>
          <small>{stats.payloadsInOrbit} payloads · {stats.rbInOrbit} R/B · {stats.debInOrbit} debris</small>
        </div>
        <div className="hud-card kpi-box">
          <Rocket size={16} className="amber-icon" />
          <span>Launched Since 1975</span>
          <strong>{objects.length.toLocaleString()}</strong>
          <small>{stats.decayed.toLocaleString()} decayed / historical</small>
        </div>
        <div className="hud-card kpi-box">
          <Layers size={16} className="green-icon" />
          <span>Mass in Orbit</span>
          <strong>{stats.totalMassTons > 0 ? `${stats.totalMassTons.toFixed(1)} t` : '—'}</strong>
          <small>Tracked cataloged dry/launch mass</small>
        </div>
        <div className="hud-card kpi-box">
          <Activity size={16} className="pink-icon" />
          <span>Active Payloads</span>
          <strong>{stats.payloadsInOrbit.toLocaleString()}</strong>
          <small>SGP4 propagated live in 3D Orbit</small>
        </div>
      </section>

      <section className="dash-grid">
        <article className="hud-card dash-panel">
          <h2>In-Orbit Objects by Regime</h2>
          <div className="bar-list">
            {ORBIT_META.map((m) => {
              const count = stats.orbits[m.key];
              const pct = ((count / totalInOrbit) * 100).toFixed(1);
              return (
                <button key={m.key} className="bar-item clickable" onClick={() => onJumpToOrbitFilter(m.key)}>
                  <div className="bar-item-top">
                    <span>{m.label}</span>
                    <strong>{count} ({pct}%)</strong>
                  </div>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(2, (count / totalInOrbit) * 100)}%`, background: m.color }} /></div>
                </button>
              );
            })}
          </div>
        </article>

        <article className="hud-card dash-panel">
          <h2>Launch Vehicle Fleet Share</h2>
          <div className="bar-list">
            {stats.vehicles.map(([veh, count]) => (
              <div key={veh} className="bar-item">
                <div className="bar-item-top"><span>{veh}</span><strong>{count}</strong></div>
                <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(2, (count / maxVehicle) * 100)}%`, background: '#38bdf8' }} /></div>
              </div>
            ))}
          </div>
        </article>

        <article className="hud-card dash-panel">
          <h2>Mission Purpose Breakdown</h2>
          <div className="bar-list">
            {stats.purposes.map(([purpose, count]) => (
              <div key={purpose} className="bar-item">
                <div className="bar-item-top"><span>{purpose}</span><strong>{count}</strong></div>
                <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(2, (count / maxPurpose) * 100)}%`, background: '#fb923c' }} /></div>
              </div>
            ))}
          </div>
        </article>

        <article className="hud-card dash-panel wide">
          <h2>Cumulative Indian Cataloged Objects (1975–Present)</h2>
          {stats.cumulative.length > 1 ? (
            <svg className="dash-svg" viewBox="0 0 720 185" role="img" aria-label="Cumulative Indian orbital launches chart">
              <line x1="28" y1="152" x2="692" y2="152" stroke="rgba(148,163,184,0.25)" />
              <polyline fill="none" stroke="#38bdf8" strokeWidth="2.5" points={cumPoints} />
              <text x="28" y="172" fill="#94a3b8" fontSize="10">{stats.cumulative[0].yr}</text>
              <text x="692" y="172" textAnchor="end" fill="#94a3b8" fontSize="10">{stats.cumulative.at(-1)?.yr} · {maxCum} total objects</text>
            </svg>
          ) : (
            <p className="empty-copy">Run `python scripts/refresh_isro_catalog.py` to populate full 1975–present GCAT launch history.</p>
          )}
        </article>
      </section>
    </main>
  );
}
