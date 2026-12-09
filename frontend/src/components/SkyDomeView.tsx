import { useMemo, useState } from 'react';
import { Crosshair, LocateFixed, Radio } from 'lucide-react';
import { detectCurrentLocation, INDIA_GROUND_STATIONS } from '../isroData';
import type { IsroObject, OverheadObject } from '../types';

interface Props {
  observer: { lat: number; lon: number; altM: number; label: string };
  onObserverChange: (next: { lat: number; lon: number; altM: number; label: string }) => void;
  overheadAll: OverheadObject[];
  selectedNoradId: number | null;
  onSelectObject: (obj: IsroObject) => void;
  simTime: Date;
}

const COMPASS = [
  { label: 'N', deg: 0 },
  { label: 'NE', deg: 45 },
  { label: 'E', deg: 90 },
  { label: 'SE', deg: 135 },
  { label: 'S', deg: 180 },
  { label: 'SW', deg: 225 },
  { label: 'W', deg: 270 },
  { label: 'NW', deg: 315 },
];

function polarToXY(azimuthDeg: number, elevationDeg: number, radius: number, cx: number, cy: number) {
  const clampedEl = Math.max(0, Math.min(90, elevationDeg));
  const r = ((90 - clampedEl) / 90) * radius;
  const azRad = (azimuthDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.sin(azRad),
    y: cy - r * Math.cos(azRad),
  };
}

function colorForOrbit(orbitClass: string): string {
  if (orbitClass === 'LEO') return '#38bdf8';
  if (orbitClass === 'MEO') return '#4ade80';
  if (orbitClass === 'GEO') return '#fb923c';
  return '#f472b6';
}

