import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, Crosshair, History, LocateFixed, Search, Sparkles, Star, X } from 'lucide-react';
import { INDIA_GROUND_STATIONS, pickMilestoneForDate, pickSatelliteOfTheDay } from '../isroData';
import { missionProfile } from '../missionProfiles';
import type { IsroObject, OverheadObject, SatellitePosition } from '../types';

interface Props {
  objects: IsroObject[];
  query: string;
  onQueryChange: (q: string) => void;
  selectedObj: IsroObject | null;
  selectedPos: SatellitePosition | null;
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onSelectObject: (obj: IsroObject) => void;
  onClearSelection: () => void;
  observer: { lat: number; lon: number; altM: number; label: string };
  onObserverChange: (next: { lat: number; lon: number; altM: number; label: string }) => void;
  overhead: OverheadObject[];
  simTime: Date;
}

export default function LeftHud({
  objects,
  query,
  onQueryChange,
  selectedObj,
  selectedPos,
  favorites,
  onToggleFavorite,
  onSelectObject,
  onClearSelection,
  observer,
  onObserverChange,
  overhead,
  simTime,
}: Props) {
  const [aboveOpen, setAboveOpen] = useState(false);

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return objects
      .filter((o) => o.name.toLowerCase().includes(q) || (o.noradId && String(o.noradId).includes(q)) || (o.cosparId && o.cosparId.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [objects, query]);

  const satOfDay = useMemo(() => pickSatelliteOfTheDay(objects, simTime), [objects, simTime]);
  const milestone = useMemo(() => pickMilestoneForDate(simTime), [simTime]);
  const profile = selectedObj ? missionProfile(selectedObj.name) : undefined;

  const requestGeo = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      onObserverChange({
        lat: Number(pos.coords.latitude.toFixed(4)),
        lon: Number(pos.coords.longitude.toFixed(4)),
        altM: Math.round(pos.coords.altitude ?? 100),
        label: 'Current Location',
      });
    });
  };

  return (
    <aside className="left-hud">
      <div className="hud-card search-card">
        <div className="search-input-wrap">
          <Search size={14} />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search satellites (name or NORAD ID)"
            aria-label="Search Indian satellites"
          />
          {query && <button className="icon-clear" onClick={() => onQueryChange('')}><X size={13} /></button>}
        </div>

        {searchMatches.length > 0 && (
          <div className="search-dropdown">
            {searchMatches.map((m) => (
              <button key={m.id} className="search-hit" onClick={() => { onSelectObject(m); onQueryChange(''); }}>
                <span>{m.name}</span>
                <small>{m.noradId ?? m.cosparId} · {m.orbitClass} · {m.status}</small>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="hud-card stack-card">
        <button className="stack-row clickable" onClick={() => setAboveOpen((v) => !v)}>
          <Crosshair size={14} className="cyan-icon" />
          <span>Above me right now</span>
          <span className="pill-count">{overhead.length}</span>
          {aboveOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>

        {aboveOpen && (
          <div className="above-drawer">
            <div className="city-presets">
              {INDIA_GROUND_STATIONS.slice(0, 4).map((st) => (
                <button
                  key={st.id}
                  className={observer.label === st.city ? 'active' : ''}
                  onClick={() => onObserverChange({ lat: st.latitude, lon: st.longitude, altM: st.altitudeM, label: st.city })}
                >
                  {st.city.split(',')[0]}
                </button>
              ))}
              <button onClick={requestGeo} title="Use browser GPS"><LocateFixed size={11} /> GPS</button>
            </div>
            <div className="above-meta">Over {observer.label} ({observer.lat.toFixed(2)}°, {observer.lon.toFixed(2)}°)</div>
            <div className="above-list">
              {overhead.length === 0 ? (
                <div className="above-empty">No tracked Indian spacecraft above 10° elevation right now.</div>
              ) : (
                overhead.slice(0, 6).map((item) => (
                  <button key={item.obj.id} className="above-row" onClick={() => onSelectObject(item.obj)}>
                    <strong>{item.obj.name}</strong>
                    <span>{item.elevationDeg.toFixed(0)}° el · {item.altitudeKm.toFixed(0)} km</span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {satOfDay && (
          <button className="stack-row clickable border-top" onClick={() => onSelectObject(satOfDay)}>
            <Sparkles size={14} className="amber-icon" />
            <div className="stack-copy">
              <small>SATELLITE OF THE DAY</small>
              <strong>{satOfDay.name}</strong>
            </div>
          </button>
        )}

        <div className="stack-row border-top">
          <History size={14} className="muted-icon" />
          <div className="stack-copy">
            <small>ON THIS DAY</small>
            <strong>{milestone.year} · {milestone.title}</strong>
            <p>{milestone.detail}</p>
          </div>
        </div>
      </div>

      {selectedObj && (
        <div className="hud-card inspector-card">
          <div className="inspector-head">
            <h2>{selectedObj.name}</h2>
            <div className="inspector-actions">
              <button
                onClick={() => onToggleFavorite(selectedObj.id)}
                title="Star spacecraft"
                className={favorites.has(selectedObj.id) ? 'starred' : ''}
              >
                <Star size={14} />
              </button>
              <button onClick={onClearSelection} title="Close"><X size={14} /></button>
            </div>
          </div>

          <a
            className="mission-cta"
            href={profile?.dataUrl || profile?.missionSource || 'https://www.isro.gov.in/SpacecraftMissions.html'}
            target="_blank"
            rel="noreferrer"
          >
            <span>{profile?.dataUrl ? `Open ${profile.dataLabel}` : 'View ISRO Mission Profile'}</span>
            <ArrowUpRight size={13} />
          </a>

          <dl className="spec-table">
            <div><dt>Object type</dt><dd>{selectedObj.objectType === 'PAY' ? 'Payload' : selectedObj.objectType === 'R/B' ? 'Rocket body' : 'Debris'} · {selectedObj.orbitClass}</dd></div>
            <div><dt>Purpose</dt><dd>{selectedObj.purpose}</dd></div>
            <div><dt>Agency / Owner</dt><dd>{selectedObj.owner} (India)</dd></div>
            <div><dt>NORAD ID</dt><dd>{selectedObj.noradId ?? selectedObj.cosparId ?? '—'}</dd></div>
            <div><dt>Launched</dt><dd>{selectedObj.launchDate ?? '—'}</dd></div>
            <div><dt>Launch site</dt><dd>{selectedObj.launchSite}</dd></div>
            <div><dt>Rocket</dt><dd className="cyan-text">{selectedObj.rocket}</dd></div>
            <div><dt>Mass</dt><dd>{selectedObj.massKg ? `${selectedObj.massKg.toLocaleString()} kg` : '—'}</dd></div>
            <div><dt>Size</dt><dd>{selectedObj.size ?? '—'}</dd></div>
            <div><dt>Span</dt><dd>{selectedObj.spanM ? `${selectedObj.spanM} m` : '—'}</dd></div>
            <div>
              <dt>Perigee × apogee</dt>
              <dd>{selectedObj.perigeeKm != null && selectedObj.apogeeKm != null ? `${Math.round(selectedObj.perigeeKm)} × ${Math.round(selectedObj.apogeeKm)} km` : '—'}</dd>
            </div>
            <div><dt>Inclination</dt><dd>{selectedObj.inclinationDeg != null ? `${selectedObj.inclinationDeg.toFixed(1)}°` : '—'}</dd></div>
            <div><dt>Period</dt><dd>{selectedObj.periodMin != null ? `${selectedObj.periodMin.toFixed(1)} min` : '—'}</dd></div>
            <div><dt>Status</dt><dd className={selectedObj.inOrbit ? 'status-good' : 'status-dim'}>{selectedObj.status}</dd></div>
            {selectedPos && (
              <div><dt>Live Alt / Speed</dt><dd>{selectedPos.altitudeKm.toFixed(1)} km · {selectedPos.speedKmS.toFixed(2)} km/s</dd></div>
            )}
          </dl>

          {profile?.image && (
            <div className="inspector-thumb">
              <img src={profile.image} alt={selectedObj.name} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
