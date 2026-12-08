import { useState } from 'react';
import { ChevronDown, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import type { ColorMode, DisplayOptions, ObjectKind, OrbitClass } from '../types';

interface Props {
  orbitFilters: Set<OrbitClass>;
  purposeFilters: Set<string>;
  vehicleFilters: Set<string>;
  typeFilters: Set<ObjectKind>;
  colorMode: ColorMode;
  displayOptions: DisplayOptions;
  onToggleOrbit: (c: OrbitClass) => void;
  onTogglePurpose: (p: string) => void;
  onToggleVehicle: (v: string) => void;
  onToggleType: (t: ObjectKind) => void;
  onColorModeChange: (mode: ColorMode) => void;
  onDisplayOptionChange: (key: keyof DisplayOptions) => void;
}

const ORBIT_CHIPS: { key: OrbitClass; color: string }[] = [
  { key: 'LEO', color: '#38bdf8' },
  { key: 'MEO', color: '#4ade80' },
  { key: 'GEO', color: '#fb923c' },
  { key: 'HEO', color: '#f472b6' },
];

const PURPOSE_CHIPS: { key: string; label: string; color: string }[] = [
  { key: 'Earth Observation', label: 'Earth Obs', color: '#38bdf8' },
  { key: 'Communications', label: 'INSAT / GSAT', color: '#fb923c' },
  { key: 'Navigation', label: 'NavIC', color: '#4ade80' },
  { key: 'Space Science', label: 'Science', color: '#c084fc' },
  { key: 'Tech & Student', label: 'Tech / Student', color: '#f472b6' },
];

const VEHICLE_CHIPS: { key: string; color: string }[] = [
  { key: 'PSLV', color: '#38bdf8' },
  { key: 'GSLV', color: '#fb923c' },
  { key: 'LVM3', color: '#f472b6' },
  { key: 'SSLV', color: '#4ade80' },
  { key: 'Foreign / Other', color: '#94a3b8' },
];

const COLOR_LEGENDS: Record<ColorMode, { label: string; color: string }[]> = {
  orbit: [
    { label: 'LEO', color: '#38bdf8' },
    { label: 'MEO', color: '#4ade80' },
    { label: 'GEO', color: '#fb923c' },
    { label: 'HEO', color: '#f472b6' },
  ],
  purpose: [
    { label: 'Earth Obs', color: '#38bdf8' },
    { label: 'Comms', color: '#fb923c' },
    { label: 'NavIC', color: '#4ade80' },
    { label: 'Science', color: '#c084fc' },
  ],
  vehicle: [
    { label: 'PSLV', color: '#38bdf8' },
    { label: 'GSLV', color: '#fb923c' },
    { label: 'LVM3', color: '#f472b6' },
    { label: 'SSLV', color: '#4ade80' },
  ],
  decade: [
    { label: '70–80s', color: '#f472b6' },
    { label: '1990s', color: '#fbbf24' },
    { label: '2000s', color: '#4ade80' },
    { label: '2010s+', color: '#38bdf8' },
  ],
};

export default function RightHud({
  orbitFilters,
  purposeFilters,
  vehicleFilters,
  typeFilters,
  colorMode,
  displayOptions,
  onToggleOrbit,
  onTogglePurpose,
  onToggleVehicle,
  onToggleType,
  onColorModeChange,
  onDisplayOptionChange,
}: Props) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <button
        className="mobile-filter-toggle"
        onClick={() => setMobileOpen((v) => !v)}
        aria-expanded={mobileOpen}
        aria-label="Toggle orbital filters"
      >
        {mobileOpen ? <X size={14} /> : <SlidersHorizontal size={14} />}
        <span>{mobileOpen ? 'Close' : 'Filters'}</span>
      </button>
      <aside className={`right-hud ${mobileOpen ? 'mobile-open' : ''}`}>
      <div className="hud-card filter-card">
        <div className="hud-section-label">FILTER</div>

        <div className="filter-group">
          <span className="group-title">Orbit class</span>
          <div className="chip-row">
            {ORBIT_CHIPS.map((c) => (
              <button
                key={c.key}
                className={`filter-chip ${orbitFilters.size === 0 || orbitFilters.has(c.key) ? 'on' : ''}`}
                onClick={() => onToggleOrbit(c.key)}
              >
                <i className="chip-dot" style={{ background: c.color }} />
                {c.key}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-group">
          <span className="group-title">ISRO Mission Purpose</span>
          <div className="chip-row">
            {PURPOSE_CHIPS.map((p) => (
              <button
                key={p.key}
                className={`filter-chip ${purposeFilters.size === 0 || purposeFilters.has(p.key) ? 'on' : ''}`}
                onClick={() => onTogglePurpose(p.key)}
              >
                <i className="chip-dot" style={{ background: p.color }} />
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-group">
          <span className="group-title">Launch vehicle</span>
          <div className="chip-row">
            {VEHICLE_CHIPS.map((v) => (
              <button
                key={v.key}
                className={`filter-chip ${vehicleFilters.size === 0 || vehicleFilters.has(v.key) ? 'on' : ''}`}
                onClick={() => onToggleVehicle(v.key)}
              >
                <i className="chip-dot" style={{ background: v.color }} />
                {v.key}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-group">
          <span className="group-title">Object type</span>
          <div className="chip-row">
            {([
              ['PAY', 'Payloads', '#38bdf8'],
              ['R/B', 'Rocket bodies', '#94a3b8'],
              ['DEB', 'Debris - load', '#f87171'],
            ] as [ObjectKind, string, string][]).map(([key, label, color]) => (
              <button
                key={key}
                className={`filter-chip ${typeFilters.has(key) ? 'on' : ''}`}
                onClick={() => onToggleType(key)}
              >
                <i className="chip-dot" style={{ background: color }} />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="hud-section-label spaced">COLOR BY</div>
        <div className="color-grid">
          {([
            ['orbit', 'Orbit class'],
            ['purpose', 'Purpose'],
            ['vehicle', 'Vehicle'],
            ['decade', 'Launch decade'],
          ] as [ColorMode, string][]).map(([key, label]) => (
            <button key={key} className={colorMode === key ? 'active' : ''} onClick={() => onColorModeChange(key)}>
              {label}
            </button>
          ))}
        </div>

        <div className="legend-inline">
          {COLOR_LEGENDS[colorMode].map((item) => (
            <span key={item.label}><i className="chip-dot" style={{ background: item.color }} />{item.label}</span>
          ))}
        </div>
        <div className="legend-note">Dim points = rocket bodies &amp; debris</div>

        <button className="more-toggle" onClick={() => setMoreOpen((v) => !v)}>
          <span>MORE DISPLAY OPTIONS</span>
          {moreOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>

        {moreOpen && (
          <div className="display-checks">
            <label><input type="checkbox" checked={displayOptions.showOrbitLines} onChange={() => onDisplayOptionChange('showOrbitLines')} /> Selected orbit path</label>
            <label><input type="checkbox" checked={displayOptions.showSunMoon} onChange={() => onDisplayOptionChange('showSunMoon')} /> Sun &amp; Moon</label>
            <label><input type="checkbox" checked={displayOptions.showStations} onChange={() => onDisplayOptionChange('showStations')} /> SDSC &amp; ISTRAC stations</label>
            <label><input type="checkbox" checked={displayOptions.showNightLights} onChange={() => onDisplayOptionChange('showNightLights')} /> Earth city night lights</label>
          </div>
        )}
      </div>
    </aside>
    </>
  );
}