export default function SkyDomeView({
  observer,
  onObserverChange,
  overheadAll,
  selectedNoradId,
  onSelectObject,
  simTime,
}: Props) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const size = 440;
  const cx = size / 2;
  const cy = size / 2;
  const R = 176;

  const requestGeo = async () => {
    setGeoStatus('Locating…');
    try {
      const loc = await detectCurrentLocation();
      setGeoStatus(null);
      onObserverChange(loc);
    } catch {
      setGeoStatus('Location unavailable. Select a preset city.');
    }
  };

  const aboveMask = overheadAll.filter((o) => o.elevationDeg >= 10);

  const plotted = useMemo(() => {
    const placedLabels: { x: number; y: number }[] = [];
    return overheadAll.map((item) => {
      const pt = polarToXY(item.azimuthDeg, item.elevationDeg, R, cx, cy);
      const isSel = item.obj.noradId === selectedNoradId;
      const isHov = item.obj.id === hoveredId;
      let showLabel = isSel || isHov;
      if (!showLabel && item.elevationDeg >= 20 && placedLabels.length < 6) {
        const tooClose = placedLabels.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 42);
        if (!tooClose) showLabel = true;
      }
      if (showLabel) placedLabels.push(pt);
      return { item, pt, isSel, isHov, showLabel };
    });
  }, [overheadAll, selectedNoradId, hoveredId, R, cx, cy]);

  const activeItem = useMemo(() => {
    if (hoveredId) return overheadAll.find((o) => o.obj.id === hoveredId) ?? null;
    if (selectedNoradId) return overheadAll.find((o) => o.obj.noradId === selectedNoradId) ?? null;
    return null;
  }, [hoveredId, selectedNoradId, overheadAll]);

  return (
    <section className="sky-stage" aria-label="Polar sky dome overhead radar">
      <div className="sky-layout">
        <div className="hud-card sky-radar-card">
          <div className="sky-header">
            <div>
              <span className="eyebrow">LOCAL HORIZON RADAR</span>
              <h2>Sky Dome · {observer.label}</h2>
            </div>
            <span className="sky-time">{simTime.toISOString().slice(11, 19)} UTC</span>
          </div>

          <div className="city-presets sky-presets">
            {INDIA_GROUND_STATIONS.slice(0, 5).map((st) => (
              <button
                key={st.id}
                className={observer.label === st.city ? 'active' : ''}
                onClick={() => onObserverChange({ lat: st.latitude, lon: st.longitude, altM: st.altitudeM, label: st.city })}
              >
                {st.city.split(',')[0]}
              </button>
            ))}
            <button className={observer.label.includes('Location') || observer.label.includes('(IP)') ? 'active' : ''} onClick={requestGeo} title="Use current location"><LocateFixed size={11} /> GPS</button>
          </div>
          {geoStatus && <div className="geo-status">{geoStatus}</div>}

          <div className="sky-svg-wrap">
            <svg viewBox={`0 0 ${size} ${size}`} className="sky-svg" role="img" aria-label="Azimuth and elevation sky plot">
              <defs>
                <radialGradient id="skyGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#0f2942" stopOpacity="0.85" />
                  <stop offset="75%" stopColor="#08131f" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#040911" stopOpacity="1" />
                </radialGradient>
              </defs>
              <circle cx={cx} cy={cy} r={R} fill="url(#skyGlow)" stroke="rgba(56, 189, 248, 0.35)" strokeWidth="1.5" />

              {[30, 60].map((el) => {
                const ringR = ((90 - el) / 90) * R;
                return (
                  <g key={el}>
                    <circle cx={cx} cy={cy} r={ringR} fill="none" stroke="rgba(148, 163, 184, 0.22)" strokeDasharray="3 4" />
                    <text x={cx + 4} y={cy - ringR + 12} fill="#64748b" fontSize="10">{el}°</text>
                  </g>
                );
              })}

              {/* 10 deg mask ring */}
              <circle cx={cx} cy={cy} r={((90 - 10) / 90) * R} fill="none" stroke="rgba(34, 211, 238, 0.2)" strokeDasharray="2 3" />

              {COMPASS.map((c) => {
                const rad = (c.deg * Math.PI) / 180;
                const x2 = cx + R * Math.sin(rad);
                const y2 = cy - R * Math.cos(rad);
                const lx = cx + (R + 16) * Math.sin(rad);
                const ly = cy - (R + 16) * Math.cos(rad) + 4;
                return (
                  <g key={c.label}>
                    <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="rgba(148, 163, 184, 0.16)" />
                    <text x={lx} y={ly} textAnchor="middle" fill={c.deg % 90 === 0 ? '#e2e8f0' : '#64748b'} fontSize={c.deg % 90 === 0 ? '12' : '10'} fontWeight={c.deg % 90 === 0 ? '700' : '500'}>
                      {c.label}
                    </text>
                  </g>
                );
              })}

              <circle cx={cx} cy={cy} r="2.5" fill="#94a3b8" />

              {plotted.map(({ item, pt, isSel, isHov, showLabel }) => {
                const dim = item.elevationDeg < 10;
                const fill = isSel || isHov ? '#ffffff' : colorForOrbit(item.obj.orbitClass);
                return (
                  <g
                    key={item.obj.id}
                    className="sky-sat-node"
                    onClick={() => onSelectObject(item.obj)}
                    onMouseEnter={() => setHoveredId(item.obj.id)}
                    onMouseLeave={() => setHoveredId((prev) => (prev === item.obj.id ? null : prev))}
                    style={{ cursor: 'pointer', opacity: dim && !isSel && !isHov ? 0.45 : 1 }}
                  >
                    <title>{`${item.obj.name} · ${item.elevationDeg.toFixed(1)}° el · ${item.azimuthDeg.toFixed(0)}° az · ${item.rangeKm.toFixed(0)} km`}</title>
                    {(isSel || isHov) && <circle cx={pt.x} cy={pt.y} r="9" fill="none" stroke="#ffffff" strokeWidth="1.5" />}
                    <circle cx={pt.x} cy={pt.y} r={isSel || isHov ? 5.2 : 3.8} fill={fill} />
                    {showLabel && (
                      <text x={pt.x + 8} y={pt.y + 3} fill={isSel || isHov ? '#ffffff' : '#cbd5e1'} fontSize="10" fontWeight={isSel || isHov ? '700' : '500'}>
                        {item.obj.name}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {activeItem && (
            <div className="sky-active-pill">
              <strong>{activeItem.obj.name}</strong>
              <span>{activeItem.elevationDeg.toFixed(1)}° el · {activeItem.azimuthDeg.toFixed(0)}° az · {activeItem.rangeKm.toFixed(0)} km</span>
            </div>
          )}

          <div className="sky-legend">
            <span><i style={{ background: '#38bdf8' }} /> LEO</span>
            <span><i style={{ background: '#4ade80' }} /> MEO</span>
            <span><i style={{ background: '#fb923c' }} /> GEO</span>
            <span className="sky-mask-note">Dashed inner ring: 10° mask</span>
          </div>
        </div>

        <div className="hud-card sky-list-card">
          <div className="sky-list-head">
            <Radio size={15} className="cyan-icon" />
            <div>
              <h3>Visible Over {observer.label}</h3>
              <small>{aboveMask.length} above 10° mask · {overheadAll.length} above horizon (0°)</small>
            </div>
          </div>

          <div className="sky-table-wrap">
            {overheadAll.length === 0 ? (
              <div className="above-empty">No tracked Indian spacecraft above the horizon right now.</div>
            ) : (
              <table className="sky-table">
                <thead>
                  <tr>
                    <th>Spacecraft</th>
                    <th>El</th>
                    <th>Az</th>
                    <th>Range</th>
                    <th>Orbit</th>
                  </tr>
                </thead>
                <tbody>
                  {overheadAll.map((item) => {
                    const isSel = item.obj.noradId === selectedNoradId;
                    return (
                      <tr
                        key={item.obj.id}
                        className={isSel ? 'selected' : ''}
                        onClick={() => onSelectObject(item.obj)}
                      >
                        <td><strong>{item.obj.name}</strong></td>
                        <td>{item.elevationDeg.toFixed(1)}°</td>
                        <td>{item.azimuthDeg.toFixed(0)}°</td>
                        <td>{item.rangeKm.toFixed(0)} km</td>
                        <td><span className="orbit-pill">{item.obj.orbitClass}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div className="sky-foot">
            <Crosshair size={12} /> Click any spacecraft on the radar or table to inspect its orbit and passes.
          </div>
        </div>
      </div>
    </section>
  );
}
